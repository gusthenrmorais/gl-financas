import type { Metadata, Viewport } from "next";
import { Maven_Pro, Noto_Sans } from "next/font/google";
import "./globals.css";

const maven = Maven_Pro({ variable: "--font-maven", subsets: ["latin"], weight: ["400", "500", "700", "900"] });
const noto = Noto_Sans({ variable: "--font-noto", subsets: ["latin"], weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: "GL Finanças",
  description: "Controle financeiro da casa",
  applicationName: "GL Finanças",
  // iPhone: "Adicionar à Tela de Início" abre em tela cheia, com nome e ícone próprios
  appleWebApp: { capable: true, title: "GL Finanças", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1, // sem zoom ao tocar nos campos no iPhone
  viewportFit: "cover", // usa a área do entalhe; o layout respeita safe-area
  themeColor: "#EDF3FB",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${maven.variable} ${noto.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
