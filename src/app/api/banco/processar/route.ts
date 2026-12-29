// Depois de ligar uma conta do banco a uma conta do app: decide de novo o que estava esperando.
import { exigirMembro, responderErro } from "@/lib/servidor/admin";
import { processar } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    await processar(casaId);
    return Response.json({ ok: true });
  } catch (e) {
    return responderErro(e);
  }
}
