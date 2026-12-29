// Cliente da API do Pluggy (Open Finance / MeuPluggy). Docs: docs.pluggy.ai (lidas em 03/12/2026).
// A chave (apiKey) vale 2 h: guardamos em memória e renovamos 5 min antes.
const API = "https://api.pluggy.ai";
let chave: { valor: string; ate: number } | null = null;

/* eslint-disable @typescript-eslint/no-explicit-any */
async function apiKey(): Promise<string> {
  if (chave && chave.ate > Date.now()) return chave.valor;
  const clientId = process.env.PLUGGY_CLIENT_ID, clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Falta PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET no servidor");
  const r = await fetch(`${API}/auth`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId, clientSecret }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.apiKey) throw new Error(`Pluggy recusou o login (HTTP ${r.status})`);
  chave = { valor: j.apiKey, ate: Date.now() + 115 * 60_000 };
  return chave.valor;
}

async function chamar(caminho: string, init: RequestInit = {}): Promise<any> {
  for (let tentativa = 0; ; tentativa++) {
    const r = await fetch(`${API}${caminho}`, {
      ...init,
      headers: { "Content-Type": "application/json", "X-API-KEY": await apiKey(), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(25_000),
    });
    if (r.status === 401 && tentativa === 0) { chave = null; continue; }
    if (r.status === 429 && tentativa < 3) { await new Promise((ok) => setTimeout(ok, 1500 * (tentativa + 1))); continue; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Pluggy ${caminho.split("?")[0]}: HTTP ${r.status} ${j.message ?? ""}`.trim());
    return j;
  }
}

export const pluggyLigado = () => Boolean(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET);

export async function tokenDeConexao(opcoes: { webhookUrl?: string; clientUserId?: string; itemId?: string }): Promise<string> {
  const j = await chamar("/connect_token", {
    method: "POST",
    body: JSON.stringify({ ...(opcoes.itemId ? { itemId: opcoes.itemId } : {}), options: { webhookUrl: opcoes.webhookUrl, clientUserId: opcoes.clientUserId, avoidDuplicates: true } }),
  });
  return j.accessToken;
}

export const item = (id: string) => chamar(`/items/${encodeURIComponent(id)}`);

export async function contas(itemId: string): Promise<any[]> {
  const j = await chamar(`/accounts?itemId=${encodeURIComponent(itemId)}&pageSize=500`);
  return j.results ?? [];
}

/** Transações criadas depois de `desde` (createdAt), todas as páginas. Sem `desde`: dos últimos `dias` (pela data). */
export async function transacoes(accountId: string, desde: string | null, dias = 60): Promise<any[]> {
  const out: any[] = [];
  let q = new URLSearchParams({ accountId });
  if (desde) q.set("createdAtFrom", desde);
  else q.set("dateFrom", new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10));
  for (let i = 0; i < 40; i++) {
    const j = await chamar(`/v2/transactions?${q}`);
    out.push(...(j.results ?? []));
    if (!j.next) break;
    const prox = String(j.next);
    q = new URLSearchParams(prox.includes("?") ? prox.split("?")[1] : prox.startsWith("after=") || prox.includes("=") ? prox : `after=${prox}`);
    if (!q.get("accountId")) q.set("accountId", accountId);
  }
  return out;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
