import { describe, expect, it } from "vitest";
import { aplicarAcoes, chaveDe, decidir, lerSms, limparNome, movDoPluggy, parecidos, provisorio, sugerir, TAG_A_IDENTIFICAR, type Acao, type Mov } from "./conciliacao";
import { interpretar, listaCategorias, textoCategoria, textoPergunta } from "./robo";
import { estadoInicial } from "./inicial";
import type { Cartao, Estado, Transacao } from "./tipos";

const cartao: Cartao = {
  id: "cartao-1", nome: "Cartão", bandeira: "mastercard", limite: 2000000, contaPagamentoId: "conta-1",
  diaFechamento: 31, diaVencimento: 11, cor: "#000", arquivado: false,
};

function tx(p: Partial<Transacao>): Transacao {
  return {
    id: Math.random().toString(36).slice(2), tipo: "despesa", valor: 1000, data: "2026-12-04", descricao: "x", paga: true,
    tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", ...p,
  };
}

function estado(transacoes: Transacao[] = []): Estado {
  const e = estadoInicial();
  return {
    ...e,
    contas: [
      { id: "conta-1", nome: "Conta da casa", instituicao: "sicoob", tipo: "corrente", cor: "#000", saldoInicial: 0, incluirNaSoma: true, arquivada: false, criadaEm: "" },
      { id: "conta-apl", nome: "Aplicação", instituicao: "sicoob", tipo: "investimento", cor: "#000", saldoInicial: 0, incluirNaSoma: true, arquivada: false, criadaEm: "" },
    ],
    cartoes: [cartao],
    transacoes,
  };
}

const catId = (e: Estado, nome: string) => e.categorias.find((c) => c.nome === nome && c.tipo === "despesa")!.id;

function mov(p: Partial<Mov>): Mov {
  return { id: Math.random().toString(36).slice(2), contaBancoId: "b-cc", tipoConta: "BANK", data: "2026-12-03", valor: -2500, descricao: "PIX ENVIADO", contraparte: "JOAO DA SILVA", meio: "pix", ...p };
}
const destinos = { "b-cc": "conta-1", "b-cartao": "cartao-1", "b-apl": "conta-apl" };

describe("lendo o Pluggy", () => {
  it("Pix enviado: valor negativo, recebedor e CPF", () => {
    const m = movDoPluggy(
      { id: "t1", amount: -25, date: "2026-12-03T10:00:00Z", description: "PIX ENVIADO", type: "DEBIT", paymentData: { paymentMethod: "PIX", receiver: { name: "JOAO DA SILVA", documentNumber: { type: "CPF", value: "123.456.789-00" } } } },
      { id: "b-cc", tipo: "BANK" },
    );
    expect(m).toMatchObject({ valor: -2500, meio: "pix", contraparte: "JOAO DA SILVA", documento: "12345678900", data: "2026-12-03" });
  });
  it("compra no cartão: positivo no banco vira saída, com parcela", () => {
    const m = movDoPluggy(
      { id: "t2", amount: 50, date: "2026-12-02", description: "LOJA X 02/03", creditCardMetadata: { installmentNumber: 2, totalInstallments: 3, purchaseDate: "2026-11-02", cardNumber: "5555********1234" } },
      { id: "b-cartao", tipo: "CREDIT" },
    );
    expect(m).toMatchObject({ valor: -5000, meio: "credito", parcela: 2, totalParcelas: 3, dataCompra: "2026-11-02", cartaoFinal: "1234" });
  });
  it("limpa o nome do extrato", () => {
    expect(limparNome("PIX ENVIADO JOAO DA SILVA 123")).toBe("Joao Silva");
    expect(chaveDe({ contraparte: "Padaria Sao Joao LTDA", descricao: "" })).toBe("nome:padaria sao joao");
    expect(chaveDe({ documento: "12345678900", contraparte: "x", descricao: "" })).toBe("doc:12345678900");
  });
});

