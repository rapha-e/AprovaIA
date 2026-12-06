import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AprovaIA — Mentoria Adaptativa para Concursos",
  description:
    "Sistema operacional de estudos com regra 50/30/20, DNA da banca, micro-baterias de validação e caderno de erros espaçado 24h/7d/30d.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
