// Estado do robô do WhatsApp (pra tela Banco e WhatsApp) e ligar o webhook da conexão do Zapbot.
import { admin, exigirMembro, responderErro } from "@/lib/servidor/admin";
import { ligarWebhook, statusConexao, zapbotLigado } from "@/lib/servidor/zapbot";
import { pluggyLigado } from "@/lib/servidor/pluggy";
import { fechamentoSemanal, perguntarProxima } from "@/lib/servidor/motor";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    let whatsapp: { conectado: boolean; numero?: string; erro?: string } = { conectado: false };
    if (zapbotLigado()) {
      try {
        const s = await statusConexao();
        whatsapp = { conectado: !!s.connected, numero: s.phone, erro: s.error };
      } catch (e) {
        whatsapp = { conectado: false, erro: (e as Error).message };
      }
    }
    const { data: r } = await admin().from("robo").select("grupo").eq("casa_id", casaId).maybeSingle();
    const origem = new URL(req.url).origin;
    const smsUrl = process.env.WEBHOOK_SEGREDO ? `${origem}/api/sms?t=${process.env.WEBHOOK_SEGREDO}` : null;
    return Response.json({ pluggy: pluggyLigado(), zapbot: zapbotLigado(), whatsapp, grupo: r?.grupo ?? null, smsUrl });
  } catch (e) {
    return responderErro(e);
  }
}

/** acao: "webhook" (aponta a conexão pra cá) | "perguntar" (repete a pergunta no grupo) */
export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const { acao } = await req.json();
    if (acao === "webhook") {
      const origem = new URL(req.url).origin;
      await ligarWebhook(`${origem}/api/whatsapp?t=${process.env.WEBHOOK_SEGREDO}`);
    } else if (acao === "perguntar") await perguntarProxima(casaId, true);
    else if (acao === "fechamento") await fechamentoSemanal(casaId);
    return Response.json({ ok: true });
  } catch (e) {
    return responderErro(e);
  }
}