describe("conciliação", () => {
  it("lançamento feito à mão no app é vinculado, sem perguntar", () => {
    const manual = tx({ contaId: "conta-1", valor: 2500, data: "2026-12-02", descricao: "Padaria" });
    const e = estado([manual]);
    const [d] = decidir(e, [mov({})], destinos, []);
    expect(d.situacao).toBe("pronto");
    expect(d.acao).toMatchObject({ tipo: "vincular", transacaoId: manual.id });
  });
  it("parcela já lançada no app é vinculada pela parcela", () => {
    const p2 = tx({ tipo: "cartao", cartaoId: "cartao-1", valor: 5000, data: "2026-11-02", parcela: 2, totalParcelas: 3, fatura: "2027-01", grupoId: "g" });
    const e = estado([p2]);
    const [d] = decidir(e, [mov({ contaBancoId: "b-cartao", tipoConta: "CREDIT", valor: -5000, meio: "credito", parcela: 2, totalParcelas: 3, dataCompra: "2026-11-02", data: "2026-12-02" })], destinos, []);
    expect(d.acao).toMatchObject({ tipo: "vincular", transacaoId: p2.id });
  });
  it("o mesmo lançamento não é vinculado a duas movimentações", () => {
    const manual = tx({ contaId: "conta-1", valor: 2500, data: "2026-12-03" });
    const ds = decidir(estado([manual]), [mov({}), mov({})], destinos, []);
    expect(ds.map((d) => d.situacao)).toEqual(["pronto", "perguntar"]);
  });
  it("sem regra pergunta; com regra lança sozinho", () => {
    const e = estado();
    expect(decidir(e, [mov({})], destinos, [])[0].situacao).toBe("perguntar");
    const regra = { chave: chaveDe({ contraparte: "JOAO DA SILVA", descricao: "" }), nome: "Padaria", categoriaId: catId(e, "Alimentação") };
    const [d] = decidir(e, [mov({})], destinos, [regra]);
    expect(d.situacao).toBe("pronto");
    expect(d.acao).toMatchObject({ tipo: "lancar", nome: "Padaria", rascunho: { tipo: "despesa", contaId: "conta-1", valor: 2500, descricao: "Padaria" } });
  });
  it("pagamento da fatura vira pagamento do cartão", () => {
    const [d] = decidir(estado(), [mov({ descricao: "PAGAMENTO FATURA CARTAO", contraparte: "SICOOBCARD", meio: "boleto", valor: -120000, data: "2026-12-11" })], destinos, []);
    expect(d.acao).toMatchObject({ tipo: "fatura", pagamento: { cartaoId: "cartao-1", fatura: "2026-12", valor: 120000, contaId: "conta-1" } });
  });
  it("crédito no cartão (pagamento recebido) é ignorado", () => {
    const [d] = decidir(estado(), [mov({ contaBancoId: "b-cartao", tipoConta: "CREDIT", valor: 120000 })], destinos, []);
    expect(d.situacao).toBe("ignorado");
  });
  it("transferência entre contas da casa vira uma transferência só", () => {
    const ds = decidir(estado(), [mov({ valor: -50000, descricao: "APLICACAO RDC" }), mov({ contaBancoId: "b-apl", valor: 50000, descricao: "APLICACAO RDC" })], destinos, []);
    expect(ds[0].acao).toMatchObject({ tipo: "transferencia", rascunho: { contaId: "conta-1", contaDestinoId: "conta-apl", valor: 50000 } });
    expect(ds[1].situacao).toBe("ignorado");
  });
  it("conta do banco sem destino espera", () => {
    expect(decidir(estado(), [mov({ contaBancoId: "outra" })], destinos, [])[0].situacao).toBe("novo");
  });
});

describe("sugestão", () => {
  it("usa a descrição que a casa já usa", () => {
    const e = estado([tx({ descricao: "Modelo supermercado", categoriaId: "cd-20" }), tx({ descricao: "Modelo supermercado", categoriaId: "cd-20" })]);
    const s = sugerir(e, mov({ contraparte: "MODELO SUPERMERCADO LTDA", meio: "debito" }), []);
    expect(s).toMatchObject({ nome: "Modelo supermercado", categoriaId: "cd-20", origem: "historico" });
  });
  it("palavra conhecida acha a categoria", () => {
    const e = estado();
    const s = sugerir(e, mov({ contraparte: "DROGARIA EXEMPLO", meio: "debito" }), []);
    expect(s.categoriaId).toBe(catId(e, "Saúde"));
  });
});

