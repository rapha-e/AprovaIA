import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AprovaIA — Mentoria Adaptativa para Concursos",
    short_name: "AprovaIA",
    description:
      "Sistema operacional de estudos 50/30/20, DNA da banca, micro-baterias, áudio-resumos e caderno de erros 24h/7d/30d.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F5F0",
    theme_color: "#166534",
    lang: "pt-BR",
  };
}
