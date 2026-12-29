// Extrato em OFX baixado no internet banking: entra na mesma conciliação do Open Finance.
import { ErroHttp, exigirMembro, responderErro } from "@/lib/servidor/admin";
import { importarOFX } from "@/lib/servidor/motor";
import { lerExtratoOFX, type ExtratoOFX } from "@/lib/ofx";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const { texto } = await req.json();
    if (typeof texto !== "string" || texto.length > 3_000_000) throw new ErroHttp(400, "Arquivo inválido ou grande demais");
    let extrato: ExtratoOFX;
    try {
      extrato = lerExtratoOFX(texto);
    } catch (e) {
      throw new ErroHttp(400, (e as Error).message);
    }
    if (extrato.movs.length > 1000) throw new ErroHttp(400, "Arquivo com mais de 1.000 movimentações. Baixe um período menor");
    return Response.json({ ok: true, ...(await importarOFX(casaId, extrato)) });
  } catch (e) {
    return responderErro(e);
  }
}