describe("aplicar no app", () => {
  it("é idempotente e cria as parcelas de uma compra parcelada nova", () => {
    const e = estado();
    const [d] = decidir(e, [mov({ id: "m1", contaBancoId: "b-cartao", tipoConta: "CREDIT", valor: -5000, meio: "credito", parcela: 1, totalParcelas: 3, data: "2026-12-02" })], destinos, [
      { chave: chaveDe({ contraparte: "JOAO DA SILVA", descricao: "" }), nome: "Tênis", categoriaId: null },
    ]);
    const r1 = aplicarAcoes(e, [d.acao!]);
    expect(r1.transacoes).toHaveLength(3);
    expect(r1.transacoes.map((t) => [t.parcela, t.fatura, t.valor, t.bancoId])).toEqual([
      [1, "2027-01", 5000, "m1"], [2, "2027-02", 5000, undefined], [3, "2027-03", 5000, undefined],
    ]);
    const r2 = aplicarAcoes({ ...e, ...r1 }, [d.acao!]);
    expect(r2.transacoes).toHaveLength(3);
  });
  it("vincular marca o lançamento existente como conciliado e pago", () => {
    const manual = tx({ contaId: "conta-1", valor: 2500, paga: false });
    const e = estado([manual]);
    const [d] = decidir(e, [mov({ id: "m9" })], destinos, []);
    const r = aplicarAcoes(e, [d.acao!]);
    expect(r.transacoes[0]).toMatchObject({ id: manual.id, bancoId: "m9", paga: true });
  });
});

describe("robô", () => {
  const e = estado();
  const lista = listaCategorias(e, false);
  it("numera as categorias em ordem alfabética", () => {
    expect(lista[0]).toMatchObject({ n: 1, nome: "Alimentação" });
  });
  it("entende as respostas", () => {
    expect(interpretar("nome", "1", lista)).toEqual({ tipo: "aceitar" });
    expect(interpretar("nome", "padaria do joão", lista)).toEqual({ tipo: "nome", nome: "Padaria do joão" });
    expect(interpretar("nome", "0", lista)).toEqual({ tipo: "ignorar" });
    expect(interpretar("categoria", "1", lista)).toEqual({ tipo: "categoria", id: lista[0].id });
    expect(interpretar("categoria", "ok", lista)).toEqual({ tipo: "aceitar" });
    expect(interpretar("categoria", "saúde", lista)).toMatchObject({ tipo: "categoria" });
    expect(interpretar("categoria", "999", lista)).toEqual({ tipo: "invalido" });
    expect(interpretar("categoria", "Padaria Central", lista)).toEqual({ tipo: "nome", nome: "Padaria Central" });
  });
  it("monta as mensagens", () => {
    const p = textoPergunta(mov({}), { nome: "Joao Silva", origem: "banco" }, "Conta da casa", 2);
    expect(p).toContain("Pix enviado");
    expect(p).toContain("R$ 25,00");
    expect(p).toContain("*1* = Joao Silva");
    expect(textoCategoria("Padaria", lista, lista[0].id)).toContain("responda *ok*");
  });
});

