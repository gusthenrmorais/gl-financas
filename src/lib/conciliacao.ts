// Conciliação automática do extrato do banco com o GL Finanças. Funções puras (testadas em conciliacao.test.ts):
// o servidor usa pra decidir o que fazer com cada movimentação, e o app usa pra aplicar no documento da casa.
//
// Para cada movimentação nova:
//   1. já existe no app (lançado à mão ou parcela importada)?  → vincula, sem perguntar nada
//   2. é pagamento da fatura do cartão?                         → vira pagamento da fatura
//   3. é transferência entre duas contas da casa?               → vira transferência
//   4. o robô já aprendeu esse recebedor/loja?                  → lança sozinho com o nome e a categoria aprendidos
//   5. senão                                                    → pergunta no grupo do WhatsApp (nome e categoria)
import type { Cartao, Estado, PagamentoFatura, Tag, Transacao } from "./tipos";
import { somarMeses } from "./formato";
import { datasFatura, efeitoNaConta, faturaDaCompra, saldoConta } from "./calculos";
import { gerarLancamentos } from "./lancamentos";

export type Meio = "pix" | "debito" | "credito" | "boleto" | "ted" | "outro";

/** Movimentação do extrato, já traduzida do formato do banco. */
export interface Mov {
  id: string;
  contaBancoId: string;
  tipoConta: "BANK" | "CREDIT";
  data: string; // AAAA-MM-DD
  valor: number; // centavos; negativo = saiu dinheiro (ou compra no cartão), positivo = entrou
  descricao: string; // como veio do banco
  contraparte: string; // quem recebeu/pagou ou a loja, como veio do banco
  documento?: string; // CPF/CNPJ da contraparte (só dígitos)
  meio: Meio;
  parcela?: number;
  totalParcelas?: number;
  dataCompra?: string; // cartão: data da compra original
  cartaoFinal?: string; // últimos dígitos do cartão usado
  generico?: boolean; // o banco não disse quem recebeu ("PIX EMITIDO"): não aprende nem aplica regra
}

/** O que o app faz com a movimentação. */
export type Acao =
  | { tipo: "vincular"; transacaoId: string; rascunho: Transacao; ajustar?: boolean } // ajustar: o valor e a data do app passam a ser os do banco
  | { tipo: "salario"; ids: string[]; bancoId: string } // um depósito = vários lançamentos do app (salário menos descontos, ou um Pix que soma várias entradas)
  | { tipo: "lancar"; nome: string; categoriaId?: string; rascunho: Transacao; aIdentificar?: boolean }
  | { tipo: "fatura"; pagamento: PagamentoFatura }
  | { tipo: "transferencia"; rascunho: Transacao };

export interface Regra {
  chave: string;
  nome: string;
  categoriaId?: string | null;
}

// ---------- Texto ----------

export const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const RUIDO =
  /\b(pix|enviado|recebido|transf(erencia)?|compra|cartao|cart|deb(ito)?|cred(ito)?|elo|visa|master(card)?|pag(amento|to)?|pg|ltda|me|mei|eireli|epp|s\/?a|sa|br|bra|brasil|com|de|da|do|das|dos|e)\b/g;

