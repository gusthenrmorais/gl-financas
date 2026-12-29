// O motor do servidor: busca o extrato no Pluggy, decide o que fazer com cada movimentação e conversa no grupo.
// Nunca grava no documento da casa: deixa a ação pronta na tabela `extrato` e o app aplica (sync.ts).
import { admin, ErroHttp } from "./admin";
import * as pluggy from "./pluggy";
import { enviarTexto, zapbotLigado, type MsgGrupo } from "./zapbot";
import { aplicarAcoes, categoriaParaNome, chaveDe, decidir, lerSms, limparNome, movDoPluggy, norm, rascunhoDe, resolverDestino, sugerir, TAG_A_IDENTIFICAR, type Acao, type Mov, type Regra, type Sugestao } from "../conciliacao";
import { faturaAtual, pagoFatura, saldoConta, totalFatura } from "../calculos";
import { createHash } from "node:crypto";
import { contasDoDia, notificacaoContas, somarDias, textoLembreteContas, type Quando } from "../lembretes";
import { enviarPush } from "./push";
import { ehReceita, interpretar, listaCategorias, textoAutomatico, textoCategoria, textoFechamento, textoLancado, textoLembrete, textoPergunta, type ItemLista, type LinhaFechamento } from "../robo";
import type { Estado } from "../tipos";
import type { ExtratoOFX } from "../ofx";

/* eslint-disable @typescript-eslint/no-explicit-any */

// ---------- Leituras ----------

async function casaDoc(casaId: string): Promise<Estado> {
  const { data, error } = await admin().from("casa").select("dados").eq("id", casaId).single();
  if (error) throw error;
  return data.dados as Estado;
}

async function regrasDa(casaId: string): Promise<Regra[]> {
  const { data } = await admin().from("regras").select("chave, nome, categoria_id").eq("casa_id", casaId);
  return (data ?? []).map((r) => ({ chave: r.chave, nome: r.nome, categoriaId: r.categoria_id }));
}

async function contasDa(casaId: string) {
  const { data } = await admin().from("banco_contas").select("id, tipo, nome, numero, destino").eq("casa_id", casaId);
  return data ?? [];
}

const nomeDestino = (e: Estado, id: string | null | undefined) =>
  e.cartoes.find((c) => c.id === id)?.nome ?? e.contas.find((c) => c.id === id)?.nome ?? "Conta";

const nomeCategoria = (e: Estado, id?: string | null) => e.categorias.find((c) => c.id === id)?.nome;

// ---------- Buscar no banco ----------

/** Atualiza as contas do item e grava as movimentações novas como "novo". */
export async function sincronizarItem(itemId: string): Promise<{ casaId: string; novas: number }> {
  const db = admin();
  const { data: it } = await db.from("banco_itens").select("casa_id").eq("id", itemId).maybeSingle();
  if (!it) throw new Error("Conexão do banco não encontrada");
  const casaId = it.casa_id as string;

  const info = await pluggy.item(itemId);
  await db.from("banco_itens").update({ nome: info.connector?.name ?? "", status: info.status ?? "", atualizado_em: new Date().toISOString() }).eq("id", itemId);

  let novas = 0;
  for (const c of await pluggy.contas(itemId)) {
    const tipo = c.type === "CREDIT" ? "CREDIT" : "BANK";
    const saldoCent = Math.round(Number(c.balance ?? 0) * 100);
    const { data: antes } = await db.from("banco_contas").select("cursor_em").eq("id", c.id).maybeSingle();
    await db.from("banco_contas").upsert({
      id: c.id, casa_id: casaId, item_id: itemId, tipo,
      nome: c.marketingName || c.name || "", numero: String(c.number ?? ""),
      saldo: saldoCent,
      limite_disponivel: c.creditData?.availableCreditLimit != null ? Math.round(Number(c.creditData.availableCreditLimit) * 100) : null,
      atualizado_em: new Date().toISOString(),
    });
    const txs = await pluggy.transacoes(c.id, antes?.cursor_em ?? null);
    if (!txs.length) continue;
    const linhas = txs.map((tx) => {
      const mov = movDoPluggy(tx, { id: c.id, tipo });
      return {
        id: mov.id, casa_id: casaId, conta_id: c.id, data: mov.data, valor: mov.valor, descricao: mov.descricao,
        contraparte: mov.contraparte, meio: mov.meio, dados: { tx, mov },
      };
    });
    for (let i = 0; i < linhas.length; i += 200) {
      const { data: ins, error } = await db.from("extrato").upsert(linhas.slice(i, i + 200), { onConflict: "id", ignoreDuplicates: true }).select("id");
      if (error) throw error;
      novas += ins?.length ?? 0;
    }
    const ultimo = txs.map((t) => String(t.createdAt ?? "")).filter(Boolean).sort().pop();
    if (ultimo) await db.from("banco_contas").update({ cursor_em: ultimo }).eq("id", c.id);
  }
  return { casaId, novas };
}

