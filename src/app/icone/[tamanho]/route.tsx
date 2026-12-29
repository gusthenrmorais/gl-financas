// Ícones do manifest (192 e 512).
import { ImageResponse } from "next/og";
import { DesenhoIcone } from "@/lib/desenho-icone";

export function generateStaticParams() {
  return [{ tamanho: "192" }, { tamanho: "512" }];
}

export async function GET(_: Request, { params }: { params: Promise<{ tamanho: string }> }) {
  const t = (await params).tamanho === "192" ? 192 : 512;
  return new ImageResponse(<DesenhoIcone tamanho={t} />, { width: t, height: t });
}
