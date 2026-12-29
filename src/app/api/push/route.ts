// Liga/desliga as notificações deste aparelho e manda um teste. Precisa estar logado.
import { admin, exigirMembro, responderErro, ErroHttp } from "@/lib/servidor/admin";
import { enviarPush, pushLigado } from "@/lib/servidor/push";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { casaId, userId } = await exigirMembro(req);
    if (!pushLigado()) throw new ErroHttp(503, "Notificações ainda não configuradas no servidor.");
    const b = await req.json();
    if (b.teste) {
      const n = await enviarPush(casaId, { titulo: "Notificações ligadas ✅", corpo: "Você vai receber aqui as contas a vencer: 20h da véspera e 14h do dia.", url: "/vencimentos", tag: "teste" }, userId);
      return Response.json({ ok: true, enviados: n });
    }
    const s = b.inscricao as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    if (!s?.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) throw new ErroHttp(400, "Inscrição inválida.");
    const { error } = await admin().from("push_inscricoes").upsert({ endpoint: s.endpoint, casa_id: casaId, user_id: userId, p256dh: s.keys.p256dh, auth: s.keys.auth, aparelho: String(b.aparelho ?? "").slice(0, 120) });
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return responderErro(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const { userId } = await exigirMembro(req);
    const { endpoint } = await req.json();
    await admin().from("push_inscricoes").delete().eq("endpoint", String(endpoint)).eq("user_id", userId);
    return Response.json({ ok: true });
  } catch (e) {
    return responderErro(e);
  }
}
