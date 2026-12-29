import { describe, expect, it } from "vitest";
import { lerExtratoPDF } from "./extratoPdf";

// mesmo formato do extrato do app do Sicoob (texto tirado do PDF), com dados inventados
const EXTRATO = `SICOOB
SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL
19/01/2027 EXTRATO CONTA CORRENTE 08:09:37
COOP.: 1234-5 / SICOOB TESTE
CONTA: 11.222.333-4 / MARIA TESTE DA SILVA
PERÍODO: 28/12/2026 - 05/01/2027
HISTÓRICO DE MOVIMENTAÇÃO
DATA HISTÓRICO VALOR
04/01 SALDO DO DIA 1.059,80C
04/01 PIX EMIT.OUTRA IF 35,20D
Pix enviado
Loja Exemplo
11.222.333 0001-00
DOC.: Pix
04/01 TRANSF. PIX SICOOB 94,00D
FAV.: JOAO EXEMPLO
Transferência Pix
Maria Teste da Silva
***.111.222-**
DOC.: 10000001

02/01 SALDO DO DIA 1.189,00C
02/01 DÉB.TIT.COMPE.EFETI 11,00D
DOC.: 10000002
30/12 PIX RECEB.OUTRA IF 1.000,00C
Pix recebido
Pedro Exemplo
***.333.444-**
DOC.: Pix
30/12 COMPRA NAC DEBIT 30,00D
PARQUE EXEMPLO CIDADE BRA
DOC.: 100003
30/12 APLICAÇÃO RDC 30,00D
DOC.: 41 - 133
29/12 SALDO BLOQ.ANTERIOR 0,00*
29/12 SALDO ANTERIOR 260,00C
RESUMO
(+) SALDO EM CONTA: 1.059,80C
LANÇAMENTOS FUTUROS
DATA HISTÓRICO VALOR
11/02/27 DEB.TR.CT.DIF.TIT. 10,00D`;

describe("lerExtratoPDF", () => {
  const x = lerExtratoPDF(EXTRATO);

  it("lê conta, saldo e período", () => {
    expect(x.conta).toBe("112223334");
    expect(x.saldo).toBe(105980);
    expect(x.saldoEm).toBe("2027-01-04");
    expect(x.periodo).toEqual({ de: "2026-12-28", ate: "2027-01-05" });
  });

  it("lê as movimentações em ordem, sem saldos nem lançamentos futuros, com o ano certo na virada", () => {
    expect(x.movs.map((m) => [m.data, m.valor])).toEqual([
      ["2026-12-30", -3000], ["2026-12-30", -3000], ["2026-12-30", 100000],
      ["2027-01-02", -1100], ["2027-01-04", -9400], ["2027-01-04", -3520],
    ]);
  });

  it("acha quem recebeu/pagou e o meio", () => {
    const [rdc, compra, recebido, boleto, transf, pix] = x.movs;
    expect(recebido).toMatchObject({ contraparte: "Pedro Exemplo", meio: "pix" });
    expect(compra).toMatchObject({ contraparte: "PARQUE EXEMPLO CIDADE BRA", meio: "debito" });
    expect(rdc).toMatchObject({ meio: "outro", generico: true });
    expect(boleto).toMatchObject({ meio: "boleto", generico: true });
    expect(pix).toMatchObject({ contraparte: "Loja Exemplo", documento: "11222333000100", meio: "pix" });
    expect(transf).toMatchObject({ contraparte: "JOAO EXEMPLO", meio: "pix" });
  });

  it("o mesmo extrato gera os mesmos ids (não duplica)", () => {
    expect(lerExtratoPDF(EXTRATO).movs.map((m) => m.id)).toEqual(x.movs.map((m) => m.id));
  });

  it("recusa se a soma não bate com o saldo", () => {
    expect(() => lerExtratoPDF(EXTRATO.replace("11,00D", "12,00D"))).toThrow(/não bate/);
  });

  it("recusa PDF que não é extrato do Sicoob", () => {
    expect(() => lerExtratoPDF("Comprovante de pagamento")).toThrow(/não é um extrato/);
  });
});
