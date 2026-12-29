// Extrato em PDF (o app do Sicoob no celular só exporta PDF). Sem "confirmar" só devolve a prévia;
// com "confirmar" entra na mesma conciliação do OFX.
import { getDocumentProxy } from "unpdf";
import { ErroHttp, exigirMembro, responderErro } from "@/lib/servidor/admin";
import { importarOFX } from "@/lib/servidor/motor";
import { lerExtratoPDF, type ExtratoPDF } from "@/lib/extratoPdf";

export const runtime = "nodejs";
export const maxDuration = 60;

async function textoDoPDF(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  let texto = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const { items } = await (await pdf.getPage(p)).getTextContent();
    for (const it of items) if ("str" in it) texto += it.str + (it.hasEOL ? "\n" : "");
    texto += "\n";
  }
  return texto;
}

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const { arquivo, confirmar } = await req.json();
    if (typeof arquivo !== "string" || arquivo.length > 4_000_000) throw new ErroHttp(400, "Arquivo inválido ou grande demais");
    const bytes = Uint8Array.from(Buffer.from(arquivo, "base64"));
    if (Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-") throw new ErroHttp(400, "Esse arquivo não é um PDF");
    let extrato: ExtratoPDF;
    try {
      extrato = lerExtratoPDF(await textoDoPDF(bytes));
    } catch (e) {
      throw new ErroHttp(400, (e as Error).message);
    }
    if (!extrato.movs.length) throw new ErroHttp(400, "Esse extrato não tem movimentações");
    if (extrato.movs.length > 1000) throw new ErroHttp(400, "Extrato com mais de 1.000 movimentações. Baixe um período menor");
    if (!confirmar) return Response.json({ ok: true, previa: extrato });
    return Response.json({ ok: true, ...(await importarOFX(casaId, extrato)) });
  } catch (e) {
    return responderErro(e);
  }
}
