// Busca o extrato agora. POST = botão no app (pessoa logada). GET = rotina diária da Vercel (CRON_SECRET).
import { admin, exigirMembro, responderErro, segredoConfere } from "@/lib/servidor/admin";
import { sincronizarCasa } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const novas = await sincronizarCasa(casaId);
    return Response.json({ ok: true, novas });
  } catch (e) {
    return responderErro(e);
  }
}

export async function GET(req: Request) {
  if (!segredoConfere(req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""), process.env.CRON_SECRET))
    return new Response("forbidden", { status: 403 });
  const { data } = await admin().from("banco_itens").select("casa_id");
  const casas = [...new Set((data ?? []).map((i) => i.casa_id as string))];
  const out: Record<string, number | string> = {};
  for (const c of casas) {
    try {
      out[c] = await sincronizarCasa(c);
    } catch (e) {
      console.error("rotina diária", e);
      out[c] = "erro";
    }
  }
  return Response.json({ ok: true, out });
}
