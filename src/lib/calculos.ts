// Regras de saldo, fatura e resumos. Funções puras sobre o Estado (testadas em calculos.test.ts).
import type { Cartao, Estado, Transacao, TipoCategoria } from "./tipos";
import { hoje, montarData, partes, somarDias, somarMeses, ultimoDiaDoMes } from "./formato";

// ---------- Cartão / fatura ----------

/** Fatura (AAAA-MM do vencimento) em que cai uma compra feita em `data`. */
export function faturaDaCompra(cartao: Pick<Cartao, "diaFechamento" | "diaVencimento">, data: string): string {
  const { ano, mes, dia } = partes(data);
  let fechamento = montarData(ano, mes, cartao.diaFechamento);
  if (dia >= partes(fechamento).dia) fechamento = montarData(ano, mes + 1, cartao.diaFechamento);
  const f = partes(fechamento);
  const vencimento =
    cartao.diaVencimento > cartao.diaFechamento
      ? montarData(f.ano, f.mes, cartao.diaVencimento)
      : montarData(f.ano, f.mes + 1, cartao.diaVencimento);
  return vencimento.slice(0, 7);
}

/** Datas de fechamento e vencimento de uma fatura. */
export function datasFatura(cartao: Pick<Cartao, "diaFechamento" | "diaVencimento">, fatura: string) {
  const { ano, mes } = partes(fatura + "-01");
  const vencimento = montarData(ano, mes, cartao.diaVencimento);
  const fechamento =
    cartao.diaVencimento > cartao.diaFechamento
      ? montarData(ano, mes, cartao.diaFechamento)
      : montarData(ano, mes - 1, cartao.diaFechamento);
  return { fechamento, vencimento };
}

export function transacoesDaFatura(estado: Estado, cartaoId: string, fatura: string): Transacao[] {
  return estado.transacoes
    .filter((t) => t.tipo === "cartao" && t.cartaoId === cartaoId && t.fatura === fatura)
    .sort((a, b) => a.data.localeCompare(b.data));
}

export function totalFatura(estado: Estado, cartaoId: string, fatura: string): number {
  return transacoesDaFatura(estado, cartaoId, fatura).reduce((s, t) => s + (t.ignorar ? 0 : t.valor), 0);
}

export function pagoFatura(estado: Estado, cartaoId: string, fatura: string, ate = "9999-12-31"): number {
  return estado.pagamentosFatura
    .filter((p) => p.cartaoId === cartaoId && p.fatura === fatura && p.data <= ate)
    .reduce((s, p) => s + p.valor, 0);
}

export type StatusFatura = "aberta" | "fechada" | "paga" | "vazia";

export function statusFatura(estado: Estado, cartao: Cartao, fatura: string, dia = hoje()): StatusFatura {
  const total = totalFatura(estado, cartao.id, fatura);
  if (total <= 0) return "vazia";
  if (pagoFatura(estado, cartao.id, fatura) >= total) return "paga";
  return dia >= datasFatura(cartao, fatura).fechamento ? "fechada" : "aberta";
}

/** Limite usado = tudo que foi comprado e ainda não foi pago (inclui parcelas futuras). */
export function limiteUsado(estado: Estado, cartaoId: string): number {
  const compras = estado.transacoes
    .filter((t) => t.tipo === "cartao" && t.cartaoId === cartaoId && !t.ignorar)
    .reduce((s, t) => s + t.valor, 0);
  const pagos = estado.pagamentosFatura.filter((p) => p.cartaoId === cartaoId).reduce((s, p) => s + p.valor, 0);
  return Math.max(0, compras - pagos);
}

export function limiteDisponivel(estado: Estado, cartao: Cartao): number {
  return Math.max(0, cartao.limite - limiteUsado(estado, cartao.id));
}

/** Faturas (AAAA-MM) que têm compras, em ordem. */
export function faturasDoCartao(estado: Estado, cartaoId: string): string[] {
  const s = new Set<string>();
  estado.transacoes.forEach((t) => t.tipo === "cartao" && t.cartaoId === cartaoId && t.fatura && s.add(t.fatura));
  return [...s].sort();
}