describe("SMS, não sei e A identificar", () => {
  it("lê o SMS de compra do Sicoob", () => {
    const s = lerSms("SICOOB: Compra aprovada no cartao final 1234 de R$ 150,30 em SUPERMERCADO MODELO 04/12 as 10:21.", "2026-12-04");
    expect(s).toMatchObject({ valor: -15030, meio: "credito", cartaoFinal: "1234", contraparte: "SUPERMERCADO MODELO", data: "2026-12-04" });
    const p = lerSms("Pix enviado de R$ 1.250,00 para JOAO DA SILVA.", "2026-12-04");
    expect(p).toMatchObject({ valor: -125000, meio: "pix", contraparte: "JOAO DA SILVA" });
    expect(lerSms("Seu codigo de seguranca e 123456", "2026-12-04")).toBeNull();
    expect(lerSms("Compra de R$ 10,00 estornada", "2026-12-04")).toBeNull();
  });
  it("entende não sei", () => {
    const lista = listaCategorias(estado(), false);
    expect(interpretar("nome", "não sei", lista)).toEqual({ tipo: "naoSei" });
    expect(interpretar("categoria", "nao lembro", lista)).toEqual({ tipo: "naoSei" });
    expect(interpretar("nome", "?", lista)).toEqual({ tipo: "naoSei" });
  });
  it("A identificar cria a etiqueta uma vez só", () => {
    const e = estado();
    const [d] = decidir(e, [mov({ id: "m1" })], destinos, [{ chave: chaveDe({ contraparte: "JOAO DA SILVA", descricao: "" }), nome: "x", categoriaId: null }]);
    const acao = { ...(d.acao as Extract<Acao, { tipo: "lancar" }>), aIdentificar: true };
    const r = aplicarAcoes(e, [acao]);
    const tag = r.tags.find((t) => t.nome === TAG_A_IDENTIFICAR)!;
    expect(r.transacoes[0].tags).toContain(tag.id);
    const [d2] = decidir({ ...e, ...r }, [mov({ id: "m2", valor: -999 })], destinos, [{ chave: chaveDe({ contraparte: "JOAO DA SILVA", descricao: "" }), nome: "x", categoriaId: null }]);
    const r2 = aplicarAcoes({ ...e, ...r }, [{ ...(d2.acao as Extract<Acao, { tipo: "lancar" }>), aIdentificar: true }]);
    expect(r2.tags.filter((t) => t.nome === TAG_A_IDENTIFICAR)).toHaveLength(1);
  });
  it("o lançamento do SMS vira o do extrato quando o banco manda, sem duplicar", () => {
    const e = estado();
    const regra = [{ chave: chaveDe({ contraparte: "SUPERMERCADO MODELO", descricao: "" }), nome: "Mercado", categoriaId: null }];
    const [dSms] = decidir(e, [mov({ id: "sms:abc", contraparte: "SUPERMERCADO MODELO", valor: -15030, meio: "debito", data: "2026-12-04" })], destinos, regra);
    const r1 = aplicarAcoes(e, [dSms.acao!]);
    expect(r1.transacoes).toHaveLength(1);
    expect(provisorio(r1.transacoes[0].bancoId)).toBe(true);
    const e2 = { ...e, ...r1 };
    const [dBanco] = decidir(e2, [mov({ id: "real1", contraparte: "MODELO SUPERMERCADOS LTDA", valor: -15030, meio: "debito", data: "2026-12-05" })], destinos, []);
    expect(dBanco.acao).toMatchObject({ tipo: "vincular", transacaoId: r1.transacoes[0].id });
    const r2 = aplicarAcoes(e2, [dBanco.acao!]);
    expect(r2.transacoes).toHaveLength(1);
    expect(r2.transacoes[0].bancoId).toBe("real1");
  });
});

describe("dúvidas do extrato: mesmo lançamento com valor ou data diferente", () => {
  const m = mov({ valor: -10200, data: "2026-12-14", contraparte: "FIBRANET SERVICOS DE COMUNICACAO LTDA", descricao: "DEB.TRANSF.CONTAS", meio: "outro" });
  it("sugere a conta paga atrasada com multa", () => {
    const fibranet = tx({ valor: 10000, data: "2026-12-10", descricao: "Fibranet internet casa", contaId: "conta-1", paga: false });
    const longe = tx({ valor: 10000, data: "2027-01-10", descricao: "Fibranet internet casa", contaId: "conta-1", paga: false });
    const outra = tx({ valor: 22000, data: "2026-12-14", descricao: "Luz casa", contaId: "conta-1" });
    const usado = tx({ valor: 10200, data: "2026-12-14", descricao: "Fibranet", contaId: "conta-1", bancoId: "x" });
    expect(parecidos(estado([longe, outra, usado, fibranet]), m, "conta-1").map((t) => t.id)).toEqual([fibranet.id]);
    expect(parecidos(estado([fibranet]), m, "conta-1", new Set([fibranet.id]))).toEqual([]);
  });
  it("não mistura entrada com saída", () => expect(parecidos(estado([tx({ tipo: "receita", valor: 10200, data: "2026-12-14", contaId: "conta-1" })]), m, "conta-1")).toEqual([]));
  it("confirmado: o app fica com o valor e a data do banco, sem duplicar", () => {
    const fibranet = tx({ valor: 10000, data: "2026-12-10", descricao: "Fibranet internet casa", contaId: "conta-1", paga: false });
    const rascunho = tx({ valor: 10200, data: "2026-12-14", contaId: "conta-1", bancoId: m.id });
    const r = aplicarAcoes(estado([fibranet]), [{ tipo: "vincular", transacaoId: fibranet.id, ajustar: true, rascunho }]);
    expect(r.transacoes).toHaveLength(1);
    expect(r.transacoes[0]).toMatchObject({ descricao: "Fibranet internet casa", valor: 10200, data: "2026-12-14", paga: true, bancoId: m.id });
  });
});
