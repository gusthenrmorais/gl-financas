import { describe, expect, it } from "vitest";
import { conhecidos, despesasNovas, notificacaoLancamento } from "./avisoLancamento";
import type { Estado, Transacao } from "./tipos";

const tx = (id: string, extra: Partial<Transacao> = {}): Transacao => ({
  id, tipo: "despesa", valor: 10000, data: "2026-12-13", descricao: "Restaurante Exemplo", categoriaId: "cat", paga: true, tags: [],
  observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", ...extra,
});
const estado = { categorias: [{ id: "cat", nome: "Comer fora" }], cartoes: [{ id: "k", nome: "Nubank" }] } as unknown as Estado;

describe("aviso de despesa lançada", () => {
  it("pega só despesa nova à mão, uma por parcelamento", () => {
    const antes = conhecidos([tx("a"), tx("f1", { grupoId: "fixa" })]);
    const agora = [tx("a"), tx("f1", { grupoId: "fixa" }), tx("f2", { grupoId: "fixa" }), tx("b"), tx("r", { tipo: "receita" }),
      tx("banco", { bancoId: "x" }), tx("ajuste", { ignorar: true }), tx("p1", { grupoId: "parc", tipo: "cartao" }), tx("p2", { grupoId: "parc", tipo: "cartao" })];
    expect(despesasNovas(antes, agora)).toEqual(["b", "p1"]);
  });
  it("monta o texto", () => {
    expect(notificacaoLancamento("Ana", [tx("a")], estado)).toEqual({
      titulo: "💸 Ana lançou uma despesa", corpo: "R$ 100,00 · Restaurante Exemplo · Comer fora", url: "/transacoes?tipo=despesa" });
    expect(notificacaoLancamento("Bruno", [tx("p", { tipo: "cartao", cartaoId: "k", totalParcelas: 3, valor: 5000, descricao: "Tênis" })], estado)?.corpo)
      .toBe("3x de R$ 50,00 · Tênis · cartão Nubank");
    expect(notificacaoLancamento("Ana", [tx("a"), tx("b", { descricao: "Uber", valor: 2000 })], estado)?.corpo).toBe("R$ 120,00: Restaurante Exemplo e Uber.");
  });
});
