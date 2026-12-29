import { describe, expect, it } from "vitest";
import { datasFatura, faturaDaCompra, resumoMes, saldoConta, statusFatura, limiteUsado } from "./calculos";
import { estadoInicial } from "./inicial";
import { gerarLancamentos } from "./lancamentos";
import type { Cartao, Estado, Transacao } from "./tipos";

const cartao: Cartao = {
  id: "c1", nome: "Cartão", bandeira: "mastercard", limite: 2000000, contaPagamentoId: "conta-carteira",
  diaFechamento: 30, diaVencimento: 11, cor: "#00796B", arquivado: false,
};

function tx(p: Partial<Transacao>): Transacao {
  return {
    id: Math.random().toString(), tipo: "despesa", valor: 1000, data: "2026-12-04", descricao: "x", paga: false,
    tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", ...p,
  };
}

describe("fatura", () => {
  it("compra antes do fechamento cai na fatura do vencimento seguinte (visto: fecha 30/11, vence 11/12)", () => {
    expect(faturaDaCompra(cartao, "2026-11-11")).toBe("2026-12");
    expect(datasFatura(cartao, "2026-12")).toEqual({ fechamento: "2026-11-30", vencimento: "2026-12-11" });
  });
  it("compra no dia do fechamento ou depois vai pra próxima", () => {
    expect(faturaDaCompra(cartao, "2026-11-30")).toBe("2027-01");
    expect(faturaDaCompra(cartao, "2026-12-01")).toBe("2027-01");
  });
  it("vencimento depois do fechamento no mesmo mês", () => {
    const c = { diaFechamento: 3, diaVencimento: 10 };
    expect(faturaDaCompra(c, "2026-12-02")).toBe("2026-12");
    expect(faturaDaCompra(c, "2026-12-05")).toBe("2027-01");
  });
  it("fechamento 31 em mês de 30 dias usa o último dia", () => {
    expect(datasFatura({ diaFechamento: 31, diaVencimento: 8 }, "2026-12").fechamento).toBe("2026-11-30");
  });
});

describe("saldos e resumo", () => {
  const e: Estado = estadoInicial();
  e.cartoes = [cartao];
  e.transacoes = [
    tx({ tipo: "receita", valor: 1000000, data: "2026-12-05", contaId: "conta-carteira", paga: false }),
    tx({ tipo: "despesa", valor: 13900, data: "2026-12-04", contaId: "conta-carteira", paga: false }),
    tx({ tipo: "despesa", valor: 5000, data: "2026-12-01", contaId: "conta-carteira", paga: true }),
    tx({ tipo: "cartao", valor: 44700, data: "2026-11-11", cartaoId: "c1", fatura: "2026-12", paga: true }),
  ];
  it("saldo atual só conta efetivadas", () => {
    expect(saldoConta(e, "conta-carteira", "2026-12-03", false)).toBe(-5000);
  });
  it("saldo previsto conta pendentes e fatura no vencimento", () => {
    expect(saldoConta(e, "conta-carteira", "2026-12-10", true)).toBe(1000000 - 13900 - 5000);
    expect(saldoConta(e, "conta-carteira", "2026-12-31", true)).toBe(1000000 - 13900 - 5000 - 44700);
  });
  it("despesas do mês incluem a fatura do mês", () => {
    const r = resumoMes(e, "2026-12");
    expect(r.despesas).toBe(13900 + 5000 + 44700);
    expect(r.cartao).toBe(44700);
    expect(r.receitas).toBe(1000000);
  });
  it("status da fatura e pagamento", () => {
    expect(statusFatura(e, cartao, "2026-12", "2026-12-03")).toBe("fechada");
    const e2 = { ...e, pagamentosFatura: [{ id: "p", cartaoId: "c1", fatura: "2026-12", contaId: "conta-carteira", valor: 44700, data: "2026-12-11" }] };
    expect(statusFatura(e2, cartao, "2026-12", "2026-12-12")).toBe("paga");
    expect(limiteUsado(e2, "c1")).toBe(0);
    expect(saldoConta(e2, "conta-carteira", "2026-12-31", true)).toBe(1000000 - 13900 - 5000 - 44700);
  });
});

describe("lançamentos", () => {
  it("parcelado divide o total, uma parcela por fatura", () => {
    const ts = gerarLancamentos(
      { tipo: "cartao", valor: 1000, data: "2026-11-11", descricao: "Tinta", cartaoId: "c1", paga: true, tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [] },
      { parcelas: 3, cartao },
    );
    expect(ts.map((t) => t.valor)).toEqual([334, 333, 333]);
    expect(ts.map((t) => t.fatura)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(ts.map((t) => `${t.parcela}/${t.totalParcelas}`)).toEqual(["1/3", "2/3", "3/3"]);
  });
  it("repetir mensal mantém o dia e só a primeira fica paga", () => {
    const ts = gerarLancamentos(
      { tipo: "despesa", valor: 500, data: "2026-01-31", descricao: "x", contaId: "a", paga: true, tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [] },
      { repetir: { vezes: 3, periodo: "mensal" } },
    );
    expect(ts.map((t) => t.data)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(ts.map((t) => t.paga)).toEqual([true, false, false]);
  });
});