/** Próxima fatura ainda não paga (a mais antiga com saldo devedor), ou a fatura da data de hoje. */
export function faturaAtual(estado: Estado, cartao: Cartao, dia = hoje()): string {
  const devendo = faturasDoCartao(estado, cartao.id).find(
    (f) => totalFatura(estado, cartao.id, f) - pagoFatura(estado, cartao.id, f) > 0,
  );
  const daData = faturaDaCompra(cartao, dia);
  if (devendo && devendo <= daData) return devendo;
  return daData;
}

// ---------- Competência / datas de exibição ----------

/** Mês em que a transação conta nos resumos (compra no cartão conta no mês da fatura). */
export function mesDaTransacao(t: Transacao): string {
  return t.tipo === "cartao" && t.fatura ? t.fatura : t.data.slice(0, 7);
}

/** Data em que a transação aparece na lista de Transações (compra no cartão aparece no vencimento). */
export function dataDeExibicao(estado: Estado, t: Transacao): string {
  if (t.tipo === "cartao" && t.fatura && t.cartaoId) {
    const c = estado.cartoes.find((x) => x.id === t.cartaoId);
    if (c) return datasFatura(c, t.fatura).vencimento;
  }
  return t.data;
}

// ---------- Saldos ----------

/** Efeito da transação na conta (centavos com sinal). Compras no cartão não mexem em conta. */
export function efeitoNaConta(t: Transacao, contaId: string): number {
  if (t.tipo === "receita" && t.contaId === contaId) return t.valor;
  if (t.tipo === "despesa" && t.contaId === contaId) return -t.valor;
  if (t.tipo === "transferencia") {
    let e = 0;
    if (t.contaId === contaId) e -= t.valor;
    if (t.contaDestinoId === contaId) e += t.valor;
    return e;
  }
  return 0;
}

/**
 * Saldo da conta no fim do dia `ate`.
 * `previsto` = soma também o que está pendente e as faturas em aberto que vencem até `ate`.
 */
export function saldoConta(estado: Estado, contaId: string, ate: string, previsto: boolean): number {
  const conta = estado.contas.find((c) => c.id === contaId);
  if (!conta) return 0;
  let saldo = conta.saldoInicial;
  for (const t of estado.transacoes) {
    if (t.data > ate) continue;
    if (!t.paga && !previsto) continue;
    saldo += efeitoNaConta(t, contaId);
  }
  for (const p of estado.pagamentosFatura) if (p.contaId === contaId && p.data <= ate) saldo -= p.valor;
  if (previsto) {
    for (const c of estado.cartoes.filter((x) => x.contaPagamentoId === contaId)) {
      for (const f of faturasDoCartao(estado, c.id)) {
        const { vencimento } = datasFatura(c, f);
        if (vencimento > ate) continue;
        const resta = totalFatura(estado, c.id, f) - pagoFatura(estado, c.id, f);
        if (resta > 0) saldo -= resta;
      }
    }
  }
  return saldo;
}

export function contasNaSoma(estado: Estado) {
  return estado.contas.filter((c) => !c.arquivada && c.incluirNaSoma);
}

/** Saldo atual (só efetivadas até hoje) somando as contas marcadas pra tela inicial. */
export function saldoAtual(estado: Estado, dia = hoje()): number {
  return contasNaSoma(estado).reduce((s, c) => s + saldoConta(estado, c.id, dia, false), 0);
}

/** Saldo previsto no fim do mês (ou do dia dado). */
export function saldoPrevisto(estado: Estado, ate: string): number {
  return contasNaSoma(estado).reduce((s, c) => s + saldoConta(estado, c.id, ate, true), 0);
}

export function saldoPrevistoMes(estado: Estado, mes: string): number {
  return saldoPrevisto(estado, ultimoDiaDoMes(mes));
}

// ---------- Resumos do mês ----------

export function transacoesDoMes(estado: Estado, mes: string, incluirIgnoradas = false): Transacao[] {
  return estado.transacoes.filter((t) => mesDaTransacao(t) === mes && (incluirIgnoradas || !t.ignorar));
}

