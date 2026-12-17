"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Compass,
  FileSearch,
  Flame,
  Headphones,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  PenTool,
  Radar,
  ShieldCheck,
  Target,
} from "lucide-react";
import { GlobalTimerPill } from "@/components/global-timer-pill";
import { createClient } from "@/lib/supabase/client";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  section: "execucao" | "estrategia" | "sistema";
  primaryMobile?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard · Visão Geral",
    shortLabel: "Início",
    icon: LayoutDashboard,
    section: "execucao",
    primaryMobile: true,
  },
  {
    href: "/hoje",
    label: "Hoje · Ciclo 50/30/20",
    shortLabel: "Hoje",
    icon: Flame,
    section: "execucao",
    primaryMobile: true,
  },
  {
    href: "/bateria",
    label: "Micro-Bateria IA",
    shortLabel: "Bateria",
    icon: Target,
    section: "execucao",
    primaryMobile: true,
  },
  {
    href: "/erros",
    label: "Erros 24h / 7d / 30d",
    shortLabel: "Erros",
    icon: AlertTriangle,
    section: "execucao",
    primaryMobile: true,
  },
  {
    href: "/estudio",
    label: "Estúdio (Mapa · Áudio)",
    shortLabel: "Estúdio",
    icon: Headphones,
    section: "execucao",
  },
  {
    href: "/edital",
    label: "Edital Verticalizado",
    shortLabel: "Edital",
    icon: BookOpen,
    section: "estrategia",
    primaryMobile: true,
  },
  {
    href: "/hacker-banca",
    label: "Hacker da Banca",
    shortLabel: "Hacker",
    icon: Radar,
    section: "estrategia",
  },
  {
    href: "/corpus",
    label: "Corpus & DNA Banca",
    shortLabel: "Corpus",
    icon: FileSearch,
    section: "estrategia",
  },
  {
    href: "/discursiva",
    label: "Arena Discursiva",
    shortLabel: "Discursiva",
    icon: PenTool,
    section: "estrategia",
  },
  {
    href: "/desempenho",
    label: "Desempenho & Tokens",
    shortLabel: "Métricas",
    icon: Activity,
    section: "sistema",
  },
  {
    href: "/onboarding",
    label: "Plano & Onboarding",
    shortLabel: "Setup",
    icon: Compass,
    section: "sistema",
  },
  {
    href: "/ajuda",
    label: "Ajuda & Tutorial",
    shortLabel: "Ajuda",
    icon: HelpCircle,
    section: "sistema",
  },
];

const SECTIONS: { id: NavItem["section"]; title: string }[] = [
  { id: "execucao", title: "Execução Diária" },
  { id: "estrategia", title: "Estratégia & Banca" },
  { id: "sistema", title: "Evolução & Plano" },
];

export function AppShell({
  children,
  supabaseReady = false,
  userEmail,
}: {
  children: React.ReactNode;
  supabaseReady?: boolean;
  userEmail?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const initial = userEmail ? userEmail.charAt(0).toUpperCase() : "A";

  async function handleSignOut() {
    if (!supabaseReady) {
      router.push("/login");
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1F1D1A] md:flex">
      {/* Sidebar Desktop Editorial */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[268px] md:shrink-0 md:flex-col md:border-r md:border-[#E7E3DA] md:bg-[#F1EEE7] md:px-4 md:py-6">
        {/* Marca */}
        <Link href="/" className="mb-7 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm ring-1 ring-emerald-900/10">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[15px] font-bold italic leading-tight tracking-tight text-[#1F1D1A]">
              AprovaIA
            </p>
            <p className="text-[11px] font-medium text-[#6B655C]">
              Mentoria de Alto Foco
            </p>
          </div>
        </Link>

        {/* Indicador global do cronômetro rodando */}
        <GlobalTimerPill />

        {/* Navegação Agrupada */}
        <nav className="flex-1 space-y-6 overflow-y-auto pr-1">
          {SECTIONS.map((sec) => {
            const items = NAV_ITEMS.filter((i) => i.section === sec.id);
            return (
              <div key={sec.id}>
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8377]">
                  {sec.title}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
                          active
                            ? "bg-white text-emerald-900 shadow-[0_1px_2px_rgba(31,29,26,0.06)] ring-1 ring-[#E5E0D6]"
                            : "text-[#57524A] hover:bg-white/60 hover:text-[#1F1D1A]"
                        }`}
                      >
                        {active && (
                          <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-700" />
                        )}
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? "text-emerald-700"
                              : "text-[#8A8377] group-hover:text-[#1F1D1A]"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Rodapé do Usuário */}
        <div className="mt-5 border-t border-[#E4DFD4] pt-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/80 p-2.5 ring-1 ring-[#E7E3DA]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-800/10 text-xs font-bold text-emerald-900 ring-1 ring-emerald-800/15">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#1F1D1A]">
                {userEmail ?? "Modo Local"}
              </p>
              <p className="flex items-center gap-1.5 text-[10px] text-[#6B655C]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    supabaseReady ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                />
                <span>
                  {supabaseReady ? "Nuvem sincronizada" : "Pré-Supabase"}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title={supabaseReady ? "Sair da conta" : "Ir para Login"}
              className="rounded-lg p-1.5 text-[#8A8377] hover:bg-[#F1EEE7] hover:text-[#1F1D1A]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Header Mobile + Conteúdo Principal */}
      <div className="flex min-h-screen flex-1 flex-col pb-24 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E7E3DA] bg-[#F7F5F0]/90 px-4 py-3 backdrop-blur-md md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-800 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold italic text-[#1F1D1A]">
              AprovaIA
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <GlobalTimerPill compact />
            <Link
              href="/desempenho"
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#57524A] ring-1 ring-[#E7E3DA]"
            >
              Métricas
            </Link>
            <Link
              href="/estudio"
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#57524A] ring-1 ring-[#E7E3DA]"
            >
              Estúdio
            </Link>
            <Link
              href="/hacker-banca"
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#57524A] ring-1 ring-[#E7E3DA]"
            >
              Hacker
            </Link>
            <Link
              href="/discursiva"
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#57524A] ring-1 ring-[#E7E3DA]"
            >
              Discursiva
            </Link>
            <Link
              href="/ajuda"
              title="Ajuda e Tutorial"
              className="rounded-lg bg-white px-2 py-1.5 text-[11px] font-medium text-emerald-800 ring-1 ring-[#E7E3DA]"
            >
              ?
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:px-10 md:py-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#E7E3DA] bg-white/95 px-2 py-2 backdrop-blur-md md:hidden">
        {NAV_ITEMS.filter((i) => i.primaryMobile).map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-medium ${
                active ? "text-emerald-800" : "text-[#8A8377]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
