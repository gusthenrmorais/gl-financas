import { describe, expect, it } from "vitest";
import { contasDoDia, notificacaoContas, somarDias, textoLembreteContas } from "./lembretes";
import type { Estado, Transacao } from "./tipos";

const tx = (p: Partial<Transacao>): Transacao => ({ id: Math.random().toString(36), tipo: "despesa", valor: 1000, data: "2026-12-14", descricao: "Conta", contaId: "c", paga: false, tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", ...p });
const estado = (transacoes: Transacao[], pagamentosFatura: Estado["pagamentosFatura"] = []) =>
  ({ transacoes, pagamentosFatura, cartoes: [{ id: "k", nome: "Cartão", bandeira: "mastercard", limite: 0, contaPagamentoId: "c", diaFechamento: 1, diaVencimento: 11, cor: "", arquivado: false }], contas: [], categorias: [] }) as unknown as Estado;

describe("lembretes de contas", () => {
  it("pega só despesa não paga do dia, maior primeiro, com o código do boleto", () => {
    const e = estado([
      tx({ descricao: "Plano de saúde", valor: 20000, observacao: "Código: 34191.79001 01043.510047 91020.150008 1 12340000020000" }),
      tx({ descricao: "Internet", valor: 10000 }),
      tx({ descricao: "Paga", paga: true }),
      tx({ descricao: "Ignorada", ignorar: true }),
      tx({ descricao: "Outro dia", data: "2026-12-15" }),
      tx({ descricao: "Reserva", tipo: "transferencia", valor: 500 }),
      tx({ descricao: "Salário", tipo: "receita" }),
    ]);
    const c = contasDoDia(e, "2026-12-14");
    expect(c.map((x) => x.nome)).toEqual(["Plano de saúde", "Internet", "Reserva"]);
    expect(c[0].codigo).toBe("34191790010104351004791020150008112340000020000");
  });
  it("lembra a fatura do cartão no vencimento, só o que falta pagar", () => {
    const compra = tx({ tipo: "cartao", cartaoId: "k", fatura: "2027-01", valor: 50000, paga: true, data: "2026-12-05" });
    expect(contasDoDia(estado([compra]), "2027-01-11")).toEqual([{ cartaoId: "k", nome: "Fatura do Cartão", valor: 50000 }]);
    expect(contasDoDia(estado([compra], [{ id: "p", cartaoId: "k", fatura: "2027-01", contaId: "c", valor: 20000, data: "2027-01-02" }]), "2027-01-11")[0].valor).toBe(30000);
    expect(contasDoDia(estado([compra], [{ id: "p", cartaoId: "k", fatura: "2027-01", contaId: "c", valor: 50000, data: "2027-01-02" }]), "2027-01-11")).toEqual([]);
  });
  it("monta o texto da véspera e do dia; sem conta, não manda nada", () => {
    expect(textoLembreteContas("vespera", "2026-12-14", [])).toBeNull();
    const t = textoLembreteContas("vespera", "2026-12-14", [{ nome: "Plano de saúde", valor: 20000 }, { nome: "Internet", valor: 10000 }])!;
    expect(t).toContain("*Amanhã vence* (segunda, 14/12)");
    expect(t).toContain("Total: *R$ 300,00*");
    expect(textoLembreteContas("dia", "2026-12-14", [{ nome: "Plano de saúde", valor: 20000 }])).toContain("*Vence hoje*");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("notificação curta com link pra lista do dia", () => {
    expect(notificacaoContas("vespera", "2026-12-14", [])).toBeNull();
    const n = notificacaoContas("vespera", "2026-12-14", [1, 2, 3, 4].map((i) => ({ nome: `Conta ${i}, dez`, valor: 1000 })))!;
    expect(n).toEqual({ titulo: "Tem contas a vencer amanhã", corpo: "4 contas, R$ 40,00: Conta 1, Conta 2, Conta 3 e mais 1. Toque para ver a lista.", url: "/vencimentos?dia=2026-12-14" });
    expect(notificacaoContas("dia", "2026-12-14", [{ nome: "Plano de saúde", valor: 100 }])!.titulo).toBe("Tem conta vencendo hoje");
  });
});
