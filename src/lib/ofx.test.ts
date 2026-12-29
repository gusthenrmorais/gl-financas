import { describe, expect, it } from "vitest";
import { centavosOFX, lerExtratoOFX, textoDoArquivo, textoGenerico } from "./ofx";
import { aplicarAcoes, chaveDe, decidir, explicarDiferenca, sugerir } from "./conciliacao";
import { estadoInicial } from "./inicial";

const t = (data: string, valor: string, memo: string, extra = "") => `<STMTTRN><TRNTYPE>${valor.startsWith("-") ? "DEBIT" : "CREDIT"}<DTPOSTED>${data}120000[-3:BRT]<TRNAMT>${valor}<FITID>${Math.random()}<MEMO>${memo}\n${extra}</STMTTRN>`;
const arq = (trs: string) => `OFXHEADER:100\n<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>SICOOB</FI></SONRS></SIGNONMSGSRSV1><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>756<ACCTID>12345-6<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><DTSTART>20261201<DTEND>20261212${trs}</BANKTRANLIST><LEDGERBAL><BALAMT>1500.10<DTASOF>20261212</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe("OFX", () => {
  it("lê conta, saldo e movimentações", () => {
    const x = lerExtratoOFX(arq(t("20261203", "-25.00", "PIX EMIT.OUTRA IF", "<NAME>JOAO DA SILVA\n") + t("20261205", "3000.00", "SALARIO EMPRESA X")));
    expect(x).toMatchObject({ banco: "SICOOB", conta: "12345-6", saldo: 150010, saldoEm: "2026-12-12" });
    expect(x.movs[0]).toMatchObject({ data: "2026-12-03", valor: -2500, meio: "pix", contraparte: "JOAO DA SILVA" });
    expect(x.movs[1].valor).toBe(300000);
  });
  it("o mesmo dia em dois arquivos dá os mesmos ids; compras iguais no dia não somem", () => {
    const a = lerExtratoOFX(arq(t("20261203", "-5.00", "COMPRA PADARIA") + t("20261203", "-5.00", "COMPRA PADARIA")));
    const b = lerExtratoOFX(arq(t("20261202", "-9.00", "COMPRA X LOJA") + t("20261203", "-5.00", "COMPRA PADARIA") + t("20261203", "-5.00", "COMPRA PADARIA")));
    expect(new Set(a.movs.map((m) => m.id)).size).toBe(2);
    expect(b.movs.slice(1).map((m) => m.id)).toEqual(a.movs.map((m) => m.id));
  });
  it("valores em todos os formatos", () => {
    expect(["-1234.56", "-1234,56", "1.234,56", "1,234.56", "10", ""].map(centavosOFX)).toEqual([-123456, -123456, 123456, 123456, 1000, null]);
  });
  it("Pix sem nome não usa regra aprendida", () => {
    expect(textoGenerico("PIX EMIT.OUTRA IF")).toBe(true);
    expect(textoGenerico("COMPRA NACIONAL PADARIA SOL")).toBe(false);
    const m = { ...lerExtratoOFX(arq(t("20261203", "-25.00", "PIX EMIT.OUTRA IF"))).movs[0], contaBancoId: "c" };
    expect(m.generico).toBe(true);
    expect(sugerir(estadoInicial(), m, [{ chave: chaveDe(m), nome: "Padaria", categoriaId: null }]).origem).not.toBe("regra");
  });
  it("ignora linha de saldo e recusa o que não serve", () => {
    expect(lerExtratoOFX(arq(t("20261203", "10.00", "SALDO DO DIA"))).movs).toHaveLength(0);
    expect(() => lerExtratoOFX("%PDF-1.4")).toThrow(/não é um extrato OFX/);
    expect(() => lerExtratoOFX("<OFX><CCSTMTRS><ACCTID>1")).toThrow(/fatura/);
    expect(() => lerExtratoOFX(arq(t("2026", "-1.00", "X")))).toThrow(/Nada foi importado/);
  });
  it("arquivo antigo em Windows-1252", () => {
    expect(textoDoArquivo(new Uint8Array([0x41, 0xc7, 0xc3, 0x4f]).buffer)).toBe("AÇÃO");
  });
});

describe("onde está a diferença", () => {
  const base = () => {
    const e = estadoInicial();
    const tx = (id: string, data: string, valor: number, bancoId?: string) => ({
      id, tipo: "despesa" as const, valor, data, descricao: id, paga: true, tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", contaId: "c", bancoId,
    });
    return { ...e, contas: [{ id: "c", nome: "C", instituicao: "sicoob", tipo: "corrente" as const, cor: "", saldoInicial: 10000, incluirNaSoma: true, arquivada: false, criadaEm: "" }], cartoes: [],
      transacoes: [tx("velha", "2026-10-10", 500), tx("ok", "2026-11-02", 1000, "b1"), tx("dobrada", "2026-11-03", 700), tx("virou", "2026-12-13", 100, "b4")],
      pagamentosFatura: [{ id: "p", cartaoId: "k", fatura: "2026-11", contaId: "c", valor: 2000, data: "2026-11-11" }] };
  };
  const linhas = [
    { id: "b1", data: "2026-11-01", valor: -1000, situacao: "pronto" }, { id: "b2", data: "2026-11-05", valor: -300, situacao: "perguntar" },
    { id: "b3", data: "2026-11-11", valor: -2000, situacao: "pronto" }, { id: "b4", data: "2026-12-12", valor: -100, situacao: "pronto" },
  ];
  const fatura = { tipo: "fatura" as const, pagamento: { id: "", cartaoId: "k", fatura: "2026-11", contaId: "c", valor: 2000, data: "2026-11-11", bancoId: "b3" } };
  it("fatura que a casa já pagou no app não entra em dobro", () => {
    const r = aplicarAcoes(base(), [fatura]);
    expect(r.pagamentosFatura).toHaveLength(1);
    expect(r.pagamentosFatura[0]).toMatchObject({ id: "p", bancoId: "b3" });
  });
  it("separa por motivo e a soma fecha", () => {
    const e0 = base();
    const e = { ...e0, ...aplicarAcoes(e0, [fatura]) };
    const d = explicarDiferenca(e, "c", 6400, "2026-12-12", linhas)!;
    // app: 10000 - 500 - 1000 - 700 - 2000 - 100 = 5700
    expect(d).toMatchObject({ app: 5700, total: 700, faltaNomear: { n: 1, valor: -300 }, naoLancadas: { n: 0, valor: 0 }, deAntes: 300 });
    expect(d.soNoApp.map((x) => x.id)).toEqual(["dobrada"]);
    expect(d.faltaNomear.valor + d.naoLancadas.valor - d.soNoApp[0].efeito + d.deAntes).toBe(d.total);
  });
});

describe("salário que cai já descontado", () => {
  const e0 = estadoInicial();
  const sal = e0.categorias.find((c) => c.nome === "Salário")!.id;
  const tx = (id: string, tipo: "despesa" | "receita", valor: number, categoriaId?: string) => ({
    id, tipo, valor, categoriaId, data: "2026-12-03", descricao: id, paga: true, tags: [], observacao: "", fixa: false, ignorar: false, favorita: false, anexos: [], criadaEm: "", contaId: "c",
  });
  const conta = { id: "c", nome: "C", instituicao: "sicoob", tipo: "corrente" as const, cor: "", saldoInicial: 0, incluirNaSoma: true, arquivada: false, criadaEm: "" };
  const e = { ...e0, contas: [conta], cartoes: [], transacoes: [tx("bruto", "receita", 300000, sal), tx("13", "receita", 300000, sal), tx("plano", "despesa", 20000), tx("vale", "despesa", 30000), tx("padaria", "despesa", 900)] };
  const mov = (valor: number) => ({ id: "ofx:1", contaBancoId: "b", tipoConta: "BANK" as const, data: "2026-12-03", valor, descricao: "PIX RECEBIDO", contraparte: "EMPRESA EXEMPLO", meio: "pix" as const });
  it("liga o depósito ao bruto e aos descontos, sem lançar de novo, e o saldo continua explicado", () => {
    const [d] = decidir(e, [mov(550000)], { b: "c" }, []);
    expect(d.acao).toEqual({ tipo: "salario", ids: ["bruto", "13", "plano", "vale"], bancoId: "ofx:1" });
    const r = aplicarAcoes(e, [d.acao!, d.acao!]);
    expect(r.transacoes).toHaveLength(5);
    expect(r.transacoes.find((t) => t.id === "padaria")!.bancoId).toBeUndefined();
    const x = explicarDiferenca({ ...e, ...r }, "c", 549100, "2026-12-03", [{ id: "ofx:1", data: "2026-12-03", valor: 550000, situacao: "pronto" }])!;
    expect(x).toMatchObject({ total: 0, deAntes: -900 });
    expect(x.soNoApp.map((s) => s.id)).toEqual(["padaria"]);
  });
  it("um Pix só que soma várias entradas do app liga em todas", () => {
    const pix = { ...e, transacoes: [tx("a", "receita", 100000), tx("b", "receita", 50300), tx("nov", "receita", 40000), tx("dez", "receita", 40000)] };
    const [d] = decidir(pix, [{ ...mov(230300), data: "2026-12-05" }], { b: "c" }, []);
    expect(d.acao).toEqual({ tipo: "salario", ids: ["a", "b", "nov", "dez"], bancoId: "ofx:1" });
    expect(aplicarAcoes(pix, [d.acao!]).transacoes).toHaveLength(4);
  });
  it("sem conta exata, pergunta", () => expect(decidir(e, [mov(549999)], { b: "c" }, [])[0].situacao).toBe("perguntar"));
});
