// Extrato em OFX (baixado no internet banking) → movimentações da conciliação. Funções puras (testadas em ofx.test.ts).
import { norm, type Meio, type Mov } from "./conciliacao";

export interface ExtratoOFX {
  banco: string;
  conta: string;
  saldo: number | null; // centavos
  saldoEm: string | null; // AAAA-MM-DD
  movs: Omit<Mov, "contaBancoId">[]; // id = impressão digital da movimentação (sem o prefixo da conta)
}

const tag = (b: string, t: string) =>
  (b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, "i"))?.[1] ?? "").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim();

const dataOFX = (s: string) => {
  const m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  return m && !Number.isNaN(Date.parse(`${m[1]}-${m[2]}-${m[3]}`)) ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

/** "-1234.56", "-1234,56", "1.234,56" e "1,234.56" → centavos. */
export function centavosOFX(s: string): number | null {
  let t = s.replace(/[^\d,.\-]/g, "");
  if (!/\d/.test(t)) return null;
  const dec = Math.max(t.lastIndexOf(","), t.lastIndexOf("."));
  if (dec >= 0) t = t.slice(0, dec).replace(/[.,]/g, "") + "." + t.slice(dec + 1);
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

const GENERICAS =
  /\b(pix|emit(ido|ida)?|env(iado)?|receb(ido|ida|imento)?|outra|mesma|if|inst(ituicao)?|deb(ito)?|cred(ito)?|compra|nacional|transf(erencia)?|conta|contas|tit(ulo)?|cobranca|boleto|conv(enio|enios)?|ted|doc|saque|cheque|pag(amento|to)?|pgto|cartao|visa|master(card)?|maestro|elo|electron|intercredis|sicoob|sipag|efetuado|efetuada|realizado|demais|empresas?|de|da|do|das|dos|em|para|por|via|qr|code|agendad[oa])\b/g;

/** O texto só diz o tipo da operação ("PIX EMIT.OUTRA IF"), sem o nome de ninguém? */
export const textoGenerico = (s: string) => norm(s).replace(/[^a-z]/g, " ").replace(GENERICAS, " ").replace(/\b[a-z]\b/g, " ").replace(/\s+/g, "").length < 3;

function meioDe(texto: string): Meio {
  const d = norm(texto);
  if (/\bpix\b/.test(d)) return "pix";
  if (/boleto|titulo|\btit\b|cobranca|convenio|\bconv\b/.test(d)) return "boleto";
  if (/\bted\b|\bdoc\b/.test(d)) return "ted";
  if (/compra|cartao|maestro|\belo\b|electron/.test(d)) return "debito";
  return "outro";
}

export function lerExtratoOFX(texto: string): ExtratoOFX {
  if (!/<OFX>/i.test(texto)) throw new Error("Esse arquivo não é um extrato OFX");
  if (/<CCSTMTRS>/i.test(texto)) throw new Error("Esse arquivo é da fatura do cartão. Por enquanto só dá pra importar o extrato da conta corrente");
  if ((texto.match(/<STMTRS>/gi) ?? []).length > 1) throw new Error("Esse arquivo tem mais de uma conta. Baixe o extrato de uma conta por vez");
  const conta = tag(texto, "ACCTID");
  if (!conta) throw new Error("Não achei o número da conta nesse arquivo");

  const lidas = texto.split(/<STMTTRN>/i).slice(1).map((b) => {
    const bloco = b.split(/<\/STMTTRN>|<\/BANKTRANLIST>|<LEDGERBAL>/i)[0];
    const memo = tag(bloco, "MEMO");
    const nome = (tag(bloco, "NAME") || tag(bloco, "PAYEE")).replace(/^(fav|rem)\.?\s*:\s*/i, ""); // Sicoob: "FAV.: FULANO"
    return { data: dataOFX(tag(bloco, "DTPOSTED")), valor: centavosOFX(tag(bloco, "TRNAMT")), tipo: tag(bloco, "TRNTYPE").toUpperCase(), memo, nome };
  });
  if (lidas.some((l) => !l.data || l.valor == null)) throw new Error("Tem movimentação sem data ou valor nesse arquivo. Nada foi importado");
  // alguns bancos mandam tudo positivo e só o tipo diz que é saída
  const semSinal = !lidas.some((l) => l.valor! < 0);

  const vezes = new Map<string, number>();
  const movs: ExtratoOFX["movs"] = [];
  for (const l of lidas) {
    const descricao = [l.memo, l.nome && norm(l.nome) !== norm(l.memo) ? l.nome : ""].filter(Boolean).join(" · ") || "Movimentação";
    if (!l.valor || /^saldo\b/.test(norm(descricao))) continue;
    const valor = semSinal && l.tipo === "DEBIT" ? -l.valor : l.valor;
    // o número do banco (FITID) pode mudar ou repetir entre arquivos: identifica por dia + valor + texto + ordem no dia
    const base = `${l.data}|${valor}|${norm(descricao)}`;
    const n = (vezes.get(base) ?? 0) + 1;
    vezes.set(base, n);
    const contraparte = [l.nome, l.memo].find((x) => x && !textoGenerico(x)) ?? "";
    movs.push({
      id: `${base}|${n}`, tipoConta: "BANK", data: l.data!, valor, descricao,
      contraparte: contraparte || descricao, meio: meioDe(descricao), ...(contraparte ? {} : { generico: true }),
    });
  }
  const saldoBloco = texto.split(/<LEDGERBAL>/i)[1] ?? "";
  const saldo = saldoBloco ? centavosOFX(tag(saldoBloco, "BALAMT")) : null;
  const saldoEm = dataOFX(tag(saldoBloco, "DTASOF")) ?? dataOFX(tag(texto, "DTEND"));
  return { banco: tag(texto, "ORG") || "Extrato do banco", conta, saldo: saldoEm ? saldo : null, saldoEm, movs };
}

/** Bytes do arquivo → texto (UTF-8, ou Windows-1252 dos bancos antigos). */
export function textoDoArquivo(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
