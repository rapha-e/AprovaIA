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
  LogOut,
  PenTool,
  ShieldCheck,
  Target,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  primaryMobile?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Hoje (50/30/20)",
    shortLabel: "Hoje",
    icon: Flame,
    primaryMobile: true,
  },
  {
    href: "/edital",
    label: "Edital Verticalizado",
    shortLabel: "Edital",
    icon: BookOpen,
    primaryMobile: true,
  },
  {
    href: "/bateria",
    label: "Micro-Bateria IA",
    shortLabel: "Bateria",
    icon: Target,
    primaryMobile: true,
  },
  {
    href: "/erros",
    label: "Erros 24h/7d/30d",
    shortLabel: "Erros",
    icon: AlertTriangle,
    primaryMobile: true,
  },
  {
    href: "/desempenho",
    label: "Desempenho & Tokens",
    shortLabel: "Métricas",
    icon: Activity,
    primaryMobile: true,
  },
  {
    href: "/corpus",
    label: "Corpus & DNA Banca",
    shortLabel: "Corpus",
    icon: FileSearch,
  },
  {
    href: "/discursiva",
    label: "Arena Discursiva",
    shortLabel: "Discursiva",
    icon: PenTool,
  },
  {
    href: "/onboarding",
    label: "Novo Plano / Setup",
    shortLabel: "Setup",
    icon: Compass,
  },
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
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900 md:flex">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-stone-200 md:bg-[#F5F3EE] md:px-4 md:py-5">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold italic tracking-tight text-stone-900">
              AprovaIA
            </p>
            <p className="text-[11px] text-stone-500">
              Mentoria Adaptativa 50/30/20
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200"
                    : "text-stone-600 hover:bg-white/70 hover:text-stone-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-stone-200 pt-4">
          <div className="mb-3 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-stone-200/80">
            <p className="font-semibold text-stone-800">
              {supabaseReady ? "Supabase Conectado" : "Modo Local (Pré-Supabase)"}
            </p>
            <p className="truncate text-stone-500">
              {userEmail ?? "Configure .env.local para Auth"}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-stone-600 transition-colors hover:bg-white hover:text-stone-900"
          >
            <LogOut className="h-4 w-4" />
            <span>{supabaseReady ? "Sair da conta" : "Ir para Login"}</span>
          </button>
        </div>
      </aside>

      {/* Header Mobile + Conteúdo */}
      <div className="flex min-h-screen flex-1 flex-col pb-20 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-stone-200 bg-[#FAF9F6]/95 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <span className="text-sm font-bold italic text-stone-900">
              AprovaIA
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/onboarding"
              className="rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 ring-1 ring-stone-200"
            >
              Setup
            </Link>
            <Link
              href="/corpus"
              className="rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 ring-1 ring-stone-200"
            >
              Corpus
            </Link>
            <Link
              href="/discursiva"
              className="rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 ring-1 ring-stone-200"
            >
              Discursiva
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-stone-200 bg-white/95 px-2 py-2 backdrop-blur md:hidden">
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
              className={`flex flex-col items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                active ? "text-emerald-700" : "text-stone-500"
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
