// Limites do mês por caixinha e o consultor ("posso comprar?"). Funções puras (testadas em limites.test.ts).
import type { Estado, Transacao } from "./tipos";
import { datasFatura } from "./calculos";
import { categoriaParaNome, norm } from "./conciliacao";
import { diasNoMes, nomeMes, partes, reais, somarDias, somarMeses } from "./formato";

/** Caixinha sem categoria: recebe o gasto das categorias sem limite e o que passou das outras. */
export const IMPREVISTOS = "imprevistos";
/** Gasto com esta tag vai ser devolvido por alguém: só passa pela conta e não usa o limite da casa. */
const TAG_REPOSTO = "Reembolso";

/** Mês em que o gasto usa o limite: compra no cartão conta no mês em que a fatura dela esteve aberta. */
export function mesDoGasto(estado: Pick<Estado, "cartoes">, t: Transacao): string {
  const c = t.tipo === "cartao" && t.fatura ? estado.cartoes.find((x) => x.id === t.cartaoId) : undefined;
  return c ? somarDias(datasFatura(c, t.fatura!).fechamento, -1).slice(0, 7) : t.data.slice(0, 7);
}

function gastosDoMes(estado: Estado, mes: string): Map<string, number> {
  const reposto = estado.tags.find((t) => t.nome === TAG_REPOSTO)?.id;
  const pai = new Map(estado.categorias.map((c) => [c.id, c.paiId ?? c.id]));
  const soma = new Map<string, number>();
  for (const t of estado.transacoes) {
    if ((t.tipo !== "despesa" && t.tipo !== "cartao") || t.ignorar || (reposto && t.tags.includes(reposto))) continue;
    if (mesDoGasto(estado, t) !== mes) continue;
    const k = pai.get(t.categoriaId ?? "") ?? "";
    soma.set(k, (soma.get(k) ?? 0) + t.valor);
  }
  return soma;
}

/** Tudo que a casa gastou (ou já comprometeu) no mês. */
export const totalGasto = (estado: Estado, mes: string) => [...gastosDoMes(estado, mes).values()].reduce((s, v) => s + v, 0);

