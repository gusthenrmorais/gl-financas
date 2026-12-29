import { describe, expect, it } from "vitest";
import { estadoInicial } from "./inicial";
import { IMPREVISTOS, avaliar, lerValor, mesDoGasto, orcamentoDoMes, responder, totalGasto } from "./limites";
import type { Categoria, Estado, Transacao } from "./tipos";

const cat = (id: string, nome: string, paiId?: string): Categoria => ({ id, nome, tipo: "despesa", cor: "#000", icone: "outros", arquivada: false, ...(paiId ? { paiId } : {}) });
const tx = (p: Partial<Transacao>): Transacao => ({
  id: Math.random().toString(), tipo: "despesa", valor: 1000, data: "2026-12-04", descricao: "x", paga: false, contaId: "conta",
  tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", ...p,
});
const HOJE = "2026-12-12";
function casa(transacoes: Transacao[]): Estado {
  const lim = (categoriaId: string, valor: number, junto?: string[], nome?: string) => ({ id: categoriaId, mes: "2026-12", categoriaId, valor, junto, nome });
  return {
    ...estadoInicial(),
    categorias: [cat("super", "Supermercado"), cat("fora", "Alimentação"), cat("pizza", "Lanche, pizza e doce", "fora"), cat("lazer", "Lazer"), cat("pres", "Presentes"), cat("filhos", "Filhos"), cat("pessoal", "Pessoal"), cat("div", "Dívidas")],
    tags: [{ id: "g", nome: "Reembolso" }],
    cartoes: [{ id: "c1", nome: "Cartão", bandeira: "mastercard", limite: 1, contaPagamentoId: "conta", diaFechamento: 1, diaVencimento: 11, cor: "", arquivado: false }],
    transacoes,
    orcamentos: [lim("super", 160000), lim("fora", 70000), lim("lazer", 50000, ["pres"], "Lazer e presentes"), lim("filhos", 100000), lim("pessoal", 100000), lim(IMPREVISTOS, 100000)],
  };
}
const caixa = (e: Estado, id: string) => orcamentoDoMes(e, "2026-12").find((c) => c.categoriaId === id)!;

describe("limites do mês", () => {
  it("compra no cartão usa o limite do mês em que a fatura esteve aberta", () => {
    expect(mesDoGasto(casa([]), tx({ tipo: "cartao", cartaoId: "c1", fatura: "2027-01", data: "2026-12-04" }))).toBe("2026-12");
    expect(mesDoGasto(casa([]), tx({ tipo: "cartao", cartaoId: "c1", fatura: "2027-01", data: "2026-08-04", parcela: 5 }))).toBe("2026-12");
  });
  it("subcategoria e categorias juntas somam; o que vai ser reembolsado fica fora", () => {
    const e = casa([tx({ categoriaId: "pizza", valor: 5000 }), tx({ categoriaId: "lazer", valor: 1000 }), tx({ categoriaId: "pres", valor: 2000 }), tx({ categoriaId: "div", valor: 90000, tags: ["g"] })]);
    expect(caixa(e, "fora").gasto).toBe(5000);
    expect(caixa(e, "lazer").gasto).toBe(3000);
    expect(totalGasto(e, "2026-12")).toBe(8000);
  });
  it("imprevistos recebe o que passou e as categorias sem limite", () => {
    const e = casa([tx({ categoriaId: "fora", valor: 80000 }), tx({ categoriaId: "div", valor: 7000 })]);
    expect(caixa(e, IMPREVISTOS).gasto).toBe(17000);
  });
});

describe("ler o valor", () => {
  it.each([
    ["posso comprar um tênis de 300 reais?", 30000, 1], ["pizza R$ 89,90", 8990, 1], ["sofá de 1.500,50", 150050, 1], ["tv de 2 mil em 10x", 200000, 10],
    ["tv 10x de 120", 120000, 10], ["2 pizzas de 45", 4500, 1], ["1,5 mil numa viagem", 150000, 1], ["em 3 vezes de R$ 50,00", 15000, 3], ["jantar dia 20 por 150", 15000, 1],
    ["tênis 42 por 280 em 2x", 28000, 2], ["posso gastar 100 de gasolina", 10000, 1],
  ])("%s", (t, valor, parcelas) => expect(lerValor(t)).toEqual({ valor, parcelas }));
  it("sem valor", () => expect(lerValor("quanto sobra no mercado?").valor).toBeUndefined());
});

describe("consultor", () => {
  it("cabe / aperta / imprevistos cobrem / não cabe", () => {
    const e = casa([tx({ categoriaId: "fora", valor: 30000 })]);
    expect(responder(e, "posso comprar uma pizza de 80?", HOJE).tom).toBe("sim");
    expect(responder(e, "jantar de 350", HOJE).tom).toBe("cuidado");
    const cobre = responder(e, "jantar de 500", HOJE);
    expect(cobre.titulo).toContain("imprevistos cobrem");
    expect(cobre.linhas.join()).toContain("900,00");
    expect(responder(e, "jantar de 2 mil", HOJE).tom).toBe("nao");
  });
  it("parcelado usa só a parcela no mês e avisa até quando vai", () => {
    const r = responder(casa([]), "presente de 600 em 3x", HOJE);
    expect(r.caixas[0].gasto).toBe(20000);
    expect(r.linhas.join()).toContain("fevereiro");
  });
  it("palavra de Filhos ganha da roupa", () => expect(responder(casa([]), "roupa pro filho de 80", HOJE).caixas[0].categoriaId).toBe("filhos"));
  it("não sabe a caixinha: pergunta e continua com a resposta", () => {
    const e = casa([]);
    const r = responder(e, "posso gastar 200?", HOJE);
    expect(r.escolher).toBe(true);
    expect(responder(e, "é no supermercado", HOJE, r.pendente).caixas[0]).toMatchObject({ categoriaId: "super", gasto: 20000 });
  });
  it("sem valor: mostra o que resta e espera o preço", () => {
    const e = casa([]);
    const r = responder(e, "posso comprar uma pizza?", HOJE);
    expect(r.titulo).toContain("700,00");
    expect(responder(e, "60", HOJE, r.pendente).tom).toBe("sim");
  });
  it("consulta de uma caixinha e de todas", () => {
    const e = casa([tx({ categoriaId: "super", valor: 10000 })]);
    expect(responder(e, "quanto sobra no supermercado?", HOJE).titulo).toContain("1.500,00");
    expect(responder(e, "como estamos?", HOJE).caixas).toHaveLength(6);
  });
  it("mês sem limite usa os últimos definidos", () => expect(responder(casa([]), "pizza de 80", "2027-03-05").tom).toBe("sim"));
  it("gasto direto em imprevistos", () => expect(avaliar(casa([]), HOJE, { texto: "x", valor: 200000, parcelas: 1, caixaId: IMPREVISTOS, proximoMes: false }).tom).toBe("nao"));
});
