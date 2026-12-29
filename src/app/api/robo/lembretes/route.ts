// Lembrete de contas: notificação no celular (Web Push) + WhatsApp (privado em robo.lembrete_para; sem ele, o grupo). Chamado pelo pg_cron do Supabase (horário exato): ?quando=vespera às 20h e ?quando=dia às 14h de Brasília.
import { admin, segredoConfere } from "@/lib/servidor/admin";
import { lembreteContas } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!segredoConfere(req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""), process.env.CRON_SECRET))
    return new Response("forbidden", { status: 403 });
  const quando = new URL(req.url).searchParams.get("quando");
  if (quando !== "vespera" && quando !== "dia") return new Response("quando = vespera | dia", { status: 400 });
  const { data: casas } = await admin().from("casa").select("id");
  const data = (casas ?? []).map((c) => ({ casa_id: c.id as string }));
  let enviados = 0;
  for (const r of data ?? []) {
    try {
      if (await lembreteContas(r.casa_id, quando)) enviados++;
    } catch (e) {
      console.error("lembrete de contas", e);
    }
  }
  return Response.json({ ok: true, quando, enviados });
}
