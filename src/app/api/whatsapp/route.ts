// Mensagens do grupo de finanças (webhook da conexão do Zapbot).
import { after } from "next/server";
import { segredoConfere } from "@/lib/servidor/admin";
import { lerMensagemDeGrupo } from "@/lib/servidor/zapbot";
import { mensagemDoGrupo } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!segredoConfere(new URL(req.url).searchParams.get("t"), process.env.WEBHOOK_SEGREDO)) return new Response("forbidden", { status: 403 });
  const msg = lerMensagemDeGrupo(await req.json().catch(() => null));
  if (msg)
    after(async () => {
      try {
        await mensagemDoGrupo(msg);
      } catch (e) {
        console.error("whatsapp", e);
      }
    });
  return Response.json({ ok: true });
}
