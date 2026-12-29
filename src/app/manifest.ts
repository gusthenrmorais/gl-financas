import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GL Finanças",
    short_name: "GL Finanças",
    description: "Controle financeiro da casa",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#EDF3FB",
    theme_color: "#EDF3FB",
    lang: "pt-BR",
    icons: [
      { src: "/icone/192", sizes: "192x192", type: "image/png" },
      { src: "/icone/512", sizes: "512x512", type: "image/png" },
      { src: "/icone/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
