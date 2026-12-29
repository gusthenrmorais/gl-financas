// Rotina da noite (Vercel Cron, 20h de Brasília): lembra o que falta nomear e, no domingo, manda o fechamento da semana.
import { admin, segredoConfere } from "@/lib/servidor/admin";
import { fechamentoSemanal, lembreteNoite } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!segredoConfere(req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""), process.env.CRON_SECRET))
    return new Response("forbidden", { status: 403 });
  const domingo = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "America/Sao_Paulo" }).format(new Date()) === "Sun";
  const { data } = await admin().from("robo").select("casa_id").not("grupo", "is", null);
  for (const r of data ?? []) {
    try {
      if (domingo) await fechamentoSemanal(r.casa_id);
      await lembreteNoite(r.casa_id);
    } catch (e) {
      console.error("rotina da noite", e);
    }
  }
  return Response.json({ ok: true, domingo });
}