export function resumoMes(estado: Estado, mes: string) {
  let receitas = 0;
  let despesas = 0;
  let cartao = 0;
  let receitasPagas = 0;
  let despesasPagas = 0;
  for (const t of transacoesDoMes(estado, mes)) {
    if (t.tipo === "receita") {
      receitas += t.valor;
      if (t.paga) receitasPagas += t.valor;
    } else if (t.tipo === "despesa") {
      despesas += t.valor;
      if (t.paga) despesasPagas += t.valor;
    } else if (t.tipo === "cartao") {
      despesas += t.valor;
      cartao += t.valor;
    }
  }
  return { receitas, despesas, cartao, balanco: receitas - despesas, receitasPagas, despesasPagas };
}

export interface FatiaCategoria {
  categoriaId: string;
  nome: string;
  cor: string;
  icone: string;
  valor: number;
}

/** Soma por categoria do tipo pedido no mês (subcategoria soma na categoria-pai). */
export function porCategoria(estado: Estado, mes: string, tipo: TipoCategoria): FatiaCategoria[] {
  const mapa = new Map<string, number>();
  for (const t of transacoesDoMes(estado, mes)) {
    const ehDoTipo = tipo === "receita" ? t.tipo === "receita" : t.tipo === "despesa" || t.tipo === "cartao";
    if (!ehDoTipo || !t.categoriaId) continue;
    const cat = estado.categorias.find((c) => c.id === t.categoriaId);
    const chave = cat?.paiId ?? t.categoriaId;
    mapa.set(chave, (mapa.get(chave) ?? 0) + t.valor);
  }
  return [...mapa.entries()]
    .map(([id, valor]) => {
      const c = estado.categorias.find((x) => x.id === id);
      return { categoriaId: id, nome: c?.nome ?? "Sem categoria", cor: c?.cor ?? "#9E9E9E", icone: c?.icone ?? "outros", valor };
    })
    .sort((a, b) => b.valor - a.valor);
}

export interface FatiaConta {
  id: string;
  nome: string;
  cor: string;
  valor: number;
}

/** Soma por conta (cartão entra como uma "conta" própria nas despesas). */
export function porConta(estado: Estado, mes: string, tipo: TipoCategoria): FatiaConta[] {
  const mapa = new Map<string, number>();
  for (const t of transacoesDoMes(estado, mes)) {
    if (tipo === "receita" && t.tipo === "receita" && t.contaId) mapa.set(t.contaId, (mapa.get(t.contaId) ?? 0) + t.valor);
    if (tipo === "despesa") {
      if (t.tipo === "despesa" && t.contaId) mapa.set(t.contaId, (mapa.get(t.contaId) ?? 0) + t.valor);
      if (t.tipo === "cartao" && t.cartaoId) mapa.set(t.cartaoId, (mapa.get(t.cartaoId) ?? 0) + t.valor);
    }
  }
  return [...mapa.entries()]
    .map(([id, valor]) => {
      const conta = estado.contas.find((c) => c.id === id);
      const cartao = estado.cartoes.find((c) => c.id === id);
      return { id, nome: conta?.nome ?? cartao?.nome ?? "—", cor: conta?.cor ?? cartao?.cor ?? "#9E9E9E", valor };
    })
    .sort((a, b) => b.valor - a.valor);
}

/** Receita × despesa dos `n` meses que terminam em `mes`. */
export function balancoMeses(estado: Estado, mes: string, n: number) {
  const lista = [];
  for (let i = n - 1; i >= 0; i--) {
    const m = somarMeses(mes, -i);
    const r = resumoMes(estado, m);
    lista.push({ mes: m, receitas: r.receitas, despesas: r.despesas, balanco: r.balanco });
  }
  return lista;
}

export function valorObjetivo(movimentos: { valor: number }[]): number {
  return movimentos.reduce((s, m) => s + m.valor, 0);
}

/** Lista do dia a dia com o saldo previsto no fim de cada dia (pra faixa "Saldo Previsto Final do Dia"). */
export function saldoFimDoDia(estado: Estado, dia: string): number {
  return saldoPrevisto(estado, dia);
}

export { somarDias };
