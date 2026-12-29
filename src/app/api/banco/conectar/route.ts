// Token pra abrir o Pluggy Connect no app (a pessoa escolhe o MeuPluggy / banco e autoriza).
import { exigirMembro, responderErro } from "@/lib/servidor/admin";
import { tokenDeConexao } from "@/lib/servidor/pluggy";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const origem = new URL(req.url).origin;
    const token = await tokenDeConexao({
      clientUserId: casaId,
      webhookUrl: process.env.WEBHOOK_SEGREDO && origem.startsWith("https://") ? `${origem}/api/banco/webhook?t=${process.env.WEBHOOK_SEGREDO}` : undefined,
    });
    return Response.json({ token });
  } catch (e) {
    return responderErro(e);
  }
}
