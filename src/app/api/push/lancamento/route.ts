// Quem lançou despesa avisa o celular da outra pessoa da casa. O servidor confere no documento da casa
// que as despesas existem e são recentes (não dá pra mandar aviso inventado).
import { admin, exigirMembro, responderErro, ErroHttp } from "@/lib/servidor/admin";
import { enviarPush, pushLigado } from "@/lib/servidor/push";
import { eDespesaLancada, notificacaoLancamento } from "@/lib/avisoLancamento";
import type { Estado } from "@/lib/tipos";

export const runtime = "nodejs";
const RECENTE_MS = 30 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const { casaId, userId } = await exigirMembro(req);
    if (!pushLigado()) return Response.json({ ok: true, enviados: 0 });
    const { ids } = await req.json();
    if (!Array.isArray(ids) || !ids.length || ids.length > 20) throw new ErroHttp(400, "ids inválidos");
    const [{ data: casa }, { data: membro }] = await Promise.all([
      admin().from("casa").select("dados").eq("id", casaId).single(),
      admin().from("membros").select("nome").eq("user_id", userId).eq("casa_id", casaId).maybeSingle(),
    ]);
    const estado = casa?.dados as Estado;
    const pedidos = new Set(ids.map(String));
    const ts = (estado?.transacoes ?? []).filter((t) => pedidos.has(t.id) && eDespesaLancada(t)
      && Date.now() - Date.parse(t.criadaEm) < RECENTE_MS);
    const n = notificacaoLancamento(membro?.nome || "Alguém", ts, estado);
    if (!n) return Response.json({ ok: true, enviados: 0 });
    const enviados = await enviarPush(casaId, { ...n, tag: `lanc-${ts[0].id}` }, { exceto: userId });
    return Response.json({ ok: true, enviados });
  } catch (e) {
    return responderErro(e);
  }
}
