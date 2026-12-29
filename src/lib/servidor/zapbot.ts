// WhatsApp pelo Zapbot (mesmas rotas do Z-API: /instances/{id}/token/{token}/*, header Client-Token).
// A conexão (instância) é criada no painel do Zapbot; aqui só usamos id, token e Client-Token dela.
const base = () => (process.env.ZAPBOT_API_URL || "https://api.zapbot.online").replace(/\/+$/, "");

export const zapbotLigado = () => Boolean(process.env.ZAPBOT_INSTANCE_ID && process.env.ZAPBOT_INSTANCE_TOKEN);

/* eslint-disable @typescript-eslint/no-explicit-any */
async function chamar(metodo: string, rota: string, corpo?: unknown): Promise<any> {
  if (!zapbotLigado()) throw new Error("Falta ZAPBOT_INSTANCE_ID / ZAPBOT_INSTANCE_TOKEN no servidor");
  const url = `${base()}/instances/${process.env.ZAPBOT_INSTANCE_ID}/token/${process.env.ZAPBOT_INSTANCE_TOKEN}/${rota}`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.ZAPBOT_CLIENT_TOKEN) headers["Client-Token"] = process.env.ZAPBOT_CLIENT_TOKEN;
  for (let tentativa = 0; ; tentativa++) {
    let r: Response;
    try {
      r = await fetch(url, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo), signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      throw new Error(String((e as Error).message).replace(/\/token\/[^/\s)]+/g, "/token/***")); // nunca logar o token
    }
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && tentativa < 3) { await new Promise((ok) => setTimeout(ok, 1000 * 2 ** tentativa)); continue; }
    if (!r.ok) throw new Error(`Zapbot ${rota}: HTTP ${r.status} ${j.error ?? ""}`.trim());
    return j;
  }
}

/** Manda texto num grupo (120363…@g.us) ou número. Devolve o id da mensagem. */
export async function enviarTexto(para: string, texto: string): Promise<string | null> {
  const j = await chamar("POST", "send-text", { phone: para, message: texto });
  return j.messageId ?? j.id ?? null;
}

export const statusConexao = (): Promise<{ connected: boolean; phone?: string; error?: string }> => chamar("GET", "status");

/** Aponta o webhook da conexão pra cá, recebendo mensagens de grupo. */
export const ligarWebhook = (url: string) =>
  chamar("PUT", "update-every-webhooks", { value: url, notifySentByMe: false, notifyGroupMessages: true });

export interface MsgGrupo { grupo: string; remetente: string; nome: string; texto: string; id: string | null; respondeA: string | null }

/** Mensagem de texto escrita num grupo (null para o resto: 1:1, status, mídia sem legenda, o próprio robô). */
export function lerMensagemDeGrupo(body: any): MsgGrupo | null {
  if (!body || body.type !== "ReceivedCallback" || body.isGroup !== true || body.fromMe === true) return null;
  const g = String(body.phone ?? "").trim().toLowerCase().replace(/@g\.us$/, "").replace(/-group$/, "");
  if (!/^\d{6,30}(-\d{6,15})?$/.test(g)) return null;
  const legenda = body.image?.caption ?? body.video?.caption ?? body.document?.caption;
  const texto = typeof body.text?.message === "string" ? body.text.message : typeof legenda === "string" ? legenda : "";
  if (!texto.trim()) return null;
  return {
    grupo: `${g}@g.us`,
    remetente: String(body.participantPhone ?? "").replace(/\D/g, ""),
    nome: typeof body.senderName === "string" ? body.senderName.trim().slice(0, 60) : "",
    texto: texto.slice(0, 500),
    id: body.messageId ?? null,
    respondeA: typeof body.referenceMessageId === "string" ? body.referenceMessageId : null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
