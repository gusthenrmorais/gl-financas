// Responder uma pergunta do robô pelo app (mesmo efeito de responder no grupo).
import { admin, ErroHttp, exigirMembro, responderErro } from "@/lib/servidor/admin";
import { ignorar, lancar, lancarAIdentificar, perguntarProxima, vincularA } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { casaId, email } = await exigirMembro(req);
    const { extratoId, nome, categoriaId, ignorar: naoLancar, naoSei, transacaoId } = await req.json();
    const { data: linha } = await admin().from("extrato").select("casa_id, situacao").eq("id", extratoId).maybeSingle();
    if (!linha || linha.casa_id !== casaId) throw new ErroHttp(404, "Movimentação não encontrada");
    if (linha.situacao !== "perguntar") throw new ErroHttp(409, "Essa já foi respondida");
    const quem = email.split("@")[0];
    if (naoLancar) await ignorar(casaId, extratoId, quem);
    else if (typeof transacaoId === "string") await vincularA(casaId, extratoId, transacaoId, quem);
    else if (naoSei) await lancarAIdentificar(casaId, extratoId, quem);
    else {
      if (typeof nome !== "string" || !nome.trim()) throw new ErroHttp(400, "Coloque um nome");
      await lancar(casaId, extratoId, nome.trim().slice(0, 60), categoriaId || undefined, quem);
    }
    const { data: r } = await admin().from("robo").select("extrato_id").eq("casa_id", casaId).maybeSingle();
    if (r?.extrato_id === extratoId) {
      await admin().from("robo").update({ extrato_id: null, etapa: null, nome: null }).eq("casa_id", casaId);
      await perguntarProxima(casaId).catch((e) => console.error(e));
    }
    return Response.json({ ok: true });
  } catch (e) {
    return responderErro(e);
  }
}