/** Limite × gasto de cada caixinha do mês. Imprevistos vem por último. */
export function orcamentoDoMes(estado: Estado, mes: string, mesDosLimites = mes) {
  const gastos = gastosDoMes(estado, mes);
  const limites = estado.orcamentos.filter((o) => o.mes === mesDosLimites);
  const caixas = limites
    .filter((o) => o.categoriaId !== IMPREVISTOS)
    .map((o) => {
      const c = estado.categorias.find((x) => x.id === o.categoriaId);
      const gasto = [o.categoriaId, ...(o.junto ?? [])].reduce((s, id) => s + (gastos.get(id) ?? 0), 0);
      return { ...o, nome: o.nome ?? c?.nome ?? "—", cor: c?.cor ?? "#9E9E9E", icone: c?.icone ?? "outros", gasto };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const imp = limites.find((o) => o.categoriaId === IMPREVISTOS);
  if (!imp) return caixas;
  const total = [...gastos.values()].reduce((s, v) => s + v, 0);
  const dentro = caixas.reduce((s, c) => s + Math.min(c.gasto, c.valor), 0);
  return [...caixas, { ...imp, nome: "Imprevistos", cor: "#FB8C00", icone: "outros", gasto: total - dentro }];
}
export type Caixa = ReturnType<typeof orcamentoDoMes>[number];

/** Caixinhas do mês; sem limite definido nele, vale o último mês que teve. */
export function caixasVigentes(estado: Estado, mes: string): Caixa[] {
  const meses = [...new Set(estado.orcamentos.map((o) => o.mes))].filter((m) => m <= mes).sort();
  return meses.length ? orcamentoDoMes(estado, mes, meses[meses.length - 1]) : [];
}

// ---------- Leitura da pergunta ----------

const NUM = "(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(\\s*mil\\b)?";
function centavos(n: string, mil?: string): number {
  const limpo = /^\d{1,3}(\.\d{3})+/.test(n) ? n.replace(/\./g, "").replace(",", ".") : n.replace(",", ".");
  return Math.round(Number(limpo) * (mil ? 1000 : 1) * 100);
}

/** "tênis de 300 em 3x" → 30000 em 3; "10x de 120" → 120000 em 10. */
export function lerValor(texto: string): { valor?: number; parcelas: number } {
  let t = norm(texto).replace(/\bdia \d+/g, " ");
  const vezes = "(\\d{1,2})\\s*(?:x|vezes|parcelas)\\b";
  const cada = t.match(new RegExp(`${vezes}\\s*(?:de|por)?\\s*(?:r\\$)?\\s*${NUM}`));
  if (cada) return { valor: centavos(cada[2], cada[3]) * Math.max(1, Number(cada[1])), parcelas: Math.max(1, Number(cada[1])) };
  const p = t.match(new RegExp(vezes));
  const parcelas = p ? Math.max(1, Number(p[1])) : 1;
  if (p) t = t.replace(p[0], " ");
  const tentar = [`r\\$\\s*${NUM}`, `${NUM}\\s*(?:reais|real|conto|pila)`, `(?:gastar|custa|custando|por|de|valor|sao)\\s+${NUM}`];
  for (const re of tentar) {
    const m = t.match(new RegExp(re));
    if (m) return { valor: centavos(m[1], m[2]) || undefined, parcelas };
  }
  const todos = [...t.matchAll(new RegExp(NUM, "g"))];
  const u = todos[todos.length - 1];
  if (u) return { valor: centavos(u[1], u[2]) || undefined, parcelas };
  return { valor: /\bmil\b/.test(t) ? 100000 : undefined, parcelas };
}

// palavra → categoria-pai. A ordem importa: "roupa do bebê" é de Filhos.
const PALAVRAS: [RegExp, string][] = [
  [/\b(filh[oa]s?|bebe|fraldas?|formula|mamadeira|chupeta|brinquedos?|baba)\b/, "Filhos"],
  [/\b(presentes?|lembrancinha)\b/, "Presentes"],
  [/\b(dizimo|doacao|doacoes)\b/, "Doações"],
  [/\b(supermercado|mercado|compras? do mes|carnes?|acougue|feira|verduras?|frutas?|arroz|leite|ceia|hortifruti)\b/, "Supermercado"],
  [/\b(gasolina|combustivel|etanol|uber|pneus?|oficina|mecanico|ipva|lavar o carro|lavagem|estacionamento|pedagio)\b/, "Transporte"],
  [/\b(viagem|hotel|pousada|passagem|passagens)\b/, "Viagem"],
  [/\b(passeio|cinema|show|parque|clube|festa|hobby|jogo|videogame)\b/, "Lazer"],
  [/\b(almoco|jantar?|restaurante|pizza|lanche|hamburguer|acai|sorvete|ifood|delivery|marmita|marmitex|padaria|cafe|bar|chopp?|cerveja|sushi|pastel|churrascaria|comer fora)\b/, "Alimentação"],
  [/\b(remedios?|farmacia|consulta|medico|medica|exames?|dentista|terapia|academia|vitamina|plano de saude)\b/, "Saúde"],
  [/\b(roupas?|tenis|sapatos?|sandalia|vestido|blusa|camisas?|camisetas?|calcas?|shorts?|bermuda|bolsa|bone|relogio|brinco|colar)\b/, "Vestuário"],
  [/\b(perfume|maquiagem|cabelo|unhas?|sobrancelha|salao|barbeiro|barbearia|creme)\b/, "Beleza"],
  [/\b(moveis|movel|sofa|geladeira|fogao|tv|televisao|panelas?|tinta|pintura|jardim|plantas?|reforma|ferramentas?|tapete|cortina|lampada|micro-?ondas|airfryer|colchao|armario|energia|luz|agua|internet|casa)\b/, "Casa"],
  [/\b(netflix|spotify|assinatura|aplicativo|streaming|telefone|celular do mes)\b/, "Assinatura"],
  [/\b(consorcio|previdencia)\b/, "Investimentos"],
];
const ENFEITE =
  /\b(eu|a gente|posso|pode|poderia|da pra|quero|queria|vou|comprar|compro|gastar|gasto|pagar|pegar|levar|um|uma|uns|umas|o|a|os|as|de|do|da|no|na|em|com|pra|para|por|que|custa|custando|reais|real|conto|r\$|x|vezes|parcelas|parcelado|cartao|credito|debito|hoje|agora|quanto|tem|sobra|resta|falta|ainda|se|esse|essa|limite|passar?|passa|do limite|mes|oi|ola|valor|comprasse|seria|caberia|cabe)\b/g;

const doMesQueVem = (n: string) => /\b(mes que vem|proximo mes)\b/.test(n);

/** Caixinha da pergunta: nome da caixinha > palavras conhecidas > histórico de lançamentos da casa. */
export function acharCaixa(estado: Estado, caixas: Caixa[], texto: string): { caixa?: Caixa; categoriaId?: string } {
  const t = norm(texto).replace(/\b(mes que vem|proximo mes)\b/g, " ");
  const daCategoria = (id?: string) => {
    if (!id) return undefined;
    const pai = estado.categorias.find((c) => c.id === id)?.paiId ?? id;
    return caixas.find((c) => c.categoriaId === pai || c.junto?.includes(pai));
  };
  const palavra = PALAVRAS.find(([re]) => re.test(t))?.[1];
  const item = t.replace(/[\d.,?!$]+/g, " ").replace(ENFEITE, " ").replace(/\s+/g, " ").trim();
  const doHistorico = item.length > 2 ? categoriaParaNome(estado, item, false) : undefined;
  if (palavra) {
    const pai = estado.categorias.find((c) => !c.paiId && c.tipo === "despesa" && norm(c.nome) === norm(palavra));
    const caixa = daCategoria(pai?.id);
    // a subcategoria do histórico só vale se for da mesma caixinha
    if (caixa) return { caixa, categoriaId: daCategoria(doHistorico) === caixa ? doHistorico : pai!.id };
  }
  const porNome = caixas.find((c) => norm(c.nome).split(/[^a-z]+/).some((w) => w.length > 4 && t.split(/[^a-z]+/).includes(w)));
  if (porNome) return { caixa: porNome, categoriaId: porNome.categoriaId === IMPREVISTOS ? undefined : porNome.categoriaId };
  return { caixa: daCategoria(doHistorico), categoriaId: doHistorico };
}

// ---------- Resposta ----------

export type Tom = "sim" | "cuidado" | "nao" | "neutro";
export interface Compra { valor: number; parcelas: number; item: string; categoriaId?: string }
export interface RespostaConsultor {
  tom: Tom;
  titulo: string;
  linhas: string[];
  caixas: Caixa[]; // barras pra mostrar (já com a compra somada, quando for uma compra)
  escolher?: boolean; // falta saber a caixinha
  compra?: Compra; // pra lançar depois
  pendente?: Pendente;
}
export interface Pendente { texto: string; valor?: number; parcelas: number; caixaId?: string; categoriaId?: string; proximoMes: boolean }

const resta = (c?: Caixa) => (c ? c.valor - c.gasto : 0);

export function avaliar(estado: Estado, hoje: string, p: Pendente & { valor: number; caixaId: string }): RespostaConsultor {
  const mes = somarMeses(hoje.slice(0, 7), p.proximoMes ? 1 : 0);
  const caixas = caixasVigentes(estado, mes);
  const caixa = caixas.find((c) => c.categoriaId === p.caixaId)!;
  const imp = caixas.find((c) => c.categoriaId === IMPREVISTOS);
  const agora = Math.round(p.valor / p.parcelas);
  const antes = resta(caixa);
  const depois = antes - agora;
  const linhas: string[] = [];
  let tom: Tom;
  let titulo: string;
  if (depois >= 0) {
    const apertado = caixa.valor > 0 && (caixa.gasto + agora) / caixa.valor >= 0.85;
    tom = apertado ? "cuidado" : "sim";
    titulo = apertado ? "Cabe, mas fica no finalzinho do limite." : "Pode comprar. Cabe no limite.";
    linhas.push(`${caixa.nome}: restam ${reais(antes)} e ficariam ${reais(depois)} até o fim ${p.proximoMes ? "do mês que vem" : "do mês"}.`);
  } else if (caixa.categoriaId === IMPREVISTOS || !imp || resta(imp) < agora - Math.max(0, antes)) {
    tom = "nao";
    titulo = "Melhor não. Passa do limite.";
    linhas.push(antes > 0 ? `${caixa.nome}: só restam ${reais(antes)}, e a compra passa em ${reais(-depois)}.` : `${caixa.nome}: o limite já acabou${antes < 0 ? ` e passou em ${reais(-antes)}` : ""}.`);
    if (imp && caixa !== imp) linhas.push(`Os imprevistos também não cobrem: restam ${reais(Math.max(0, resta(imp)))}.`);
    linhas.push(antes > 0 ? `Dá para gastar até ${reais(antes)}, ou esperar virar o mês.` : "Se puder, espere virar o mês.");
  } else {
    const falta = agora - Math.max(0, antes);
    tom = "cuidado";
    titulo = "Passa do limite, mas os imprevistos cobrem.";
    linhas.push(antes > 0 ? `${caixa.nome}: restam ${reais(antes)}. A compra passa em ${reais(falta)}.` : `${caixa.nome}: o limite já acabou.`);
    linhas.push(`Tirando ${reais(falta)} dos imprevistos, sobram ${reais(resta(imp) - falta)} neles.`);
    linhas.push("Se não for urgente, espere virar o mês.");
  }
  if (p.parcelas > 1)
    linhas.push(`Em ${p.parcelas} vezes, são ${reais(agora)} por mês até ${nomeMes(somarMeses(mes, p.parcelas - 1), false)}. Os próximos meses já começam com essa parte do limite usada.`);
  // a caixinha mostrada já inclui a compra
  return {
    tom, titulo, linhas, caixas: [{ ...caixa, gasto: caixa.gasto + agora }],
    compra: p.proximoMes ? undefined : { valor: p.valor, parcelas: p.parcelas, item: p.texto, categoriaId: p.categoriaId },
  };
}

function situacao(caixas: Caixa[], hoje: string, mes: string): RespostaConsultor {
  const passou = caixas.filter((c) => resta(c) < 0 && c.categoriaId !== IMPREVISTOS);
  const imp = caixas.find((c) => c.categoriaId === IMPREVISTOS);
  const livre = caixas.reduce((s, c) => s + Math.max(0, resta(c)), 0);
  const linhas = [`Ainda cabem ${reais(livre)} em ${nomeMes(mes, false)}, somando todas as caixinhas.`];
  if (mes === hoje.slice(0, 7)) {
    const dias = diasNoMes(mes) - partes(hoje).dia;
    linhas.push(dias > 0 ? `Faltam ${dias} ${dias === 1 ? "dia" : "dias"} para virar o mês.` : "Hoje é o último dia do mês.");
  }
  if (passou.length) linhas.push(`Já passou: ${passou.map((c) => `${c.nome} (${reais(-resta(c))})`).join(", ")}.`);
  const estourou = !!imp && resta(imp) < 0;
  return { tom: estourou ? "nao" : passou.length ? "cuidado" : "sim", titulo: estourou ? "O mês já passou do limite." : "Como estão os limites", linhas, caixas };
}

export function responder(estado: Estado, texto: string, hoje: string, anterior?: Pendente): RespostaConsultor {
  const n = norm(texto);
  const soConsulta = /\b(quanto (?:tem|temos|resta|sobra|falta|ainda|posso)|como (?:esta|estao|ta|tao|estamos)|resumo|limites|situacao)\b/.test(n);
  const proximoMes = doMesQueVem(n) || (!soConsulta && !!anterior?.proximoMes);
  const mes = somarMeses(hoje.slice(0, 7), proximoMes ? 1 : 0);
  const caixas = caixasVigentes(estado, mes);
  if (!caixas.length) return { tom: "neutro", titulo: "Ainda não há limites definidos.", linhas: ["Defina os limites na tela Planejamento e eu passo a responder."], caixas: [] };

  const lido = lerValor(texto);
  const achou = acharCaixa(estado, caixas, texto);
  const base = soConsulta ? undefined : anterior;
  const valor = lido.valor ?? base?.valor;
  const p: Pendente = {
    texto: base && !achou.caixa ? base.texto : texto,
    valor,
    parcelas: lido.parcelas > 1 ? lido.parcelas : (base?.parcelas ?? 1),
    caixaId: achou.caixa?.categoriaId ?? base?.caixaId,
    categoriaId: achou.caixa ? achou.categoriaId : base?.categoriaId,
    proximoMes,
  };
  if (p.valor && p.caixaId) return avaliar(estado, hoje, { ...p, valor: p.valor, caixaId: p.caixaId });
  if (p.valor) return { tom: "neutro", titulo: `De qual caixinha sairiam esses ${reais(p.valor)}?`, linhas: ["Toque em uma opção ou escreva o que é."], caixas: [], escolher: true, pendente: p };
  if (p.caixaId) {
    const c = caixas.find((x) => x.categoriaId === p.caixaId)!;
    const r = resta(c);
    return {
      tom: r < 0 ? "nao" : c.gasto / c.valor >= 0.85 ? "cuidado" : "sim",
      titulo: r >= 0 ? `Restam ${reais(r)} em ${c.nome}.` : `${c.nome} já passou ${reais(-r)} do limite.`,
      linhas: [`Usado: ${reais(c.gasto)} de ${reais(c.valor)}.`, ...(soConsulta ? [] : ["Quanto custa? Me diga o valor que eu respondo se cabe."])],
      caixas: [c], pendente: soConsulta ? undefined : p,
    };
  }
  if (soConsulta) return situacao(caixas, hoje, mes);
  return { tom: "neutro", titulo: "Me diga o que é e quanto custa.", linhas: ['Por exemplo: "posso comprar um tênis de 300 reais?" ou "quanto sobra no supermercado?"'], caixas: [] };
}