/** "PIX ENVIADO JOAO DA SILVA 123" → "Joao Da Silva" ; "PAG*PadariaSaoJoao BELO HORIZO" → "Padariasaojoao Belo Horizo" */
export function limparNome(s: string): string {
  const t = s
    .replace(/\d{2}\/\d{2}(\/\d{2,4})?/g, " ") // datas
    .replace(/\b(parc(ela)?\.?\s*)?\d{1,2}\s*\/\s*\d{1,2}\b/gi, " ") // 02/10
    .replace(/[*_#|]+/g, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const semRuido = norm(t).replace(RUIDO, " ").replace(/\s+/g, " ").trim();
  const base = semRuido || norm(t);
  return base.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 60) || s.slice(0, 60);
}

/** Chave da regra: documento (CPF/CNPJ) quando tem; senão o nome sem números e ruído. */
export function chaveDe(m: Pick<Mov, "documento" | "contraparte" | "descricao">): string {
  if (m.documento && m.documento.replace(/\D/g, "").length >= 11) return "doc:" + m.documento.replace(/\D/g, "");
  return "nome:" + norm(limparNome(m.contraparte || m.descricao));
}

// ---------- Pluggy → Mov ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
export function movDoPluggy(tx: any, conta: { id: string; tipo: "BANK" | "CREDIT" }): Mov {
  const cents = Math.round(Number(tx.amount) * 100);
  // conta corrente: negativo = saída. Cartão: positivo = compra (vira negativo aqui), negativo = pagamento/estorno
  const valor = conta.tipo === "CREDIT" ? -cents : cents;
  const pd = tx.paymentData ?? {};
  const outro = valor < 0 ? pd.receiver : pd.payer;
  const metodo = String(pd.paymentMethod ?? "").toUpperCase();
  const desc = String(tx.description ?? tx.descriptionRaw ?? "");
  const d = norm(desc);
  let meio: Meio = "outro";
  if (conta.tipo === "CREDIT") meio = "credito";
  else if (metodo === "PIX" || /\bpix\b/.test(d)) meio = "pix";
  else if (metodo === "BOLETO" || /boleto|titulo/.test(d)) meio = "boleto";
  else if (metodo === "TED" || metodo === "DOC" || /\bted\b|\bdoc\b/.test(d)) meio = "ted";
  else if (/compra|cartao|deb\.? ?vis|debito|maestro|elo/.test(d)) meio = "debito";
  const ccm = tx.creditCardMetadata ?? {};
  const doc = outro?.documentNumber?.value ?? tx.merchant?.cnpj ?? "";
  return {
    id: String(tx.id),
    contaBancoId: conta.id,
    tipoConta: conta.tipo,
    data: String(tx.date).slice(0, 10),
    valor,
    descricao: desc,
    contraparte: String(outro?.name ?? tx.merchant?.businessName ?? tx.merchant?.name ?? desc),
    documento: doc ? String(doc).replace(/\D/g, "") : undefined,
    meio,
    parcela: ccm.totalInstallments > 1 ? Number(ccm.installmentNumber) : undefined,
    totalParcelas: ccm.totalInstallments > 1 ? Number(ccm.totalInstallments) : undefined,
    dataCompra: ccm.purchaseDate ? String(ccm.purchaseDate).slice(0, 10) : undefined,
    cartaoFinal: ccm.cardNumber ? String(ccm.cardNumber).replace(/\D/g, "").slice(-4) || undefined : undefined,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- Sugestão de nome e categoria ----------

const PALAVRAS_CATEGORIA: [RegExp, string[]][] = [
  [/supermerc|mercado|atacad|hortifruti|sacolao|acougue|mercearia|assai|atacadao|carrefour|bh\b|epa\b/, ["supermercado", "alimentacao"]],
  [/padaria|panific|cafe/, ["padaria e cafe", "alimentacao"]],
  [/lanch|pizz|burger|ifood|sorvet|gelat|acai|doceria|confeit|food/, ["lanche, pizza e doce", "alimentacao"]],
  [/restaur|bar\b|marmit|churras|chopp/, ["almoco, restaurante e bar", "alimentacao"]],
  [/posto|combust|gasolin|shell|ipiranga|petrobras|\bbr\b/, ["combustivel", "transporte"]],
  [/uber|99|estacion|pedagio|onibus|metro/, ["transporte"]],
  [/farmac|drogar|droga|raia|pacheco|americana\b/, ["farmacia", "saude"]],
  [/unimed|plano de saude/, ["plano de saude", "saude"]],
  [/hospital|clinic|laborat|medic|odonto|dentist|psico|terap/, ["consultas, exames e cirurgias", "saude"]],
  [/netflix|spotify|apple|icloud|google|youtube|amazon prime|disney|hbo|max\b|deezer|chatgpt|openai/, ["streaming e aplicativos", "assinatura"]],
  [/cabelo|barbear|salao|estetic|manicure|unha|sobrancel|beleza|perfum|botic/, ["beleza e cabelo", "beleza"]],
  [/renner|riachuelo|c&a|cea\b|hering|zara|shein|calcad|roupa|moda|confecc/, ["roupas e acessorios", "vestuario"]],
  [/escola|curso|faculd|livrar|udemy|colegio/, ["educacao"]],
  [/cinema|ingresso|show|teatro|parque|viagem|hotel|airbnb|booking|latam|gol\b|azul\b/, ["passeios", "lazer", "viagem"]],
  [/tarifa|anuidade|iof|juros|cesta|manutencao conta/, ["impostos e tarifas", "tarifas banco", "operacao bancaria"]],
  [/energia|cemig|copasa|agua|luz|internet|vivo|claro|tim\b|oi\b|condominio|aluguel/, ["luz, agua, gas e internet", "casa", "servicos"]],
  [/shopee|mercado livre|mercadolivre|magalu|magazine|americanas|amazon|aliexpress|temu/, ["compras"]],
];

const VAZIAS = new Set(["ltda", "me", "sa", "comercio", "servicos", "de", "da", "do", "e", "cia", "loja", "eireli"]);
const palavras = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !VAZIAS.has(w) && !/^\d+$/.test(w));

export interface Sugestao {
  nome: string;
  categoriaId?: string;
  origem: "regra" | "historico" | "palavra" | "banco";
}

/** O nome do extrato diz algo além de "PIX ENVIADO" / "COMPRA CARTAO"? */
export const temInformacao = (desc: string) => norm(desc).replace(/[^a-z ]/g, " ").replace(RUIDO, " ").trim().length > 2;

/** Descrição já usada pela casa parecida com `texto` (palavras em comum), com a categoria mais usada nela. */
function parecidoNoHistorico(estado: Estado, texto: string, receita: boolean): { desc: string; cat?: string } | null {
  const alvo = new Set(palavras(texto));
  if (!alvo.size) return null;
  const porDescricao = new Map<string, { n: number; cats: Map<string, number> }>();
  for (const t of estado.transacoes) {
    if (!t.descricao || (receita ? t.tipo !== "receita" : t.tipo === "receita" || t.tipo === "transferencia")) continue;
    if (norm(t.descricao).startsWith("a identificar")) continue;
    const k = t.descricao.trim();
    const e = porDescricao.get(k) ?? { n: 0, cats: new Map() };
    e.n++;
    if (t.categoriaId) e.cats.set(t.categoriaId, (e.cats.get(t.categoriaId) ?? 0) + 1);
    porDescricao.set(k, e);
  }
  let melhor: { desc: string; nota: number; n: number; cat?: string } | null = null;
  for (const [desc, e] of porDescricao) {
    const ws = [...new Set(palavras(desc))];
    if (!ws.length) continue;
    const comum = ws.filter((w) => alvo.has(w)).length;
    // 2+ palavras em comum, ou a descrição é uma palavra só e ela aparece (ex.: "Spotify")
    if (!(comum >= 2 || (ws.length === 1 && comum === 1))) continue;
    const nota = comum / Math.max(ws.length, alvo.size);
    if (!melhor || nota > melhor.nota || (nota === melhor.nota && e.n > melhor.n)) {
      melhor = { desc, nota, n: e.n, cat: [...e.cats].sort((a, b) => b[1] - a[1])[0]?.[0] };
    }
  }
  return melhor;
}

function categoriaPorPalavra(estado: Estado, texto: string, receita: boolean): string | undefined {
  const cats = estado.categorias.filter((c) => !c.arquivada && c.tipo === (receita ? "receita" : "despesa"));
  const t = norm(texto);
  for (const [re, nomes] of PALAVRAS_CATEGORIA) {
    if (!re.test(t)) continue;
    const cat = nomes.map((n) => cats.find((c) => norm(c.nome) === n)).find(Boolean);
    if (cat) return cat.id;
  }
  return undefined;
}

/** Categoria pra um nome que a pessoa escreveu: o mesmo nome no histórico > nome parecido > palavras conhecidas. */
export function categoriaParaNome(estado: Estado, nome: string, receita: boolean, padrao?: string): string | undefined {
  const conta = new Map<string, number>();
  for (const t of estado.transacoes) if (t.categoriaId && norm(t.descricao) === norm(nome)) conta.set(t.categoriaId, (conta.get(t.categoriaId) ?? 0) + 1);
  const exata = [...conta].sort((a, b) => b[1] - a[1])[0]?.[0];
  return exata ?? parecidoNoHistorico(estado, nome, receita)?.cat ?? categoriaPorPalavra(estado, nome, receita) ?? padrao;
}

/** Sugere nome e categoria: regra aprendida > lançamentos parecidos da casa > palavras conhecidas > nome do banco. */
export function sugerir(estado: Estado, m: Mov, regras: Regra[]): Sugestao {
  const regra = m.generico ? undefined : regras.find((r) => r.chave === chaveDe(m));
  if (regra) return { nome: regra.nome, categoriaId: regra.categoriaId ?? undefined, origem: "regra" };
  if (m.generico && m.meio === "pix") return { nome: "Pix", origem: "banco" };
  const limpo = limparNome(m.contraparte || m.descricao);
  const receita = m.valor > 0 && m.tipoConta === "BANK";
  const texto = m.contraparte + " " + (temInformacao(m.descricao) ? m.descricao : "");
  const parecido = parecidoNoHistorico(estado, texto, receita);
  if (parecido) return { nome: parecido.desc, categoriaId: parecido.cat, origem: "historico" };
  const cat = categoriaPorPalavra(estado, texto, receita);
  if (cat) return { nome: limpo, categoriaId: cat, origem: "palavra" };
  return { nome: limpo, origem: "banco" };
}

// ---------- Conciliação ----------

/** Lançamento que veio do SMS do banco (na hora): o extrato de verdade, quando chegar, toma o lugar dele. */
export const provisorio = (bancoId?: string) => !!bancoId && bancoId.startsWith("sms:");
export const TAG_A_IDENTIFICAR = "A identificar";

const diasEntre = (a: string, b: string) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);

/** Destino no app: id de uma conta ou de um cartão. */
export type Destino = { conta?: string; cartao?: Cartao };

export function resolverDestino(estado: Estado, destinoId: string | null | undefined): Destino | null {
  if (!destinoId) return null;
  const cartao = estado.cartoes.find((c) => c.id === destinoId);
  if (cartao) return { cartao };
  if (estado.contas.some((c) => c.id === destinoId)) return { conta: destinoId };
  return null;
}

/** Lançamento já existente no app que é essa movimentação (mesmo valor, mesma conta/cartão, data perto). */
export function acharVinculo(estado: Estado, m: Mov, destino: Destino, reservados: Set<string> = new Set()): Transacao | null {
  const valor = Math.abs(m.valor);
  const livres = estado.transacoes.filter((t) => (!t.bancoId || (provisorio(t.bancoId) && !provisorio(m.id))) && !reservados.has(t.id) && t.valor === valor);
  if (destino.cartao) {
    const c = destino.cartao;
    const cands = livres.filter((t) => t.tipo === "cartao" && t.cartaoId === c.id);
    if (m.parcela && m.totalParcelas) {
      const ref = m.dataCompra ?? m.data;
      const p = cands
        .filter((t) => t.parcela === m.parcela && t.totalParcelas === m.totalParcelas && diasEntre(t.data, ref) <= 5)
        .sort((a, b) => diasEntre(a.data, ref) - diasEntre(b.data, ref))[0];
      if (p) return p;
      // compra parcelada em que a data do banco é a da fatura: casa pela fatura esperada
      const fatura = faturaDaCompra(c, m.data);
      return cands.find((t) => t.parcela === m.parcela && t.totalParcelas === m.totalParcelas && t.fatura === fatura) ?? null;
    }
    return cands.filter((t) => !t.totalParcelas && diasEntre(t.data, m.dataCompra ?? m.data) <= 3).sort((a, b) => diasEntre(a.data, m.data) - diasEntre(b.data, m.data))[0] ?? null;
  }
  const tipo = m.valor < 0 ? "despesa" : "receita";
  const cands = livres.filter(
    (t) =>
      (t.tipo === tipo && t.contaId === destino.conta) ||
      (t.tipo === "transferencia" && (m.valor < 0 ? t.contaId : t.contaDestinoId) === destino.conta),
  );
  return cands.filter((t) => diasEntre(t.data, m.data) <= 3).sort((a, b) => diasEntre(a.data, m.data) - diasEntre(b.data, m.data))[0] ?? null;
}

/**
 * Lançamentos do app que podem ser essa movimentação, mas com valor ou data diferentes (conta paga atrasada, com multa,
 * em outro dia). Só sugere: quem confirma é a pessoa.
 */
export function parecidos(estado: Estado, m: Mov, contaId: string, usados: Set<string> = new Set()): Transacao[] {
  const valor = Math.abs(m.valor);
  const doBanco = new Set(palavras(`${m.contraparte} ${m.descricao}`));
  return estado.transacoes
    .filter((t) => t.tipo === (m.valor < 0 ? "despesa" : "receita") && t.contaId === contaId && !t.bancoId && !t.ignorar && !usados.has(t.id))
    .map((t) => ({ t, dias: diasEntre(t.data, m.data), dif: Math.abs(t.valor - valor), nome: palavras(t.descricao).some((w) => doBanco.has(w)) }))
    .filter((x) => x.dias <= 20 && (x.dif === 0 || (x.nome && x.dif <= valor * 0.3) || (x.dias <= 5 && x.dif <= Math.max(500, valor * 0.03))))
    .sort((a, b) => Number(b.nome) - Number(a.nome) || a.dif - b.dif || a.dias - b.dias)
    .slice(0, 3)
    .map((x) => x.t);
}

/**
 * Salário que cai já descontado: no app ele é o bruto (uma ou mais receitas "Salário" do mesmo dia, ex.: com 13º) e
 * cada desconto é uma despesa desse dia. Devolve o grupo que dá exatamente o valor depositado, só se for um só.
 */
export function salarioLiquido(estado: Estado, m: Mov, contaId: string, reservados: Set<string>): string[] | null {
  if (m.tipoConta !== "BANK" || m.valor <= 0) return null;
  const salario = new Set(estado.categorias.filter((c) => c.tipo === "receita" && norm(c.nome) === "salario").map((c) => c.id));
  const livres = estado.transacoes.filter((t) => t.contaId === contaId && !t.bancoId && !t.ignorar && !reservados.has(t.id) && diasEntre(t.data, m.data) <= 3);
  const achados: string[][] = [];
  for (const dia of new Set(livres.map((t) => t.data))) {
    const brutos = livres.filter((t) => t.data === dia && t.tipo === "receita" && salario.has(t.categoriaId ?? ""));
    const gastos = livres.filter((t) => t.data === dia && t.tipo === "despesa");
    const falta = brutos.reduce((s, t) => s + t.valor, 0) - m.valor;
    if (!brutos.length || falta <= 0 || gastos.length > 16) continue;
    for (let b = 1; b < 1 << gastos.length; b++) {
      const usados = gastos.filter((_, i) => b & (1 << i));
      if (usados.reduce((s, t) => s + t.valor, 0) === falta) achados.push([...brutos, ...usados].map((t) => t.id));
    }
  }
  return achados.length === 1 ? achados[0] : null;
}

/** Um depósito só que a casa lançou separado no app (ex.: um Pix repondo três coisas). Só se a soma for única. */
export function depositoSomado(estado: Estado, m: Mov, contaId: string, reservados: Set<string>): string[] | null {
  if (m.tipoConta !== "BANK" || m.valor <= 0) return null;
  const livres = estado.transacoes.filter((t) => t.tipo === "receita" && t.contaId === contaId && !t.bancoId && !t.ignorar && !reservados.has(t.id) && diasEntre(t.data, m.data) <= 3);
  const achados: string[][] = [];
  for (const dia of new Set(livres.map((t) => t.data))) {
    const rs = livres.filter((t) => t.data === dia);
    if (rs.length < 2 || rs.length > 12) continue;
    for (let b = 1; b < 1 << rs.length; b++) {
      const usados = rs.filter((_, i) => b & (1 << i));
      if (usados.length > 1 && usados.reduce((s, t) => s + t.valor, 0) === m.valor) achados.push(usados.map((t) => t.id));
    }
  }
  return achados.length === 1 ? achados[0] : null;
}

const RE_FATURA = /fatura|pagto cart|pag(amento)? cart|cartao de credito|sicoobcard|pgto cartao|deb aut cart/;

/** Pagamento da fatura do cartão saindo da conta corrente. */
export function faturaPaga(estado: Estado, m: Mov, contaId: string): PagamentoFatura | null {
  if (m.tipoConta !== "BANK" || m.valor >= 0 || !RE_FATURA.test(norm(m.descricao + " " + m.contraparte))) return null;
  const cartoes = estado.cartoes.filter((c) => !c.arquivado && c.contaPagamentoId === contaId);
  const cartao = cartoes[0] ?? estado.cartoes.find((c) => !c.arquivado);
  if (!cartao) return null;
  // a fatura cujo vencimento fica mais perto da data do pagamento
  const mes = m.data.slice(0, 7);
  const fatura = [somarMeses(mes, -1), mes, somarMeses(mes, 1)].sort(
    (a, b) => diasEntre(datasFatura(cartao, a).vencimento, m.data) - diasEntre(datasFatura(cartao, b).vencimento, m.data),
  )[0];
  return { id: "", cartaoId: cartao.id, fatura, contaId, valor: -m.valor, data: m.data, bancoId: m.id };
}

/** Lançamento novo montado a partir da movimentação. */
export function rascunhoDe(m: Mov, destino: Destino, nome: string, categoriaId?: string): Transacao {
  const base: Transacao = {
    id: "", tipo: "despesa", valor: Math.abs(m.valor), data: m.data, descricao: nome, categoriaId, paga: true, tags: [],
    observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", bancoId: m.id,
  };
  if (destino.cartao) {
    const c = destino.cartao;
    const compra = m.dataCompra ?? m.data;
    const fatura =
      m.parcela && m.totalParcelas
        ? somarMeses(faturaDaCompra(c, compra), m.parcela - 1)
        : faturaDaCompra(c, compra);
    return { ...base, tipo: "cartao", cartaoId: c.id, data: compra, fatura, parcela: m.parcela, totalParcelas: m.totalParcelas };
  }
  return { ...base, tipo: m.valor < 0 ? "despesa" : "receita", contaId: destino.conta };
}

export interface Decisao {
  id: string;
  situacao: "novo" | "perguntar" | "pronto" | "ignorado";
  acao?: Acao;
}

/**
 * Decide o que fazer com um lote de movimentações novas.
 * destinos: contaBancoId → id da conta/cartão no app. Sem destino, a movimentação espera ("novo").
 */
export function decidir(estado: Estado, movs: Mov[], destinos: Record<string, string | null | undefined>, regras: Regra[]): Decisao[] {
  const reservados = new Set<string>();
  const out = new Map<string, Decisao>();
  const destinoDe = (m: Mov) => resolverDestino(estado, destinos[m.contaBancoId]);

  // transferências entre contas da casa: mesmo valor saindo de uma e entrando na outra (até 1 dia)
  const banco = movs.filter((m) => m.tipoConta === "BANK" && destinoDe(m)?.conta);
  for (const saida of banco.filter((m) => m.valor < 0)) {
    if (out.has(saida.id)) continue;
    const entrada = banco.find(
      (e) => !out.has(e.id) && e.valor === -saida.valor && e.contaBancoId !== saida.contaBancoId && destinoDe(e)!.conta !== destinoDe(saida)!.conta && diasEntre(e.data, saida.data) <= 1,
    );
    if (!entrada) continue;
    const de = destinoDe(saida)!.conta!, para = destinoDe(entrada)!.conta!;
    const existente = estado.transacoes.find(
      (t) => t.tipo === "transferencia" && !t.bancoId && t.valor === entrada.valor && t.contaId === de && t.contaDestinoId === para && diasEntre(t.data, saida.data) <= 3,
    );
    const rascunho: Transacao = {
      ...rascunhoDe(saida, { conta: de }, "Transferência entre contas"),
      tipo: "transferencia", contaDestinoId: para, categoriaId: undefined,
    };
    if (existente) {
      reservados.add(existente.id);
      out.set(saida.id, { id: saida.id, situacao: "pronto", acao: { tipo: "vincular", transacaoId: existente.id, rascunho } });
    } else out.set(saida.id, { id: saida.id, situacao: "pronto", acao: { tipo: "transferencia", rascunho } });
    out.set(entrada.id, { id: entrada.id, situacao: "ignorado" });
  }

  for (const m of movs) {
    if (out.has(m.id)) continue;
    const destino = destinoDe(m);
    if (!destino) {
      out.set(m.id, { id: m.id, situacao: "novo" });
      continue;
    }
    // no cartão, crédito = pagamento da fatura (já lançado pela conta) ou estorno
    if (destino.cartao && m.valor > 0) {
      out.set(m.id, { id: m.id, situacao: "ignorado" });
      continue;
    }
    const vinc = acharVinculo(estado, m, destino, reservados);
    if (vinc) {
      reservados.add(vinc.id);
      out.set(m.id, { id: m.id, situacao: "pronto", acao: { tipo: "vincular", transacaoId: vinc.id, rascunho: rascunhoDe(m, destino, vinc.descricao, vinc.categoriaId) } });
      continue;
    }
    if (destino.conta) {
      const pag = faturaPaga(estado, m, destino.conta);
      if (pag) {
        out.set(m.id, { id: m.id, situacao: "pronto", acao: { tipo: "fatura", pagamento: pag } });
        continue;
      }
    }
    const folha = destino.conta ? (salarioLiquido(estado, m, destino.conta, reservados) ?? depositoSomado(estado, m, destino.conta, reservados)) : null;
    if (folha) {
      folha.forEach((id) => reservados.add(id));
      out.set(m.id, { id: m.id, situacao: "pronto", acao: { tipo: "salario", ids: folha, bancoId: m.id } });
      continue;
    }
    const s = sugerir(estado, m, regras);
    if (s.origem === "regra")
      out.set(m.id, { id: m.id, situacao: "pronto", acao: { tipo: "lancar", nome: s.nome, categoriaId: s.categoriaId, rascunho: rascunhoDe(m, destino, s.nome, s.categoriaId) } });
    else out.set(m.id, { id: m.id, situacao: "perguntar" });
  }
  return movs.map((m) => out.get(m.id)!);
}

// ---------- Aplicar no documento da casa (lado do app) ----------

const novoIdLocal = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

/**
 * Aplica as ações no estado. Idempotente: o que já tem bancoId no app não entra de novo.
 * Devolve só as listas que mudaram (mesma referência quando nada mudou).
 */
export function aplicarAcoes(estado: Estado, acoes: Acao[]): Pick<Estado, "transacoes" | "pagamentosFatura" | "tags"> {
  let transacoes = estado.transacoes;
  let pagamentosFatura = estado.pagamentosFatura;
  let tags = estado.tags;
  const agora = new Date().toISOString();
  const jaTem = (bancoId?: string) =>
    !!bancoId && (transacoes.some((t) => t.bancoId === bancoId) || pagamentosFatura.some((p) => p.bancoId === bancoId));
  const tagAIdentificar = (): string => {
    let t = tags.find((x) => norm(x.nome) === norm(TAG_A_IDENTIFICAR));
    if (!t) {
      t = { id: novoIdLocal(), nome: TAG_A_IDENTIFICAR } as Tag;
      tags = [...tags, t];
    }
    return t.id;
  };

  for (const a of acoes) {
    if (a.tipo === "fatura") {
      const p = a.pagamento;
      if (jaTem(p.bancoId)) continue;
      // a casa já registrou esse pagamento no app: só marca como conciliado
      const manual = pagamentosFatura
        .filter((x) => !x.bancoId && x.cartaoId === p.cartaoId && x.contaId === p.contaId && x.valor === p.valor && diasEntre(x.data, p.data) <= 5)
        .sort((x, y) => diasEntre(x.data, p.data) - diasEntre(y.data, p.data))[0];
      if (manual) {
        pagamentosFatura = pagamentosFatura.map((x) => (x.id === manual.id ? { ...x, bancoId: p.bancoId } : x));
        continue;
      }
      pagamentosFatura = [...pagamentosFatura, { ...a.pagamento, id: novoIdLocal() }];
      continue;
    }
    if (a.tipo === "salario") {
      if (jaTem(a.bancoId)) continue;
      const ids = new Set(a.ids);
      transacoes = transacoes.map((t) => (ids.has(t.id) && !t.bancoId ? { ...t, bancoId: a.bancoId, paga: true } : t));
      continue;
    }
    const r = a.rascunho;
    if (jaTem(r.bancoId)) continue;
    if (a.tipo === "vincular") {
      const alvo = transacoes.find((t) => t.id === a.transacaoId && (!t.bancoId || (provisorio(t.bancoId) && !provisorio(r.bancoId))));
      if (alvo) {
        transacoes = transacoes.map((t) => (t.id === alvo.id ? { ...t, bancoId: r.bancoId, paga: true, ...(a.ajustar ? { valor: r.valor, data: r.data } : {}) } : t));
        continue;
      }
      // apagaram o lançamento nesse meio tempo: entra como novo
    }
    // o extrato chegou e o SMS dessa compra já tinha virado lançamento: só troca pelo id do banco
    if (!provisorio(r.bancoId)) {
      const doSms = transacoes.find(
        (t) => provisorio(t.bancoId) && t.valor === r.valor && t.tipo === r.tipo && (t.contaId ?? t.cartaoId) === (r.contaId ?? r.cartaoId) && diasEntre(t.data, r.data) <= 2,
      );
      if (doSms) {
        transacoes = transacoes.map((t) => (t.id === doSms.id ? { ...t, bancoId: r.bancoId } : t));
        continue;
      }
    }
    const extra: Partial<Transacao> = a.tipo === "lancar" && a.aIdentificar ? { tags: [...r.tags, tagAIdentificar()] } : {};
    // compra parcelada nova (parcela 1): cria todas as parcelas, a primeira já conciliada
    if (r.tipo === "cartao" && r.parcela === 1 && r.totalParcelas && r.totalParcelas > 1) {
      const parcelas = gerarLancamentos(
        { ...r, ...extra, valor: r.valor * r.totalParcelas, bancoId: undefined },
        { parcelas: r.totalParcelas },
      ).map((t, i) => ({ ...t, valor: r.valor, bancoId: i === 0 ? r.bancoId : undefined }));
      transacoes = [...transacoes, ...parcelas];
      continue;
    }
    transacoes = [...transacoes, { ...r, ...extra, id: novoIdLocal(), criadaEm: agora }];
  }
  return { transacoes, pagamentosFatura, tags };
}

// ---------- Onde está a diferença ----------

export interface LinhaBanco { id: string; data: string; valor: number; situacao: string }
export interface SoNoApp { id: string; fatura: boolean; nome: string; data: string; efeito: number }
export interface Diferenca {
  inicio: string; // primeira movimentação do extrato
  app: number; // saldo do app na data do extrato
  total: number; // banco - app
  faltaNomear: { n: number; valor: number };
  naoLancadas: { n: number; valor: number }; // estão no banco, mas a casa mandou não lançar (ou apagou do app)
  soNoApp: SoNoApp[]; // lançadas no app dentro do período do extrato, sem par no banco
  deAntes: number; // o resto: já vinha errado de antes do extrato
}

/** Separa a diferença entre o saldo do banco e o do app por motivo. A soma das partes é sempre a diferença. */
export function explicarDiferenca(estado: Estado, contaId: string, saldoBanco: number, saldoEm: string, linhas: LinhaBanco[]): Diferenca | null {
  const doPeriodo = linhas.filter((l) => l.data <= saldoEm);
  if (!doPeriodo.length) return null;
  const inicio = doPeriodo.reduce((m, l) => (l.data < m ? l.data : m), saldoEm);
  const noBanco = new Set(doPeriodo.map((l) => l.id));
  const noApp = new Set<string>();
  let app = saldoConta(estado, contaId, saldoEm, false);
  const soNoApp: SoNoApp[] = [];
  const ver = (id: string, fatura: boolean, nome: string, data: string, efeito: number, bancoId?: string) => {
    if (!efeito) return;
    if (bancoId && noBanco.has(bancoId)) {
      noApp.add(bancoId);
      if (data > saldoEm) app += efeito; // conciliada com o extrato, mas com data um pouco depois no app
    } else if (data >= inicio && data <= saldoEm) soNoApp.push({ id, fatura, nome, data, efeito });
  };
  for (const t of estado.transacoes) if (t.paga) ver(t.id, false, t.descricao, t.data, efeitoNaConta(t, contaId), t.bancoId);
  for (const p of estado.pagamentosFatura) if (p.contaId === contaId) ver(p.id, true, "Pagamento da fatura", p.data, -p.valor, p.bancoId);
  const fora = doPeriodo.filter((l) => !noApp.has(l.id));
  const somar = (ls: LinhaBanco[]) => ({ n: ls.length, valor: ls.reduce((s, l) => s + l.valor, 0) });
  const faltaNomear = somar(fora.filter((l) => l.situacao === "perguntar"));
  const naoLancadas = somar(fora.filter((l) => l.situacao !== "perguntar"));
  const total = saldoBanco - app;
  const deAntes = total - faltaNomear.valor - naoLancadas.valor + soNoApp.reduce((s, x) => s + x.efeito, 0);
  return { inicio, app, total, faltaNomear, naoLancadas, soNoApp: soNoApp.sort((a, b) => a.data.localeCompare(b.data)), deAntes };
}

// ---------- SMS do banco (compra na hora) ----------

/**
 * Lê o SMS de compra do banco. Formatos variam ("Compra aprovada no cartão final 1234 de R$ 32,50 em PADARIA X em
 * 04/12 às 10:32"; "Pix enviado de R$ 25,00 para JOAO..."): pega o que der e o resto o robô pergunta.
 */
export function lerSms(texto: string, hojeISO: string): Omit<Mov, "id" | "contaBancoId" | "tipoConta"> | null {
  const t = texto.replace(/\s+/g, " ").trim();
  const n = norm(t);
  if (/estorn|cancelad|negad|recusad|nao autoriz|codigo|token|senha/.test(n)) return null;
  const v = t.match(/R\$\s?(-?[\d.]+,\d{2})/i) ?? t.match(/\b(\d{1,3}(?:\.\d{3})*,\d{2})\b/);
  if (!v) return null;
  const valor = -Math.round(Number(v[1].replace(/\./g, "").replace(",", ".")) * 100);
  if (!valor) return null;
  const meio: Meio = /\bpix\b/.test(n) ? "pix" : /debito/.test(n) ? "debito" : "credito";
  const final = t.match(/final\s*(\d{4})/i)?.[1];
  // loja/recebedor: depois de "em", "para", "local", "estabelecimento" (o que não começar com número/R$)
  let contraparte = "";
  for (const m of t.matchAll(/\b(?:em|para|local:?|estab(?:elecimento)?:?|favorecido:?)\s+(.+?)(?=\s+(?:em|no dia|dia|as|às|valor|de R\$|no valor)\b|\s+\d{2}\/\d{2}|[,;.](?:\s|$)|$)/gi)) {
    const c = m[1].trim();
    if (c && !/^(r\$|\d|seu |sua |cartao|cartão|conta)/i.test(c)) {
      contraparte = c.slice(0, 60);
      break;
    }
  }
  const d = t.match(/\b(\d{2})\/(\d{2})(?:\/(\d{2,4}))?\b/);
  let data = hojeISO;
  if (d) {
    const ano = d[3] ? (d[3].length === 2 ? "20" + d[3] : d[3]) : hojeISO.slice(0, 4);
    const cand = `${ano}-${d[2]}-${d[1]}`;
    if (!Number.isNaN(Date.parse(cand)) && cand <= hojeISO) data = cand;
  }
  return { data, valor, descricao: t.slice(0, 160), contraparte: contraparte || "Compra (SMS)", meio, cartaoFinal: final };
}
