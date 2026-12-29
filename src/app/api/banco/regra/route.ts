// Ensina uma regra a partir de um lançamento que estava em "A identificar" (nomeado depois, no app).
import { admin, ErroHttp, exigirMembro, responderErro } from "@/lib/servidor/admin";
import { chaveDe, type Mov } from "@/lib/conciliacao";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const { bancoId, nome, categoriaId } = await req.json();
    if (typeof bancoId !== "string" || typeof nome !== "string" || !nome.trim()) throw new ErroHttp(400, "Faltam dados");
    const db = admin();
    const { data: linha } = await db.from("extrato").select("casa_id, dados").eq("id", bancoId).maybeSingle();
    if (!linha || linha.casa_id !== casaId) return Response.json({ ok: false });
    const mov = (linha.dados as { mov?: Mov })?.mov;
    if (!mov || mov.generico) return Response.json({ ok: false });
    const chave = chaveDe(mov);
    const { data: velha } = await db.from("regras").select("usos").eq("casa_id", casaId).eq("chave", chave).maybeSingle();
    await db.from("regras").upsert({ casa_id: casaId, chave, nome: nome.trim().slice(0, 60), categoria_id: categoriaId || null, usos: (velha?.usos ?? 0) + 1, atualizado_em: new Date().toISOString() });
    return Response.json({ ok: true, chave });
  } catch (e) {
    return responderErro(e);
  }
}
