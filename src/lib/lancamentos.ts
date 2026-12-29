// Gera os lançamentos de um formulário: único, repetido, parcelado (cartão) ou fixo.
import type { Cartao, Transacao } from "./tipos";
import { novoId, somarDias, somarMesesData } from "./formato";
import { faturaDaCompra } from "./calculos";
import type { Periodo } from "./inicial";

export function avancar(data: string, periodo: Periodo, n: number): string {
  switch (periodo) {
    case "diario": return somarDias(data, n);
    case "semanal": return somarDias(data, 7 * n);
    case "quinzenal": return somarDias(data, 15 * n);
    case "mensal": return somarMesesData(data, n);
    case "bimestral": return somarMesesData(data, 2 * n);
    case "trimestral": return somarMesesData(data, 3 * n);
    case "semestral": return somarMesesData(data, 6 * n);
    case "anual": return somarMesesData(data, 12 * n);
  }
}

/** Quantas ocorrências gerar pra uma transação fixa (vai sendo estendida ao abrir o app). */
export const MESES_FIXA = 24;

export type Rascunho = Omit<Transacao, "id" | "criadaEm" | "grupoId" | "parcela" | "totalParcelas">;

export interface OpcoesGeracao {
  repetir?: { vezes: number; periodo: Periodo }; // despesa/receita
  parcelas?: number; // cartão: divide o total
  cartao?: Cartao; // pra calcular fatura das parcelas
}

export function gerarLancamentos(r: Rascunho, op: OpcoesGeracao = {}): Transacao[] {
  const agora = new Date().toISOString();
  const base = (extra: Partial<Transacao>): Transacao => ({ ...r, id: novoId(), criadaEm: agora, ...extra });

  // Cartão parcelado: divide o valor, uma parcela por fatura
  if (r.tipo === "cartao" && op.parcelas && op.parcelas > 1 && !r.fixa) {
    const n = op.parcelas;
    const grupoId = novoId();
    const parcela = Math.floor(r.valor / n);
    const resto = r.valor - parcela * n;
    const primeiraFatura = r.fatura ?? (op.cartao ? faturaDaCompra(op.cartao, r.data) : r.data.slice(0, 7));
    return Array.from({ length: n }, (_, i) =>
      base({
        valor: parcela + (i === 0 ? resto : 0),
        fatura: somarMesesData(primeiraFatura + "-01", i).slice(0, 7),
        grupoId,
        parcela: i + 1,
        totalParcelas: n,
        descricao: r.descricao,
      }),
    );
  }

  // Fixa: uma por mês, MESES_FIXA à frente
  if (r.fixa) {
    const grupoId = novoId();
    return Array.from({ length: MESES_FIXA }, (_, i) => {
      const data = somarMesesData(r.data, i);
      const fatura =
        r.tipo === "cartao"
          ? r.fatura && i === 0
            ? r.fatura
            : op.cartao
              ? faturaDaCompra(op.cartao, data)
              : undefined
          : undefined;
      return base({ data, fatura, grupoId, paga: i === 0 ? r.paga : r.tipo === "cartao" });
    });
  }

  // Repetida N vezes
  if (op.repetir && op.repetir.vezes > 1) {
    const { vezes, periodo } = op.repetir;
    const grupoId = novoId();
    return Array.from({ length: vezes }, (_, i) => {
      const data = avancar(r.data, periodo, i);
      return base({
        data,
        grupoId,
        parcela: i + 1,
        totalParcelas: vezes,
        paga: i === 0 ? r.paga : false,
        fatura: r.tipo === "cartao" && op.cartao ? faturaDaCompra(op.cartao, data) : r.fatura,
      });
    });
  }

  return [base({})];
}

/** Descrição com "(2/10)" quando é parcela/repetição. */
export function descricaoCompleta(t: Pick<Transacao, "descricao" | "parcela" | "totalParcelas">): string {
  const d = t.descricao || "Sem descrição";
  return t.parcela && t.totalParcelas ? `${d} (${t.parcela}/${t.totalParcelas})` : d;
}
