import { describe, expect, it } from "vitest";
import { tipoReal } from "./anexo-tipos";

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

describe("tipo real do anexo", () => {
  it("reconhece PDF e fotos pelo conteúdo", () => {
    expect(tipoReal(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(tipoReal(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
    expect(tipoReal(bytes("\x89PNG\r\n"))).toBe("image/png");
    expect(tipoReal(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });
  it("recusa página, SVG e vazio", () => {
    expect(tipoReal(bytes("<html><script>"))).toBeNull();
    expect(tipoReal(bytes("<svg onload="))).toBeNull();
    expect(tipoReal(new Uint8Array())).toBeNull();
  });
});
