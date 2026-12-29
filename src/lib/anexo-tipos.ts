// Regras dos anexos, iguais no navegador e no servidor.
export const MAX_ANEXO = 4 * 1024 * 1024; // a Vercel recusa corpo acima de 4,5 MB
export const ACEITA_ANEXO = "application/pdf,image/jpeg,image/png,image/webp";

/** Tipo pelo começo do arquivo (o nome e o tipo informado podem mentir). Null = não aceito. */
export function tipoReal(b: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | null {
  const texto = (de: number, ate: number) => String.fromCharCode(...b.subarray(de, ate));
  if (texto(0, 5) === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && texto(1, 4) === "PNG") return "image/png";
  if (texto(0, 4) === "RIFF" && texto(8, 12) === "WEBP") return "image/webp";
  return null;
}
