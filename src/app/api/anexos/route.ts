// Boletos e recibos: os arquivos ficam num espaço privado do Supabase (bucket "anexos"), numa pasta por casa.
// No documento da casa vai só o caminho. Só quem é membro envia ou abre.
import { admin, ErroHttp, exigirMembro, responderErro } from "@/lib/servidor/admin";
import { MAX_ANEXO, tipoReal } from "@/lib/anexo-tipos";

export const runtime = "nodejs";

const BUCKET = "anexos";

export async function POST(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_ANEXO) throw new ErroHttp(413, "Arquivo grande demais (máximo 4 MB).");
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length) throw new ErroHttp(400, "Arquivo vazio.");
    if (bytes.length > MAX_ANEXO) throw new ErroHttp(413, "Arquivo grande demais (máximo 4 MB).");
    const tipo = tipoReal(bytes);
    if (!tipo) throw new ErroHttp(400, "Anexe um PDF ou uma foto (JPG, PNG ou WebP).");
    const caminho = `${casaId}/${crypto.randomUUID()}.${tipo.split("/")[1]}`;
    const { error } = await admin().storage.from(BUCKET).upload(caminho, bytes, { contentType: tipo });
    if (error) throw error;
    return Response.json({ caminho, tipo });
  } catch (e) {
    return responderErro(e);
  }
}

export async function GET(req: Request) {
  try {
    const { casaId } = await exigirMembro(req);
    const caminho = new URL(req.url).searchParams.get("caminho") ?? "";
    const [pasta, arquivo, ...resto] = caminho.split("/");
    if (pasta !== casaId || resto.length || !/^[0-9a-f-]{36}\.(pdf|jpeg|png|webp)$/.test(arquivo ?? "")) throw new ErroHttp(404, "Arquivo não encontrado.");
    const { data, error } = await admin().storage.from(BUCKET).download(caminho);
    if (error || !data) throw new ErroHttp(404, "Arquivo não encontrado.");
    return new Response(data, {
      headers: { "Content-Type": data.type || "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    return responderErro(e);
  }
}
