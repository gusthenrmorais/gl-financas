// Extrato da conta corrente em PDF (o app do Sicoob no celular só exporta PDF) → mesmo formato do OFX,
// pra entrar na mesma conciliação. Funções puras (testadas em extratoPdf.test.ts).
import { norm, type Meio } from "./conciliacao";
import { centavosOFX, textoGenerico, type ExtratoOFX } from "./ofx";

export interface ExtratoPDF extends ExtratoOFX {
  periodo: { de: string; ate: string };
}

const dataBR = (s: string) => {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

/** "1.234,56C" → 123456; "10,00D" → -1000; "0,00*" → 0. */
function valorSicoob(s: string): number | null {
  const m = s.match(/^([\d.]+,\d{2})([CD*])$/);
  if (!m) return null;
  const v = centavosOFX(m[1]);
  return v == null ? null : m[2] === "D" ? -v : v;
}

function meioDe(texto: string): Meio {
  const d = norm(texto);
  if (/\bpix\b/.test(d)) return "pix";
  if (/compra|cartao|maestro|\belo\b|electron/.test(d)) return "debito";
  if (/boleto|\btit\b|titulo|cobranca|\bconv\b|convenio/.test(d)) return "boleto";
  if (/\bted\b|\bdoc\b/.test(d)) return "ted";
  return "outro";
}

// linhas de detalhe que não dizem quem é a outra parte
const DETALHE_VAZIO = /^(doc\.?:.*|pix (enviado|recebido)|transferencia pix|debito previdencia|\*{3}[\d.*-]+|[\d.]+ ?\d{4}-\d{2})$/;
const CNPJ = /^(\d{2})\.(\d{3})\.(\d{3}) ?(\d{4})-(\d{2})$/;
const LINHA_MOV = /^(\d{2})\/(\d{2}) (.+?) ([\d.]+,\d{2}[CD*])$/;

export function lerExtratoPDF(texto: string): ExtratoPDF {
  const linhas = texto.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!linhas.some((l) => /^SICOOB\b/i.test(l)) || !linhas.some((l) => /EXTRATO CONTA CORRENTE/i.test(l)))
    throw new Error("Esse PDF não é um extrato da conta corrente do Sicoob");

  const contaLinha = linhas.find((l) => /^CONTA:/i.test(l)) ?? "";
  const [, numero = "", dono = ""] = contaLinha.match(/^CONTA:\s*([\d.\-]+)\s*\/\s*(.+)$/i) ?? [];
  if (!numero) throw new Error("Não achei o número da conta nesse PDF");
  const [, de = "", ate = ""] = (linhas.find((l) => /^PER[IÍ]ODO:/i.test(l)) ?? "").match(/(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})/) ?? [];
  const inicio = dataBR(de);
  const fim = dataBR(ate);
  if (!inicio || !fim) throw new Error("Não achei o período desse extrato");

  // o PDF só traz dia/mês: o ano é o do fim do período, ou o anterior se a data passaria do fim (extrato que vira o ano)
  const anoFim = Number(fim.slice(0, 4));
  const dataDe = (dd: string, mm: string) => {
    const d = `${anoFim}-${mm}-${dd}`;
    return d > fim ? `${anoFim - 1}-${mm}-${dd}` : d;
  };

  const ini = linhas.findIndex((l) => /^HIST[OÓ]RICO DE MOVIMENTA/i.test(l));
  const fimMovs = linhas.findIndex((l, i) => i > ini && /^RESUMO$/i.test(l));
  if (ini < 0) throw new Error("Não achei as movimentações nesse PDF");
  const corpo = linhas.slice(ini + 1, fimMovs < 0 ? undefined : fimMovs).filter((l) => !/^DATA HIST[OÓ]RICO VALOR$/i.test(l));

  type Bruta = { data: string; historico: string; valor: number; detalhes: string[] };
  const brutas: Bruta[] = [];
  let saldoAnterior: number | null = null;
  let saldo: { valor: number; data: string } | null = null;
  for (const l of corpo) {
    const m = l.match(LINHA_MOV);
    if (m) {
      const data = dataDe(m[1], m[2]);
      const valor = valorSicoob(m[4]);
      if (valor == null) throw new Error(`Não entendi o valor da linha "${l}". Nada foi importado`);
      const historico = m[3].trim();
      const h = norm(historico);
      if (/^saldo anterior$/.test(h)) saldoAnterior = valor;
      else if (/^saldo do dia$/.test(h)) {
        if (!saldo || data >= saldo.data) saldo = { valor, data };
      } else if (!/^saldo\b/.test(h)) brutas.push({ data, historico, valor, detalhes: [] });
      continue;
    }
    brutas.at(-1)?.detalhes.push(l);
  }

  const movimentado = brutas.reduce((s, b) => s + b.valor, 0);
  // conferência: saldo anterior + movimentações tem que dar o saldo final. Se não der, alguma linha não foi lida
  if (saldoAnterior != null && saldo && saldoAnterior + movimentado !== saldo.valor)
    throw new Error("A soma das movimentações não bate com o saldo do extrato. Nada foi importado");

  const donoN = norm(dono);
  const vezes = new Map<string, number>();
  const movs: ExtratoOFX["movs"] = [];
  // o PDF lista do mais novo pro mais velho: vira em ordem de data pra numerar igual sempre
  for (const b of [...brutas].reverse()) {
    if (!b.valor) continue;
    const marcado = b.detalhes.find((d) => /^(FAV|REM)\.?:/i.test(d))?.replace(/^(FAV|REM)\.?:\s*/i, "");
    const livres = b.detalhes.filter((d) => !DETALHE_VAZIO.test(norm(d)) && !/^(FAV|REM)\.?:/i.test(d));
    // em "Transferência Pix" a linha com o nome do dono da conta é só quem mandou
    const nome = marcado || livres.find((d) => norm(d) !== donoN) || livres[0] || "";
    const contraparte = nome && !textoGenerico(nome) ? nome : "";
    const cnpj = b.detalhes.map((d) => d.match(CNPJ)).find(Boolean);
    const descricao = [b.historico, contraparte].filter(Boolean).join(" · ");
    const base = `${b.data}|${b.valor}|${norm(descricao)}`;
    const n = (vezes.get(base) ?? 0) + 1;
    vezes.set(base, n);
    movs.push({
      id: `${base}|${n}`, tipoConta: "BANK", data: b.data, valor: b.valor, descricao,
      contraparte: contraparte || descricao, meio: meioDe([b.historico, ...b.detalhes.filter((d) => !/^DOC\.?:/i.test(d))].join(" ")),
      ...(cnpj ? { documento: cnpj.slice(1).join("") } : {}), ...(contraparte ? {} : { generico: true }),
    });
  }
  return {
    banco: "Sicoob", conta: numero.replace(/\D/g, ""), saldo: saldo?.valor ?? null, saldoEm: saldo?.data ?? null,
    movs, periodo: { de: inicio, ate: fim },
  };
}
