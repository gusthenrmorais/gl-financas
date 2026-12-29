import { describe, expect, it } from "vitest";
import { estadoInicial } from "../../lib/inicial";
import type { Cartao, Estado, Transacao } from "../../lib/tipos";
import {
  casaBusca, diasDaGrade, ehDuplicada, FILTRO_VAZIO, filtrarTransacoes, montarImportacao, montarLinhas, ordenarLinhas,
  pendentesVencidas, prepararPrevia, somasPorDia, sugerirCategoria, totaisDaLista, ultimasDoDia, validarBackup,
} from "./logica";

const cartao: Cartao = {
  id: "c1", nome: "Nubank", bandeira: "mastercard", limite: 100000, contaPagamentoId: "", diaFechamento: 30,
  diaVencimento: 11, cor: "#00796B", arquivado: false,
};

let n = 0;
function tx(p: Partial<Transacao>): Transacao {
  n++;
  return {
    id: "t" + n, tipo: "despesa", valor: 1000, data: "2026-12-04", descricao: "x", paga: false, tags: [], observacao: "",
    fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: String(n).padStart(4, "0"), ...p,
  };
}

function estado(ts: Transacao[]): Estado {
  const e = estadoInicial();
  const conta = e.contas[0];
  return {
    ...e,
    contas: [conta, { ...conta, id: "poup", nome: "Poupança" }],
    cartoes: [{ ...cartao, contaPagamentoId: conta.id }],
    transacoes: ts.map((t) => ({ ...t, contaId: t.contaId ?? (t.tipo === "cartao" ? undefined : conta.id) })),
  };
}

const catDesp = () => estadoInicial().categorias.find((c) => c.tipo === "despesa" && c.nome === "Saúde")!;

describe("lista de transações", () => {
  it("compra no cartão aparece no vencimento da fatura e filtra pelo período", () => {
    const e = estado([
      tx({ descricao: "mercado", data: "2026-12-02" }),
      tx({ tipo: "cartao", cartaoId: "c1", fatura: "2026-12", data: "2026-11-20", paga: true, descricao: "loja" }),
      tx({ descricao: "janeiro", data: "2027-01-02" }),
    ]);
    const l = filtrarTransacoes(e, { inicio: "2026-12-01", fim: "2026-12-31", tipo: "todas", filtro: FILTRO_VAZIO, busca: "" });
    expect(l.map((x) => [x.t.descricao, x.data])).toEqual([["mercado", "2026-12-02"], ["loja", "2026-12-11"]]);
  });

  it("filtra por tipo rápido, conta, situação, tags e busca", () => {
    const e = estado([
      tx({ descricao: "Plano de saúde", valor: 20000, tags: ["tg"], paga: true }),
      tx({ tipo: "receita", descricao: "Salário", valor: 500000 }),
      tx({ tipo: "transferencia", contaDestinoId: "poup", descricao: "guardar" }),
    ]);
    const base = { inicio: "2026-12-01", fim: "2026-12-31", tipo: "todas" as const, filtro: FILTRO_VAZIO, busca: "" };
    expect(filtrarTransacoes(e, { ...base, tipo: "receita" })).toHaveLength(1);
    expect(filtrarTransacoes(e, { ...base, contaId: "poup" }).map((x) => x.t.descricao)).toEqual(["guardar"]);
    expect(filtrarTransacoes(e, { ...base, filtro: { ...FILTRO_VAZIO, situacoes: ["paga"] } })).toHaveLength(1);
    expect(filtrarTransacoes(e, { ...base, filtro: { ...FILTRO_VAZIO, tags: ["tg"] } })).toHaveLength(1);
    expect(filtrarTransacoes(e, { ...base, busca: "pláno" })).toHaveLength(1);
    expect(filtrarTransacoes(e, { ...base, busca: "200,00" })).toHaveLength(1);
  });

  it("busca acha descrição com parcela", () => {
    expect(casaBusca(tx({ descricao: "TV", parcela: 2, totalParcelas: 10 }), "(2/10)")).toBe(true);
  });

  it("totais ignoram transações marcadas pra ignorar e contam o cartão como despesa", () => {
    const itens = [
      tx({ tipo: "receita", valor: 1000 }), tx({ valor: 300 }), tx({ tipo: "cartao", valor: 200 }), tx({ valor: 999, ignorar: true }),
      tx({ tipo: "transferencia", valor: 50 }),
    ].map((t) => ({ t, data: t.data }));
    expect(totaisDaLista(itens)).toEqual({ receitas: 1000, despesas: 500, balanco: 500 });
  });

  it("agrupa compras da mesma fatura numa linha e marca o último lançamento de cada dia", () => {
    const itens = [
      tx({ data: "2026-12-04" }),
      tx({ tipo: "cartao", cartaoId: "c1", fatura: "2026-12", valor: 100 }),
      tx({ tipo: "cartao", cartaoId: "c1", fatura: "2026-12", valor: 250 }),
    ].map((t, i) => ({ t, data: i === 0 ? "2026-12-04" : "2026-12-11" }));
    const linhas = montarLinhas(itens, true);
    expect(linhas).toHaveLength(2);
    expect(linhas[1]).toMatchObject({ tipo: "fatura", valor: 350 });
    expect([...ultimasDoDia(montarLinhas(itens, false))]).toEqual([0, 2]);
    expect(ordenarLinhas(linhas, false)[0].data).toBe("2026-12-11");
  });

  it("pendentes vencidas não contam cartão nem as de hoje", () => {
    const e = estado([tx({ data: "2026-12-01" }), tx({ data: "2026-12-03" }), tx({ tipo: "cartao", data: "2026-11-01", paga: false })]);
    expect(pendentesVencidas(e, "2026-12-03")).toHaveLength(1);
  });
});

