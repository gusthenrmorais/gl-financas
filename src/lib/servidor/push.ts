// Notificações no celular (Web Push). VAPID: NEXT_PUBLIC_VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY na Vercel.
import webpush from "web-push";
import { admin } from "./admin";

export const pushLigado = () => Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let pronto = false;
function configurar() {
  if (pronto) return;
  webpush.setVapidDetails("mailto:gl-financas@exemplo.com", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  pronto = true;
}

export interface Aviso { titulo: string; corpo: string; url: string; tag?: string }

/** Manda pra todos os aparelhos da casa, só os de um usuário (string) ou todos menos os de um ({ exceto }).
 *  Apaga inscrição vencida. Devolve quantos receberam. */
export async function enviarPush(casaId: string, aviso: Aviso, quem?: string | { exceto: string }): Promise<number> {
  if (!pushLigado()) return 0;
  configurar();
  let q = admin().from("push_inscricoes").select("endpoint, p256dh, auth").eq("casa_id", casaId);
  if (typeof quem === "string") q = q.eq("user_id", quem);
  else if (quem) q = q.neq("user_id", quem.exceto);
  const { data } = await q;
  let ok = 0;
  for (const s of data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(aviso), { TTL: 6 * 3600, urgency: "high" });
      ok++;
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      if (st === 404 || st === 410) await admin().from("push_inscricoes").delete().eq("endpoint", s.endpoint);
      else console.error("push", st, (e as Error).message);
    }
  }
  return ok;
}
