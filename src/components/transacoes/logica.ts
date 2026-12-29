// Lógica pura da tela de Transações, do Calendário e da Importação (testada em logica.test.ts).
import type { Estado, FiltroTransacoes, TipoTransacao, Transacao } from "../../lib/tipos";
import { dataDeExibicao, datasFatura, faturaDaCompra } from "../../lib/calculos";
import { descricaoCompleta } from "../../lib/lancamentos";
import { novoId, reais, ultimoDiaDoMes } from "../../lib/formato";
import type { LinhaImportada } from "../../lib/importar";

// ---------- Filtro ----------

/** Filtro rápido da pílula roxa ("Todas", "Receitas"...). */
export type TipoRapido = "todas" | TipoTransacao;

export const OPCOES_TIPO: { id: TipoRapido; rotulo: string }[] = [
  { id: "todas", rotulo: "Todas" },
  { id: "receita", rotulo: "Receitas" },
  { id: "despesa", rotulo: "Despesas" },
  { id: "transferencia", rotulo: "Transferências" },
  { id: "cartao", rotulo: "Despesas cartão" },
];

export const FILTRO_VAZIO: FiltroTransacoes = { categorias: [], contas: [], tags: [], situacoes: [], tipos: [] };

export function filtroAtivo(f: FiltroTransacoes): boolean {
  return !!(f.de || f.ate || f.categorias.length || f.contas.length || f.tags.length || f.situacoes.length || f.tipos.length);
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** A transação "passa" pela conta pedida (conta, destino da transferência, cartão ou conta de pagamento do cartão)? */
export function tocaConta(e: Estado, t: Transacao, id: string): boolean {
  if (t.contaId === id || t.contaDestinoId === id || t.cartaoId === id) return true;
  if (t.tipo === "cartao") return e.cartoes.find((c) => c.id === t.cartaoId)?.contaPagamentoId === id;
  return false;
}

/** Busca por descrição, observação ou valor ("139", "139,00", "R$ 139,00"). */
export function casaBusca(t: Transacao, busca: string): boolean {
  const b = norm(busca);
  if (!b) return true;
  if (norm(descricaoCompleta(t)).includes(b) || norm(t.observacao).includes(b)) return true;
  const digitos = b.replace(/[^\d,.]/g, "");
  if (!digitos) return false;
  const valorTexto = reais(t.valor).replace(/\s/g, " ");
  return valorTexto.includes(digitos) || String(t.valor / 100).replace(".", ",").includes(digitos);
}

export interface OpcoesLista {
  inicio: string; // AAAA-MM-DD (inclusive), comparado com a data de exibição
  fim: string;
  tipo: TipoRapido;
  contaId?: string;
  filtro: FiltroTransacoes;
  busca: string;
}

export function passaFiltro(e: Estado, t: Transacao, f: FiltroTransacoes): boolean {
  if (f.tipos.length && !f.tipos.includes(t.tipo)) return false;
  if (f.categorias.length) {
    const cat = e.categorias.find((c) => c.id === t.categoriaId);
    if (!t.categoriaId || !(f.categorias.includes(t.categoriaId) || (cat?.paiId && f.categorias.includes(cat.paiId)))) return false;
  }
  if (f.contas.length && !f.contas.some((id) => tocaConta(e, t, id))) return false;
  if (f.tags.length && !t.tags.some((id) => f.tags.includes(id))) return false;
  if (f.situacoes.length && !f.situacoes.includes(t.paga ? "paga" : "pendente")) return false;
  return true;
}

export interface ItemLista {
  t: Transacao;
  data: string; // data de exibição
}

/** Transações do período com todos os filtros, em ordem de data (e de criação no mesmo dia). */
export function filtrarTransacoes(e: Estado, op: OpcoesLista): ItemLista[] {
  return e.transacoes
    .map((t) => ({ t, data: dataDeExibicao(e, t) }))
    .filter(({ t, data }) => {
      if (data < op.inicio || data > op.fim) return false;
      if (op.tipo !== "todas" && t.tipo !== op.tipo) return false;
      if (op.contaId && !tocaConta(e, t, op.contaId)) return false;
      if (!passaFiltro(e, t, op.filtro)) return false;
      return casaBusca(t, op.busca);
    })
    .sort((a, b) => a.data.localeCompare(b.data) || a.t.criadaEm.localeCompare(b.t.criadaEm));
}

export function periodoDoMes(mes: string): { inicio: string; fim: string } {
  return { inicio: mes + "-01", fim: ultimoDiaDoMes(mes) };
}

/** Receitas, despesas (inclui cartão) e balanço da lista (sem as ignoradas). */
export function totaisDaLista(itens: ItemLista[]) {
  let receitas = 0;
  let despesas = 0;
  for (const { t } of itens) {
    if (t.ignorar) continue;
    if (t.tipo === "receita") receitas += t.valor;
    else if (t.tipo === "despesa" || t.tipo === "cartao") despesas += t.valor;
  }
  return { receitas, despesas, balanco: receitas - despesas };
}

// ---------- Linhas da tabela ----------

export type Linha =
  | { tipo: "transacao"; id: string; data: string; t: Transacao }
  | { tipo: "fatura"; id: string; data: string; cartaoId: string; fatura: string; valor: number; ids: string[] };

/** Monta as linhas; com `agruparPorCartao` as compras de uma mesma fatura viram uma linha só. */
export function montarLinhas(itens: ItemLista[], agruparPorCartao: boolean): Linha[] {
  const linhas: Linha[] = [];
  const faturas = new Map<string, Extract<Linha, { tipo: "fatura" }>>();
  for (const { t, data } of itens) {
    if (agruparPorCartao && t.tipo === "cartao" && t.cartaoId && t.fatura) {
      const chave = `${t.cartaoId}|${t.fatura}`;
      const ja = faturas.get(chave);
      if (ja) {
        ja.valor += t.valor;
        ja.ids.push(t.id);
      } else {
        const l = { tipo: "fatura" as const, id: "fatura-" + chave, data, cartaoId: t.cartaoId, fatura: t.fatura, valor: t.valor, ids: [t.id] };
        faturas.set(chave, l);
        linhas.push(l);
      }
    } else linhas.push({ tipo: "transacao", id: t.id, data, t });
  }
  return linhas;
}

/** Ordena por data (mantém a ordem estável dentro do dia). */
export function ordenarLinhas(linhas: Linha[], asc: boolean): Linha[] {
  const idx = new Map(linhas.map((l, i) => [l.id, i]));
  return [...linhas].sort((a, b) => (asc ? 1 : -1) * a.data.localeCompare(b.data) || idx.get(a.id)! - idx.get(b.id)!);
}

/** Índices das linhas que são a última do seu dia (onde entra a faixa "Saldo Previsto Final do Dia"). */
export function ultimasDoDia(linhas: Linha[]): Set<number> {
  const s = new Set<number>();
  linhas.forEach((l, i) => {
    if (i === linhas.length - 1 || linhas[i + 1].data !== l.data) s.add(i);
  });
  return s;
}

/** Pendentes vencidas (antes de hoje e não efetivadas). Cartão não entra (sempre efetivado). */
export function pendentesVencidas(e: Estado, dia: string): Transacao[] {
  return e.transacoes.filter((t) => !t.paga && t.tipo !== "cartao" && !t.ignorar && t.data < dia);
}

// ---------- Calendário ----------

/** 42 dias (6 semanas, domingo a sábado) que cobrem o mês. */
export function diasDaGrade(mes: string): string[] {
  const [ano, m] = mes.split("-").map(Number);
  const primeiro = new Date(ano, m - 1, 1);
  const inicio = new Date(ano, m - 1, 1 - primeiro.getDay());
  const pad = (n: number) => String(n).padStart(2, "0");
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
}

/** Soma de receitas e despesas por dia (data de exibição). Transferência não entra. */
export function somasPorDia(e: Estado, inicio: string, fim: string, somentePendentes: boolean) {
  const mapa = new Map<string, { receitas: number; despesas: number; qtd: number }>();
  for (const t of e.transacoes) {
    if (t.ignorar || t.tipo === "transferencia") continue;
    if (somentePendentes && t.paga) continue;
    const d = dataDeExibicao(e, t);
    if (d < inicio || d > fim) continue;
    const s = mapa.get(d) ?? { receitas: 0, despesas: 0, qtd: 0 };
    if (t.tipo === "receita") s.receitas += t.valor;
    else s.despesas += t.valor;
    s.qtd++;
    mapa.set(d, s);
  }
  return mapa;
}

// ---------- Importação ----------

export interface LinhaPrevia {
  chave: string;
  data: string;
  descricao: string;
  valor: number; // centavos com sinal
  destino: string; // id de conta ou cartão ("" = não escolhido)
  contaDestinoId?: string; // quando vira transferência (só exportação do próprio GL Finanças)
  categoriaId: string;
  marcada: boolean;
  duplicada: boolean;
}

/** Já existe transação com mesma data, valor e descrição? */
export function ehDuplicada(e: Estado, l: Pick<LinhaImportada, "data" | "valor" | "descricao">): boolean {
  const d = norm(l.descricao);
  const v = Math.abs(l.valor);
  return e.transacoes.some((t) => t.data === l.data && t.valor === v && (norm(t.descricao) === d || norm(descricaoCompleta(t)) === d));
}

/** Categoria sugerida: pelo nome da coluna categoria; senão pela mesma descrição em lançamentos antigos; senão a primeira do tipo. */
export function sugerirCategoria(e: Estado, l: LinhaImportada): string {
  const tipo = l.valor < 0 ? "despesa" : "receita";
  const doTipo = e.categorias.filter((c) => c.tipo === tipo && !c.arquivada);
  if (l.categoria) {
    const c = doTipo.find((x) => norm(x.nome) === norm(l.categoria!));
    if (c) return c.id;
  }
  const d = norm(l.descricao);
  if (d) {
    const antiga = [...e.transacoes]
      .filter((t) => t.categoriaId && (norm(t.descricao) === d || norm(descricaoCompleta(t)) === d))
      .sort((a, b) => b.data.localeCompare(a.data))
      .find((t) => doTipo.some((c) => c.id === t.categoriaId));
    if (antiga?.categoriaId) return antiga.categoriaId;
  }
  return doTipo[0]?.id ?? "";
}

function acharDestino(e: Estado, nome: string | undefined, valor: number): string | undefined {
  if (!nome) return undefined;
  const n = norm(nome);
  const conta = e.contas.find((c) => !c.arquivada && norm(c.nome) === n);
  if (conta) return conta.id;
  if (valor < 0) return e.cartoes.find((c) => !c.arquivado && norm(c.nome) === n)?.id;
  return undefined;
}

/** Prepara a prévia: sugere conta/categoria e desmarca as duplicadas. */
export function prepararPrevia(e: Estado, linhas: LinhaImportada[], destinoPadrao: string): LinhaPrevia[] {
  return linhas.map((l, i) => {
    let destino = acharDestino(e, l.conta, l.valor);
    let contaDestinoId: string | undefined;
    // exportação do GL Finanças: "Origem → Destino" é transferência
    if (!destino && l.conta?.includes("→")) {
      const [o, d] = l.conta.split("→").map((s) => s.trim());
      const origem = acharDestino(e, o, 1);
      const dest = acharDestino(e, d, 1);
      if (origem && dest) {
        destino = origem;
        contaDestinoId = dest;
      }
    }
    if (!destino) {
      const cartaoPadrao = e.cartoes.some((c) => c.id === destinoPadrao);
      destino = cartaoPadrao && l.valor > 0 ? e.contas.find((c) => !c.arquivada)?.id ?? "" : destinoPadrao;
    }
    const duplicada = ehDuplicada(e, l);
    return {
      chave: `${i}-${l.data}-${l.valor}`,
      data: l.data,
      descricao: l.descricao,
      valor: l.valor,
      destino,
      contaDestinoId,
      categoriaId: contaDestinoId ? "" : sugerirCategoria(e, l),
      marcada: !duplicada,
      duplicada,
    };
  });
}

/** Linhas marcadas → transações (negativo = despesa, positivo = receita; cartão vira "cartao" com fatura). */
export function montarImportacao(e: Estado, linhas: LinhaPrevia[]): Transacao[] {
  const agora = new Date().toISOString();
  const res: Transacao[] = [];
  for (const l of linhas) {
    if (!l.marcada || !l.destino || !l.valor) continue;
    const base: Transacao = {
      id: novoId(),
      tipo: l.valor < 0 ? "despesa" : "receita",
      valor: Math.abs(l.valor),
      data: l.data,
      descricao: l.descricao,
      paga: true,
      tags: [],
      observacao: "",
      fixa: false,
      ignorar: false,
      favorita: false,
      anexos: [],
      criadaEm: agora,
    };
    const cartao = e.cartoes.find((c) => c.id === l.destino);
    if (l.contaDestinoId) {
      res.push({ ...base, tipo: "transferencia", contaId: l.destino, contaDestinoId: l.contaDestinoId });
    } else if (cartao) {
      if (l.valor > 0) continue; // estorno/crédito em cartão não é suportado como receita
      res.push({ ...base, tipo: "cartao", cartaoId: cartao.id, fatura: faturaDaCompra(cartao, l.data), categoriaId: l.categoriaId || undefined });
    } else {
      res.push({ ...base, contaId: l.destino, categoriaId: l.categoriaId || undefined });
    }
  }
  return res;
}

/** Validação mínima de um backup JSON antes de restaurar. */
export function validarBackup(x: unknown): x is Estado {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    o.versao === 1 &&
    ["contas", "cartoes", "categorias", "tags", "transacoes", "pagamentosFatura", "orcamentos", "objetivos"].every((k) => Array.isArray(o[k]))
  );
}

/** Vencimento da fatura (pra linha agrupada por cartão). */
export function vencimentoFatura(e: Estado, cartaoId: string, fatura: string): string {
  const c = e.cartoes.find((x) => x.id === cartaoId);
  return c ? datasFatura(c, fatura).vencimento : fatura + "-01";
}
