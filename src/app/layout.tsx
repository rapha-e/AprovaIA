import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-dm-sans",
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
    <html lang="pt-BR" className={dmSans.variable}>
      <body className="min-h-screen bg-[#FAF9F6] font-sans text-stone-900 antialiased selection:bg-emerald-200/70 selection:text-emerald-950">
        {children}
      </body>
    </html>
  );
}
