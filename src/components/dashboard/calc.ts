// Cálculos só do Dashboard e do Meu Desempenho (em cima de src/lib/calculos.ts).
import type { Estado, Transacao } from "@/lib/tipos";
import { dataDeExibicao, porCategoria, resumoMes, transacoesDoMes } from "@/lib/calculos";
import { diasNoMes, partes, somarMeses } from "@/lib/formato";

/** Despesas (conta + cartão) somadas por dia do mês: [{ dia: 1, valor }, …]. */
export function despesasPorDia(estado: Estado, mes: string) {
  const n = diasNoMes(mes);
  const dias = Array.from({ length: n }, (_, i) => ({ dia: i + 1, valor: 0 }));
  for (const t of transacoesDoMes(estado, mes)) {
    if (t.tipo !== "despesa" && t.tipo !== "cartao") continue;
    const d = dataDeExibicao(estado, t);
    if (d.slice(0, 7) !== mes) continue;
    dias[partes(d).dia - 1].valor += t.valor;
  }
  return dias;
}

/** Receitas e despesas ainda não efetivadas no mês, por data. */
export function pendentesDoMes(estado: Estado, mes: string): Transacao[] {
  return transacoesDoMes(estado, mes)
    .filter((t) => (t.tipo === "despesa" || t.tipo === "receita") && !t.paga)
    .sort((a, b) => a.data.localeCompare(b.data));
}

/** Favoritas mais recentes, sem repetir descrição. */
export function favoritas(estado: Estado, limite = 6): Transacao[] {
  const vistas = new Set<string>();
  const lista: Transacao[] = [];
  for (const t of [...estado.transacoes].filter((x) => x.favorita).sort((a, b) => b.data.localeCompare(a.data))) {
    const chave = t.descricao.trim().toLowerCase();
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    lista.push(t);
    if (lista.length >= limite) break;
  }
  return lista;
}

/** Copia uma transação como modelo pra um lançamento novo (sem id, data, parcela, fatura). */
export function modeloDe(t: Transacao): Partial<Transacao> {
  return {
    tipo: t.tipo,
    valor: t.valor,
    descricao: t.descricao,
    categoriaId: t.categoriaId,
    contaId: t.contaId,
    contaDestinoId: t.contaDestinoId,
    cartaoId: t.cartaoId,
    tags: [...t.tags],
    observacao: t.observacao,
    fixa: false,
    ignorar: false,
    favorita: true,
  };
}

/** Dias do mês que têm receita / despesa (pros pontinhos do calendário). */
export function movimentoPorDia(estado: Estado, mes: string) {
  const mapa = new Map<number, { receita: boolean; despesa: boolean }>();
  for (const t of transacoesDoMes(estado, mes)) {
    if (t.tipo === "transferencia") continue;
    const d = dataDeExibicao(estado, t);
    if (d.slice(0, 7) !== mes) continue;
    const dia = partes(d).dia;
    const atual = mapa.get(dia) ?? { receita: false, despesa: false };
    if (t.tipo === "receita") atual.receita = true;
    else atual.despesa = true;
    mapa.set(dia, atual);
  }
  return mapa;
}

// ---------- Meu Desempenho ----------

/** Variação percentual de `atual` sobre `anterior` (null se não dá pra comparar). */
export function variacao(atual: number, anterior: number): number | null {
  if (!anterior) return null;
  return ((atual - anterior) / Math.abs(anterior)) * 100;
}

/** Despesas fixas já efetivadas no mês (conta e cartão). */
export function fixasEfetuadas(estado: Estado, mes: string): number {
  return transacoesDoMes(estado, mes)
    .filter((t) => t.fixa && ((t.tipo === "despesa" && t.paga) || t.tipo === "cartao"))
    .reduce((s, t) => s + t.valor, 0);
}

/**
 * Média do % da receita gasto numa categoria nos últimos 12 meses (até `mes`),
 * contando só os meses em que houve gasto nela e houve receita.
 */
export function mediaCategoria(estado: Estado, mes: string, categoriaId: string): number | null {
  const pcts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const m = somarMeses(mes, -i);
    const gasto = porCategoria(estado, m, "despesa").find((c) => c.categoriaId === categoriaId)?.valor ?? 0;
    const { receitas } = resumoMes(estado, m);
    if (gasto > 0 && receitas > 0) pcts.push((gasto / receitas) * 100);
  }
  if (!pcts.length) return null;
  return pcts.reduce((s, p) => s + p, 0) / pcts.length;
}

const fmtPct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
/** 12.4 → "12%" */
export function pct(n: number): string {
  return fmtPct.format(Math.abs(n)) + "%";
}
