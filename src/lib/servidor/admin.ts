// Acesso do servidor ao Supabase (chave secreta: passa por cima do RLS). Só roda nas rotas /api, nunca no navegador.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cliente: SupabaseClient | null = null;
export function admin(): SupabaseClient {
  if (!cliente) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, chave = process.env.SUPABASE_SECRET_KEY;
    if (!url || !chave) throw new Error("Falta SUPABASE_SECRET_KEY no servidor");
    cliente = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return cliente;
}

export class ErroHttp extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Confere o login (Authorization: Bearer <token do Supabase>) e devolve a casa da pessoa. */
export async function exigirMembro(req: Request): Promise<{ userId: string; casaId: string; email: string }> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new ErroHttp(401, "Entre de novo no app.");
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) throw new ErroHttp(401, "Entre de novo no app.");
  const { data: m } = await admin().from("membros").select("casa_id").eq("user_id", data.user.id).limit(1).maybeSingle();
  if (!m) throw new ErroHttp(403, "Sem acesso a esta casa.");
  return { userId: data.user.id, casaId: m.casa_id, email: data.user.email ?? "" };
}

export function responderErro(e: unknown) {
  const status = e instanceof ErroHttp ? e.status : 500;
  if (status === 500) console.error(e);
  return Response.json({ erro: e instanceof Error ? e.message : "Erro" }, { status });
}

/** Compara segredos sem vazar o tamanho/tempo. */
export function segredoConfere(recebido: string | null | undefined, esperado: string | undefined): boolean {
  if (!recebido || !esperado || recebido.length !== esperado.length) return false;
  let d = 0;
  for (let i = 0; i < esperado.length; i++) d |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  return d === 0;
}
