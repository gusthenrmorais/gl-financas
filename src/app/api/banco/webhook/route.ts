// Aviso do Pluggy (transações novas, item atualizado). O aviso só serve de sinal: buscamos tudo de novo pela API.
import { after } from "next/server";
import { admin, segredoConfere } from "@/lib/servidor/admin";
import { processar, sincronizarItem } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!segredoConfere(new URL(req.url).searchParams.get("t"), process.env.WEBHOOK_SEGREDO)) return new Response("forbidden", { status: 403 });
  const corpo = await req.json().catch(() => ({}));
  const itemId = typeof corpo.itemId === "string" ? corpo.itemId : null;
  const evento = String(corpo.event ?? "");
  if (itemId && /^(transactions\/(created|updated)|item\/(updated|created))$/.test(evento)) {
    after(async () => {
      try {
        const { data } = await admin().from("banco_itens").select("id").eq("id", itemId).maybeSingle();
        if (!data) return;
        const { casaId } = await sincronizarItem(itemId);
        await processar(casaId);
      } catch (e) {
        console.error("webhook pluggy", e);
      }
    });
  }
  if (evento === "transactions/deleted" && Array.isArray(corpo.transactionIds)) {
    // some do extrato o que ainda não foi aplicado no app
    after(async () => {
      await admin().from("extrato").delete().in("id", corpo.transactionIds.map(String)).eq("aplicado", false);
    });
  }
  return Response.json({ ok: true });
}
