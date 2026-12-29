// O Pluggy Connect terminou: guarda o item (conexão do banco) e busca o extrato.
import { admin, ErroHttp, exigirMembro, responderErro } from "@/lib/servidor/admin";
import * as pluggy from "@/lib/servidor/pluggy";
import { processar, sincronizarItem } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const { itemId } = await req.json();
    if (typeof itemId !== "string" || !itemId) throw new ErroHttp(400, "itemId faltando");
    const info = await pluggy.item(itemId); // confere que o item existe nesta aplicação do Pluggy
    const { data: existe } = await admin().from("banco_itens").select("casa_id").eq("id", itemId).maybeSingle();
    if (existe && existe.casa_id !== casaId) throw new ErroHttp(403, "Essa conexão é de outra casa");
    if (!existe) await admin().from("banco_itens").insert({ id: itemId, casa_id: casaId, nome: info.connector?.name ?? "", status: info.status ?? "" });
    const { novas } = await sincronizarItem(itemId);
    await processar(casaId);
    return Response.json({ ok: true, novas });
  } catch (e) {
    return responderErro(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const { itemId } = await req.json();
    await admin().from("banco_itens").delete().eq("id", itemId).eq("casa_id", casaId);
    return Response.json({ ok: true });
  } catch (e) {
    return responderErro(e);
  }
}