describe("calendário", () => {
  it("grade de dezembro/2026 começa no domingo 29/11 e tem 42 dias", () => {
    const g = diasDaGrade("2026-12");
    expect(g[0]).toBe("2026-11-29");
    expect(g[2]).toBe("2026-12-01");
    expect(g).toHaveLength(42);
    expect(g[41]).toBe("2027-01-09");
  });

  it("soma receitas e despesas por dia, com filtro de pendentes", () => {
    const e = estado([tx({ valor: 100 }), tx({ valor: 50, paga: true }), tx({ tipo: "receita", valor: 70 })]);
    expect(somasPorDia(e, "2026-12-01", "2026-12-31", false).get("2026-12-04")).toEqual({ receitas: 70, despesas: 150, qtd: 3 });
    expect(somasPorDia(e, "2026-12-01", "2026-12-31", true).get("2026-12-04")).toEqual({ receitas: 70, despesas: 100, qtd: 2 });
  });
});

describe("importação", () => {
  it("marca duplicada (mesma data, valor e descrição) e desmarca", () => {
    const e = estado([tx({ descricao: "Plano de saúde", valor: 20000, data: "2026-12-05" })]);
    expect(ehDuplicada(e, { data: "2026-12-05", valor: -20000, descricao: "PLANO DE SAUDE" })).toBe(true);
    const p = prepararPrevia(e, [{ data: "2026-12-05", valor: -20000, descricao: "Plano de saúde" }], e.contas[0].id);
    expect(p[0]).toMatchObject({ duplicada: true, marcada: false });
  });

  it("sugere categoria pelo nome da coluna e, sem ela, pela descrição antiga", () => {
    const saude = catDesp();
    const e = estado([tx({ descricao: "Farmácia", categoriaId: saude.id })]);
    expect(sugerirCategoria(e, { data: "2026-12-01", valor: -1, descricao: "?", categoria: "saude" })).toBe(saude.id);
    expect(sugerirCategoria(e, { data: "2026-12-01", valor: -1, descricao: "farmacia" })).toBe(saude.id);
  });

  it("monta despesa, receita, cartão (com fatura) e transferência", () => {
    const e = estado([]);
    const conta = e.contas[0].id;
    const p = prepararPrevia(
      e,
      [
        { data: "2026-12-01", valor: -1000, descricao: "luz" },
        { data: "2026-12-01", valor: 5000, descricao: "pix" },
        { data: "2026-11-20", valor: -300, descricao: "loja", conta: "Nubank" },
        { data: "2026-12-02", valor: -700, descricao: "guardar", conta: `${e.contas[0].nome} → Poupança` },
      ],
      conta,
    );
    const ts = montarImportacao(e, p);
    expect(ts.map((t) => [t.tipo, t.valor])).toEqual([["despesa", 1000], ["receita", 5000], ["cartao", 300], ["transferencia", 700]]);
    expect(ts[2]).toMatchObject({ cartaoId: "c1", fatura: "2026-12", paga: true });
    expect(ts[3]).toMatchObject({ contaId: conta, contaDestinoId: "poup" });
  });

  it("valida backup", () => {
    expect(validarBackup(estadoInicial())).toBe(true);
    expect(validarBackup({ versao: 1 })).toBe(false);
  });
});
