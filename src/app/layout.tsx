import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-dm-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono-code",
  display: "swap",
});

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
    <html lang="pt-BR" className={`${dmSans.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F7F5F0] font-sans text-[#1F1D1A] antialiased selection:bg-emerald-800/15 selection:text-emerald-950">
        {children}
      </body>
    </html>
  );
}
