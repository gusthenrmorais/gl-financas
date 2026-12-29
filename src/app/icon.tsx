import { ImageResponse } from "next/og";
import { DesenhoIcone } from "@/lib/desenho-icone";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<DesenhoIcone tamanho={64} />, size);
}