export async function sincronizarCasa(casaId: string) {
  const { data } = await admin().from("banco_itens").select("id").eq("casa_id", casaId).not("id", "like", "ofx:%");
  let novas = 0;
  for (const i of data ?? []) novas += (await sincronizarItem(i.id)).novas;
  await processar(casaId);
  return novas;
}

// ---------- Extrato em OFX (arquivo baixado no internet banking) ----------

const itemOFX = (casaId: string) => `ofx:${casaId}`;
const ehOFX = (id: string) => id.startsWith("ofx:");

async function garantirItemOFX(casaId: string, nome?: string) {
  const { error } = await admin().from("banco_itens").upsert(
    { id: itemOFX(casaId), casa_id: casaId, ...(nome ? { nome } : {}), status: "ARQUIVO", atualizado_em: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw error;
}

/** Grava o extrato do arquivo e concilia. Importar de novo (ou períodos que se repetem) não duplica. */
export async function importarOFX(casaId: string, x: ExtratoOFX): Promise<{ lidas: number; novas: number; semConta: boolean }> {
  const db = admin();
  await garantirItemOFX(casaId, x.banco);
  const contaId = `ofx:${casaId}:${x.conta.replace(/\W/g, "")}`;
  const { data: antes } = await db.from("banco_contas").select("destino, saldo, cursor_em").eq("id", contaId).maybeSingle();
  // conta nova: se a casa só tem uma conta corrente, já liga nela
  let destino = antes?.destino ?? null;
  if (!antes) {
    const correntes = (await casaDoc(casaId)).contas.filter((c) => !c.arquivada && c.tipo === "corrente");
    if (correntes.length === 1) destino = correntes[0].id;
  }
  // arquivo mais velho que o último não volta o saldo pra trás. cursor_em = data do saldo
  const saldoNovo = x.saldo != null && x.saldoEm && (!antes?.cursor_em || x.saldoEm >= String(antes.cursor_em).slice(0, 10));
  const { error: eConta } = await db.from("banco_contas").upsert({
    id: contaId, casa_id: casaId, item_id: itemOFX(casaId), tipo: "BANK", nome: x.banco, numero: x.conta, destino,
    saldo: saldoNovo ? x.saldo : antes?.saldo ?? null, cursor_em: saldoNovo ? `${x.saldoEm}T12:00:00Z` : antes?.cursor_em ?? null,
    atualizado_em: new Date().toISOString(),
  });
  if (eConta) throw eConta;
  let novas = 0;
  const linhas = x.movs.map((m) => {
    const id = "ofx:" + createHash("sha256").update(`${contaId}|${m.id}`).digest("hex").slice(0, 32);
    const mov: Mov = { ...m, id, contaBancoId: contaId };
    return { id, casa_id: casaId, conta_id: contaId, data: mov.data, valor: mov.valor, descricao: mov.descricao, contraparte: mov.contraparte, meio: mov.meio, dados: { mov, ofx: true } };
  });
  for (let i = 0; i < linhas.length; i += 200) {
    const { data: ins, error } = await db.from("extrato").upsert(linhas.slice(i, i + 200), { onConflict: "id", ignoreDuplicates: true }).select("id");
    if (error) throw error;
    novas += ins?.length ?? 0;
  }
  for (let i = 0; i < Math.max(1, Math.ceil(novas / 500)); i++) await processar(casaId);
  return { lidas: linhas.length, novas, semConta: !destino };
}

// ---------- Decidir ----------

/** Decide as movimentações "novo" e manda no grupo o que foi lançado sozinho. Depois faz a próxima pergunta. */
export async function processar(casaId: string, porSms = false) {
  const db = admin();
  const { data: todas } = await db.from("extrato").select("id, dados, criado_em, conta_id").eq("casa_id", casaId).eq("situacao", "novo").order("data").limit(500);
  const linhas = await trocarSmsPeloExtrato(casaId, todas ?? []);
  if (linhas.length) {
    const [estado, regras, contas, { data: itens }] = await Promise.all([
      casaDoc(casaId), regrasDa(casaId), contasDa(casaId), db.from("banco_itens").select("criado_em").eq("casa_id", casaId).not("id", "like", "ofx:%"),
    ]);
    // o que é de antes da conexão não vira pergunta (a casa já lançou no app): só vincula se achar
    const inicio = (itens ?? []).map((i) => String(i.criado_em).slice(0, 10)).sort()[0] ?? "0000";
    const destinos = Object.fromEntries(contas.map((c) => [c.id, c.destino]));
    const movs = linhas.map((l) => (l.dados as any).mov as Mov);
    const decisoes = decidir(estado, movs, destinos, regras);
    const automaticos: { nome: string; valor: number; categoria?: string }[] = [];
    for (const [i, d] of decisoes.entries()) {
      const m = movs[i];
      let situacao: string = d.situacao;
      if (situacao === "perguntar" && m.data < inicio && !ehOFX(m.id)) situacao = "ignorado";
      if (situacao === "novo") continue;
      await db.from("extrato").update({ situacao, acao: d.acao ?? null, atualizado_em: new Date().toISOString() }).eq("id", d.id);
      if (d.acao?.tipo === "lancar" && (m.data >= inicio || ehOFX(m.id)))
        automaticos.push({ nome: d.acao.nome, valor: m.valor, categoria: nomeCategoria(estado, d.acao.categoriaId) });
    }
    if (automaticos.length) await avisar(casaId, textoAutomatico(automaticos));
  }
  await perguntarProxima(casaId, false, porSms);
}

/**
 * Quando o extrato de verdade chega e a compra já tinha vindo por SMS, o extrato herda o que foi feito com o SMS
 * (pergunta aberta, resposta já dada ou "não lançar") e o SMS sai de cena. Devolve as linhas que ainda precisam decidir.
 */
async function trocarSmsPeloExtrato(casaId: string, linhas: { id: string; dados: any; conta_id: string }[]) {
  const db = admin();
  const reais = linhas.filter((l) => !l.id.startsWith("sms:"));
  if (!reais.length) return linhas;
  const { data: smss } = await db.from("extrato").select("id, conta_id, valor, data, situacao, acao, aplicado, atualizado_em, respondido_por")
    .eq("casa_id", casaId).like("id", "sms:%").in("situacao", ["perguntar", "pronto", "ignorado"]).eq("aplicado", false);
  if (!smss?.length) return linhas;
  const usados = new Set<string>();
  const resto: typeof linhas = [];
  const robo = await roboDa(casaId);
  for (const l of linhas) {
    const m = l.dados.mov as Mov;
    const sms = l.id.startsWith("sms:") ? undefined : smss.find(
      (x) => !usados.has(x.id) && x.conta_id === l.conta_id && Number(x.valor) === m.valor && Math.abs(Date.parse(x.data) - Date.parse(m.data)) <= 2 * 86400000,
    );
    if (!sms || (sms.situacao === "ignorado" && !sms.respondido_por)) {
      resto.push(l);
      continue;
    }
    usados.add(sms.id);
    const agora = new Date().toISOString();
    let acao = sms.acao as Acao | null;
    if (acao && acao.tipo !== "fatura" && acao.tipo !== "salario") acao = { ...acao, rascunho: { ...acao.rascunho, bancoId: l.id } } as Acao;
    await db.from("extrato").update({
      situacao: sms.situacao, acao, respondido_por: sms.respondido_por, atualizado_em: sms.situacao === "perguntar" ? sms.atualizado_em : agora,
    }).eq("id", l.id);
    await db.from("extrato").update({ situacao: "ignorado", acao: null, respondido_por: null, atualizado_em: agora }).eq("id", sms.id);
    if (robo?.extrato_id === sms.id) await db.from("robo").update({ extrato_id: l.id }).eq("casa_id", casaId);
  }
  return resto;
}

// ---------- SMS do banco (compra na hora) ----------

/** SMS de compra que o atalho do iPhone mandou: vira uma movimentação provisória e o robô pergunta na hora. */
export async function receberSms(texto: string): Promise<{ ok: boolean; motivo?: string }> {
  const db = admin();
  const { data: contas } = await db.from("banco_contas").select("id, casa_id, tipo, destino").not("destino", "is", null);
  if (!contas?.length) return { ok: false, motivo: "Nenhuma conta do banco ligada no app ainda" };
  const hojeBR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const lido = lerSms(texto, hojeBR);
  if (!lido) return { ok: false, motivo: "SMS sem compra (ignorado)" };
  let conta = contas.find((c) => c.tipo === (lido.meio === "credito" ? "CREDIT" : "BANK"));
  if (!conta && lido.meio === "credito") {
    // o banco não manda o cartão (só a conta): a compra do SMS entra no cartão da casa, nunca na conta corrente
    const casaId = contas[0].casa_id as string;
    const cartoes = (await casaDoc(casaId)).cartoes.filter((c) => !c.arquivado);
    const cartao = cartoes.find((c) => lido.cartaoFinal && c.nome.includes(lido.cartaoFinal)) ?? (cartoes.length === 1 ? cartoes[0] : undefined);
    if (!cartao) return { ok: false, motivo: "Não sei em qual cartão lançar" };
    await garantirItemOFX(casaId);
    conta = { id: `ofx:${casaId}:${cartao.id}`, casa_id: casaId, tipo: "CREDIT", destino: cartao.id };
    const { error } = await db.from("banco_contas").upsert({ ...conta, item_id: itemOFX(casaId), nome: cartao.nome }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
  if (!conta) return { ok: false, motivo: "Nenhuma conta corrente ligada no app ainda" };
  const id = "sms:" + createHash("sha256").update(texto.trim()).digest("hex").slice(0, 24);
  const mov: Mov = { ...lido, id, contaBancoId: conta.id, tipoConta: conta.tipo as Mov["tipoConta"] };
  const { error } = await db.from("extrato").upsert({
    id, casa_id: conta.casa_id, conta_id: conta.id, data: mov.data, valor: mov.valor, descricao: mov.descricao,
    contraparte: mov.contraparte, meio: mov.meio, dados: { mov, sms: true },
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
  await processar(conta.casa_id, true);
  return { ok: true };
}

// ---------- Rotinas: lembrete da noite e fechamento da semana ----------

async function contagens(casaId: string) {
  const db = admin();
  const { count: faltam } = await db.from("extrato").select("id", { count: "exact", head: true }).eq("casa_id", casaId).eq("situacao", "perguntar");
  const estado = await casaDoc(casaId);
  const tag = estado.tags.find((t) => norm(t.nome) === norm(TAG_A_IDENTIFICAR));
  const { count: pendentesAId } = await db.from("extrato").select("id", { count: "exact", head: true }).eq("casa_id", casaId).eq("situacao", "pronto").eq("aplicado", false).contains("acao", { aIdentificar: true });
  const aIdentificar = (tag ? estado.transacoes.filter((t) => t.tags.includes(tag.id)).length : 0) + (pendentesAId ?? 0);
  return { faltam: faltam ?? 0, aIdentificar, estado };
}

/** 20h: lembra o que falta e repete a pergunta aberta. */
export async function lembreteNoite(casaId: string) {
  const { faltam, aIdentificar } = await contagens(casaId);
  if (!faltam && !aIdentificar) return;
  await avisar(casaId, textoLembrete(faltam, aIdentificar));
  if (faltam) await perguntarProxima(casaId, true);
}

/** Domingo: saldo do banco x app de cada conta, o que falta e o que está só no app. */
export async function fechamentoSemanal(casaId: string) {
  const db = admin();
  const { faltam, aIdentificar, estado: doc } = await contagens(casaId);
  // conta também o que já está pronto e o app ainda não aplicou
  const { data: prontos } = await db.from("extrato").select("acao").eq("casa_id", casaId).eq("situacao", "pronto").eq("aplicado", false);
  const estado = { ...doc, ...aplicarAcoes(doc, (prontos ?? []).map((p) => p.acao as Acao).filter(Boolean)) };
  const contas = await contasDa(casaId);
  const { data: saldos } = await db.from("banco_contas").select("id, saldo, cursor_em").eq("casa_id", casaId);
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const linhas: LinhaFechamento[] = [];
  for (const c of contas) {
    if (!c.destino) continue;
    const b = saldos?.find((x) => x.id === c.id);
    const banco = b?.saldo;
    // extrato por arquivo: compara com o saldo do app na data do arquivo
    const ate = ehOFX(c.id) && b?.cursor_em ? String(b.cursor_em).slice(0, 10) : dia;
    const cartao = estado.cartoes.find((x) => x.id === c.destino);
    let app: number;
    if (cartao) {
      const f = faturaAtual(estado, cartao, dia);
      app = totalFatura(estado, cartao.id, f) - pagoFatura(estado, cartao.id, f);
    } else app = saldoConta(estado, c.destino, ate, false);
    linhas.push({ conta: nomeDestino(estado, c.destino), banco: banco == null ? null : Number(banco), app, cartao: !!cartao });
  }
  // lançados à mão nos últimos 30 dias, nas contas ligadas ao banco, que o banco não mostrou
  const destinos = new Set(contas.map((c) => c.destino).filter(Boolean));
  const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  // conta que vem por arquivo: só vale até a data do último arquivo
  const limite = new Map<string, string>();
  for (const c of contas) if (c.destino && ehOFX(c.id)) limite.set(c.destino, String(saldos?.find((x) => x.id === c.id)?.cursor_em ?? "0000").slice(0, 10));
  const { data: itens } = await db.from("banco_itens").select("criado_em").eq("casa_id", casaId);
  const inicio = (itens ?? []).map((i) => String(i.criado_em).slice(0, 10)).sort()[0] ?? dia;
  const soNoApp = estado.transacoes
    .filter((t) => !t.bancoId && t.paga && !t.ignorar && t.data >= desde && t.data >= inicio && t.data <= (limite.get(t.cartaoId ?? t.contaId ?? "") ?? dia) && (destinos.has(t.contaId) || destinos.has(t.cartaoId)))
    .map((t) => ({ nome: t.descricao, valor: t.valor, data: t.data }));
  await avisar(casaId, textoFechamento(linhas, faltam, aIdentificar, soNoApp));
}

/** Lembrete de contas: véspera (20h) olha amanhã; dia (14h) olha hoje. Devolve o texto (null = nada a lembrar). */
export async function lembreteContas(casaId: string, quando: Quando, enviar = true): Promise<string | null> {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const dia = quando === "vespera" ? somarDias(hoje, 1) : hoje;
  const contas = contasDoDia(await casaDoc(casaId), dia);
  const texto = textoLembreteContas(quando, dia, contas);
  if (texto && enviar) {
    const n = notificacaoContas(quando, dia, contas);
    if (n) await enviarPush(casaId, { ...n, tag: `contas-${dia}` }).catch((e) => console.error("push contas", e));
    const r = await roboDa(casaId);
    const para = r?.lembrete_para || r?.grupo;
    if (para && zapbotLigado()) await enviarTexto(para, texto);
  }
  return texto;
}

// ---------- Conversa no grupo ----------

async function roboDa(casaId: string) {
  const { data } = await admin().from("robo").select("*").eq("casa_id", casaId).maybeSingle();
  return data as { casa_id: string; grupo: string | null; lembrete_para: string | null; extrato_id: string | null; etapa: string | null; nome: string | null } | null;
}

async function avisar(casaId: string, texto: string) {
  const r = await roboDa(casaId);
  if (!r?.grupo || !zapbotLigado()) return null;
  return enviarTexto(r.grupo, texto);
}

/** Horário de Brasília: entre 22h e 7h o robô não pergunta (guarda pra manhã). */
export function horaDeSilencio(agora = new Date()): boolean {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(agora));
  return h >= 22 || h < 7;
}

async function fila(casaId: string) {
  const { data } = await admin().from("extrato").select("id, dados, conta_id").eq("casa_id", casaId).eq("situacao", "perguntar").order("atualizado_em").limit(200);
  return data ?? [];
}

async function contexto(casaId: string, extratoId: string) {
  const db = admin();
  const { data: linha } = await db.from("extrato").select("id, dados, conta_id, situacao").eq("id", extratoId).maybeSingle();
  if (!linha) return null;
  const [estado, regras, contas] = await Promise.all([casaDoc(casaId), regrasDa(casaId), contasDa(casaId)]);
  const mov = (linha.dados as any).mov as Mov;
  const destinoId = contas.find((c) => c.id === linha.conta_id)?.destino;
  const lista = listaCategorias(estado, ehReceita(mov));
  return { linha, estado, regras, mov, destinoId, lista, sugestao: sugerir(estado, mov, regras) };
}

/** Faz a próxima pergunta, se não houver uma aberta. forcar = repete a pergunta aberta. */
export async function perguntarProxima(casaId: string, forcar = false, porSms = false) {
  const r = await roboDa(casaId);
  if (!r?.grupo || !zapbotLigado()) return;
  if (r.extrato_id && !forcar) {
    const { data: aberta } = await admin().from("extrato").select("situacao").eq("id", r.extrato_id).maybeSingle();
    if (aberta?.situacao === "perguntar") return;
  }
  if (!forcar && !porSms && horaDeSilencio()) return;
  const f = await fila(casaId);
  const atual = forcar && r.extrato_id && f.find((x) => x.id === r.extrato_id) ? r.extrato_id : f[0]?.id;
  if (!atual) {
    await admin().from("robo").update({ extrato_id: null, etapa: null, nome: null }).eq("casa_id", casaId);
    return;
  }
  const ctx = await contexto(casaId, atual);
  if (!ctx) return;
  await enviarTexto(r.grupo, textoPergunta(ctx.mov, ctx.sugestao, nomeDestino(ctx.estado, ctx.destinoId), f.length - 1));
  await admin().from("robo").update({ extrato_id: atual, etapa: "nome", nome: null, ultima_pergunta_em: new Date().toISOString() }).eq("casa_id", casaId);
}

/** Categoria pro nome que a pessoa escreveu (histórico, palavras), só se estiver na lista. */
function categoriaPeloNome(estado: Estado, nome: string, lista: ItemLista[], receita: boolean, padrao?: string) {
  const c = categoriaParaNome(estado, nome, receita, padrao);
  return lista.some((x) => x.id === c) ? c : undefined;
}

/** Fecha uma movimentação com nome e categoria (pelo grupo ou pelo app) e aprende a regra. */
export async function lancar(casaId: string, extratoId: string, nome: string, categoriaId: string | undefined, quem: string) {
  const db = admin();
  const ctx = await contexto(casaId, extratoId);
  if (!ctx) throw new Error("Movimentação não encontrada");
  const destino = resolverDestino(ctx.estado, ctx.destinoId);
  if (!destino) throw new Error("Escolha no app em qual conta ou cartão essa conta do banco entra");
  const acao: Acao = { tipo: "lancar", nome, categoriaId, rascunho: rascunhoDe(ctx.mov, destino, nome, categoriaId) };
  acao.rascunho.observacao = quem ? `Lançado por ${quem} (extrato do banco)` : "Lançado pelo extrato do banco";
  await db.from("extrato").update({ situacao: "pronto", acao, respondido_por: quem, atualizado_em: new Date().toISOString() }).eq("id", extratoId);
  if (ctx.mov.generico) return { ctx, aprendeu: false };
  const chave = chaveDe(ctx.mov);
  const { data: velha } = await db.from("regras").select("usos").eq("casa_id", casaId).eq("chave", chave).maybeSingle();
  await db.from("regras").upsert({ casa_id: casaId, chave, nome, categoria_id: categoriaId ?? null, usos: (velha?.usos ?? 0) + 1, atualizado_em: new Date().toISOString() });
  return { ctx, aprendeu: !velha };
}

/** "É este que já está no app": liga os dois e o valor e a data do app passam a ser os do banco. */
export async function vincularA(casaId: string, extratoId: string, transacaoId: string, quem: string) {
  const ctx = await contexto(casaId, extratoId);
  if (!ctx) throw new Error("Movimentação não encontrada");
  const destino = resolverDestino(ctx.estado, ctx.destinoId);
  const t = ctx.estado.transacoes.find((x) => x.id === transacaoId);
  if (!destino?.conta || !t || t.bancoId || t.contaId !== destino.conta || t.tipo !== (ctx.mov.valor < 0 ? "despesa" : "receita"))
    throw new ErroHttp(409, "Esse lançamento mudou. Feche e abra as dúvidas de novo");
  const acao: Acao = { tipo: "vincular", transacaoId, ajustar: true, rascunho: rascunhoDe(ctx.mov, destino, t.descricao, t.categoriaId) };
  const { error } = await admin().from("extrato").update({ situacao: "pronto", acao, respondido_por: quem, atualizado_em: new Date().toISOString() }).eq("id", extratoId);
  if (error) throw error;
}

/** "Não sei": entra no app sem categoria, com a tag A identificar. Não aprende regra. */
export async function lancarAIdentificar(casaId: string, extratoId: string, quem: string) {
  const ctx = await contexto(casaId, extratoId);
  if (!ctx) throw new Error("Movimentação não encontrada");
  const destino = resolverDestino(ctx.estado, ctx.destinoId);
  if (!destino) throw new Error("Escolha no app em qual conta ou cartão essa conta do banco entra");
  const nome = `A identificar · ${limparNome(ctx.mov.contraparte || ctx.mov.descricao)}`.slice(0, 60);
  const acao: Acao = { tipo: "lancar", nome, rascunho: rascunhoDe(ctx.mov, destino, nome), aIdentificar: true };
  acao.rascunho.observacao = `No extrato: ${ctx.mov.descricao}${quem ? ` · marcado por ${quem}` : ""}`;
  await admin().from("extrato").update({ situacao: "pronto", acao, respondido_por: quem, atualizado_em: new Date().toISOString() }).eq("id", extratoId);
}

export async function ignorar(casaId: string, extratoId: string, quem: string) {
  await admin().from("extrato").update({ situacao: "ignorado", respondido_por: quem, atualizado_em: new Date().toISOString() }).eq("id", extratoId).eq("casa_id", casaId);
}

const CONVERSA = /^(bom dia|boa tarde|boa noite|oi+|ol[aá]|kk+|rs+|ha(ha)+|obrigad[oa]|valeu|vlw|tmj|amo voc[eê]|❤️|😂)[!. ]*$/i;
const ATIVAR = /^ativar( (o )?(gl|gl finan[cç]as|finan[cç]as|rob[oô]))?[!. ]*$/i;

/** Mensagem que chegou no grupo. */
export async function mensagemDoGrupo(m: MsgGrupo) {
  const db = admin();
  const { data: ligado } = await db.from("robo").select("casa_id").eq("grupo", m.grupo).maybeSingle();
  if (!ligado) {
    if (!ATIVAR.test(m.texto.trim())) return;
    // ligar o grupo: vale pra casa que ainda não tem grupo (a casa é uma só)
    const { data: casas } = await db.from("casa").select("id");
    const { data: robos } = await db.from("robo").select("casa_id, grupo");
    const livre = (casas ?? []).find((c) => !robos?.some((r) => r.casa_id === c.id && r.grupo));
    if (!livre) return;
    await db.from("robo").upsert({ casa_id: livre.id, grupo: m.grupo, atualizado_em: new Date().toISOString() });
    await enviarTexto(m.grupo, "✅ Pronto! Este grupo agora é o das finanças do GL Finanças.\n\nToda movimentação nova do banco que eu não conhecer, eu pergunto aqui: o nome e a categoria. O que eu já aprendi, eu lanço sozinho.\n\nComandos: *pendentes* (repete a pergunta) · *pular* · *não sei* · *0* (não lançar) · *fechamento* (banco x app)");
    await perguntarProxima(livre.id, true);
    return;
  }
  const casaId = ligado.casa_id as string;
  const texto = m.texto.trim();
  if (CONVERSA.test(texto)) return;
  if (/^(pendentes?|pergunta|repete|repetir)[?!. ]*$/i.test(texto)) return perguntarProxima(casaId, true);
  if (/^(fechamento|resumo|caixa|bate\??)[?!. ]*$/i.test(texto)) return fechamentoSemanal(casaId);

  const r = await roboDa(casaId);
  if (!r?.extrato_id) return;
  const ctx = await contexto(casaId, r.extrato_id);
  if (!ctx || ctx.linha.situacao !== "perguntar") return perguntarProxima(casaId);
  const etapa = r.etapa === "categoria" ? "categoria" : "nome";
  const resp = interpretar(etapa, texto, ctx.lista);
  const quem = m.nome || m.remetente;

  if (resp.tipo === "invalido") {
    await enviarTexto(m.grupo, etapa === "nome" ? "Responda *1* pra usar a sugestão, escreva o nome ou *0* pra não lançar." : "Não achei esse número. Responda um número da lista (ou *ok* pra sugestão).");
    return;
  }
  if (resp.tipo === "pular") {
    await db.from("extrato").update({ atualizado_em: new Date().toISOString() }).eq("id", r.extrato_id);
    await db.from("robo").update({ extrato_id: null, etapa: null, nome: null }).eq("casa_id", casaId);
    return perguntarProxima(casaId);
  }
  if (resp.tipo === "naoSei") {
    await lancarAIdentificar(casaId, r.extrato_id, quem);
    await db.from("robo").update({ extrato_id: null, etapa: null, nome: null }).eq("casa_id", casaId);
    await enviarTexto(m.grupo, "❓ Guardei em *A identificar*. Já entra no app (sem categoria) e vocês resolvem depois na tela Banco e WhatsApp.");
    return perguntarProxima(casaId);
  }
  if (resp.tipo === "ignorar") {
    await ignorar(casaId, r.extrato_id, quem);
    await enviarTexto(m.grupo, "👍 Combinado, não lancei essa.");
    await db.from("robo").update({ extrato_id: null, etapa: null, nome: null }).eq("casa_id", casaId);
    return perguntarProxima(casaId);
  }

  const sug: Sugestao = ctx.sugestao;
  if (etapa === "nome" || resp.tipo === "nome") {
    const nome = resp.tipo === "nome" ? resp.nome : r.nome || sug.nome;
    const catSug = resp.tipo === "nome" ? categoriaPeloNome(ctx.estado, nome, ctx.lista, ehReceita(ctx.mov), sug.categoriaId) : sug.categoriaId;
    await db.from("robo").update({ etapa: "categoria", nome }).eq("casa_id", casaId);
    await enviarTexto(m.grupo, textoCategoria(nome, ctx.lista, catSug));
    return;
  }
  // etapa categoria
  const nome = r.nome || sug.nome;
  const categoriaId = resp.tipo === "categoria" ? resp.id : categoriaPeloNome(ctx.estado, nome, ctx.lista, ehReceita(ctx.mov), sug.categoriaId);
  if (!categoriaId) {
    await enviarTexto(m.grupo, "Responda o *número* da categoria.");
    return;
  }
  const { aprendeu } = await lancar(casaId, r.extrato_id, nome, categoriaId, quem);
  await db.from("robo").update({ extrato_id: null, etapa: null, nome: null }).eq("casa_id", casaId);
  const faltam = (await fila(casaId)).length;
  await enviarTexto(m.grupo, textoLancado(nome, ctx.mov.valor, nomeCategoria(ctx.estado, categoriaId), ctx.mov.contraparte || ctx.mov.descricao, aprendeu, faltam));
  await perguntarProxima(casaId);
}
/* eslint-enable @typescript-eslint/no-explicit-any */
