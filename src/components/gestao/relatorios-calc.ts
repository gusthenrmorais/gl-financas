// Cálculos só dos Relatórios (em cima de src/lib/calculos.ts).
import type { Estado } from "@/lib/tipos";
import { dataDeExibicao, porCategoria, porConta, resumoMes, saldoConta, transacoesDoMes } from "@/lib/calculos";
import { diaDaSemana, diasNoMes, hoje, mesAtual, montarData, partes, ultimoDiaDoMes } from "@/lib/formato";

export interface FiltroRelatorio {
  contas: string[]; // contas e cartões
  categorias: string[];
}

/** Estado só com as transações que passam no filtro (subcategoria passa se a pai estiver marcada). */
export function aplicarFiltro(estado: Estado, f: FiltroRelatorio): Estado {
  if (!f.contas.length && !f.categorias.length) return estado;
  const contas = new Set(f.contas);
  const cats = new Set(f.categorias);
  const transacoes = estado.transacoes.filter((t) => {
    if (contas.size) {
      const ids = [t.contaId, t.contaDestinoId, t.cartaoId].filter(Boolean) as string[];
      if (!ids.some((id) => contas.has(id))) return false;
    }
    if (cats.size) {
      if (!t.categoriaId) return false;
      const pai = estado.categorias.find((c) => c.id === t.categoriaId)?.paiId;
      if (!cats.has(t.categoriaId) && !(pai && cats.has(pai))) return false;
    }
    return true;
  });
  return { ...estado, transacoes };
}

export interface Fatia {
  id: string;
  nome: string;
  cor: string;
  icone: string;
  valor: number;
}

export type TipoPizza = "despCat" | "despConta" | "recCat" | "recConta" | "saldos";

export function fatias(estado: Estado, mes: string, tipo: TipoPizza, filtroContas: string[]): Fatia[] {
  if (tipo === "despCat" || tipo === "recCat") {
    return porCategoria(estado, mes, tipo === "despCat" ? "despesa" : "receita").map((c) => ({
      id: c.categoriaId, nome: c.nome, cor: c.cor, icone: c.icone, valor: c.valor,
    }));
  }
  if (tipo === "despConta" || tipo === "recConta") {
    return porConta(estado, mes, tipo === "despConta" ? "despesa" : "receita").map((c) => ({
      id: c.id, nome: c.nome, cor: c.cor, icone: estado.cartoes.some((x) => x.id === c.id) ? "cartao" : "banco", valor: c.valor,
    }));
  }
  // Saldos por conta: no mês atual, saldo de hoje; no passado, fim do mês; no futuro, previsto.
  const atual = mesAtual();
  const ate = mes === atual ? hoje() : ultimoDiaDoMes(mes);
  return estado.contas
    .filter((c) => !c.arquivada && (!filtroContas.length || filtroContas.includes(c.id)))
    .map((c) => ({ id: c.id, nome: c.nome, cor: c.cor, icone: "banco", valor: saldoConta(estado, c.id, ate, mes > atual) }))
    .sort((a, b) => b.valor - a.valor);
}

const ehDespesa = (tipo: string) => tipo === "despesa" || tipo === "cartao";

/** Despesas por dia do mês (compra no cartão conta no dia do vencimento da fatura). */
export function despesasDoMesPorDia(estado: Estado, mes: string) {
  const dias = Array.from({ length: diasNoMes(mes) }, (_, i) => ({ dia: i + 1, valor: 0 }));
  for (const t of transacoesDoMes(estado, mes)) {
    if (!ehDespesa(t.tipo)) continue;
    const d = dataDeExibicao(estado, t);
    if (d.slice(0, 7) !== mes) continue;
    dias[partes(d).dia - 1].valor += t.valor;
  }
  return dias;
}

/** Semanas do mês (01–07, 08–14, 15–21, 22–28, 29–fim). */
export function despesasDoMesPorSemana(estado: Estado, mes: string) {
  const dias = despesasDoMesPorDia(estado, mes);
  const semanas: { inicio: number; fim: number; valor: number }[] = [];
  for (let i = 0; i < dias.length; i += 7) {
    const bloco = dias.slice(i, i + 7);
    semanas.push({ inicio: bloco[0].dia, fim: bloco[bloco.length - 1].dia, valor: bloco.reduce((s, d) => s + d.valor, 0) });
  }
  return semanas;
}

/** Os 12 meses do ano de `ano`. */
export function mesesDoAno(ano: number): string[] {
  return Array.from({ length: 12 }, (_, i) => montarData(ano, i + 1, 1).slice(0, 7));
}

export function despesasPorAno(estado: Estado, ano: number) {
  return mesesDoAno(ano).map((m) => ({ mes: m, valor: resumoMes(estado, m).despesas }));
}

/** Receita, despesa e saldo acumulado mês a mês no ano. */
export function fluxoDeCaixaAnual(estado: Estado, ano: number) {
  let acumulado = 0;
  return mesesDoAno(ano).map((m) => {
    const r = resumoMes(estado, m);
    acumulado += r.balanco;
    return { mes: m, receitas: r.receitas, despesas: r.despesas, balanco: r.balanco, acumulado };
  });
}

/** Total e média de despesa por dia da semana no mês (dom..sáb). */
export function despesasPorDiaDaSemana(estado: Estado, mes: string) {
  const lista = Array.from({ length: 7 }, (_, i) => ({ dia: i, total: 0, ocorrencias: 0, media: 0 }));
  const dias = despesasDoMesPorDia(estado, mes);
  for (const d of dias) {
    const w = diaDaSemana(`${mes}-${String(d.dia).padStart(2, "0")}`);
    lista[w].total += d.valor;
    lista[w].ocorrencias += 1;
  }
  lista.forEach((l) => (l.media = l.ocorrencias ? Math.round(l.total / l.ocorrencias) : 0));
  return lista;
}

/** Primeiro mês do semestre que contém `mes` (jan ou jul). */
export function inicioSemestre(mes: string): string {
  const { ano, mes: m } = partes(mes + "-01");
  return montarData(ano, m <= 6 ? 1 : 7, 1).slice(0, 7);
}
