// SMS de compra do banco, mandado pelo atalho do iPhone (automação "Mensagem recebida" → "Obter conteúdo do URL").
// Aceita o texto puro no corpo ou JSON { "texto": "..." }. Autenticado pelo segredo na URL.
import { responderErro, segredoConfere } from "@/lib/servidor/admin";
import { receberSms } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!segredoConfere(new URL(req.url).searchParams.get("t"), process.env.WEBHOOK_SEGREDO)) return new Response("forbidden", { status: 403 });
  try {
    const bruto = await req.text();
    let texto = bruto;
    try {
      const j = JSON.parse(bruto);
      texto = String(j.texto ?? j.text ?? j.mensagem ?? j.message ?? bruto);
    } catch {
      /* texto puro */
    }
    if (!texto.trim()) return Response.json({ ok: false, motivo: "SMS vazio" });
    return Response.json(await receberSms(texto.slice(0, 1000)));
  } catch (e) {
    return responderErro(e);
  }
}
