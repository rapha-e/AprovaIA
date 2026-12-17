"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame } from "lucide-react";

interface ActiveTimerState {
  blockCode: string;
  accumulatedSeconds: number;
  startedAtMs: number;
  plannedMinutes: number;
}

const BLOCK_SHORT: Record<string, string> = {
  A_ESPECIFICO: "Bloco A",
  B_BASICO_JURIDICO: "Bloco B",
  C_REVISAO_ERROS: "Bloco C",
  RESGATE: "Resgate",
};

function readActiveTimer(): ActiveTimerState | null {
  try {
    const raw = localStorage.getItem("aprovaia_active_timer");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveTimerState>;
    if (typeof parsed.startedAtMs !== "number") return null;
    return {
      blockCode: String(parsed.blockCode ?? "A_ESPECIFICO"),
      accumulatedSeconds: Number(parsed.accumulatedSeconds ?? 0),
      startedAtMs: parsed.startedAtMs,
      plannedMinutes: Number(parsed.plannedMinutes ?? 60),
    };
  } catch {
    return null;
  }
}

function formatMinSec(sec: number): string {
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function GlobalTimerPill({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  const [timer, setTimer] = useState<ActiveTimerState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const sync = () => {
      setTimer(readActiveTimer());
      setNowMs(Date.now());
    };
    sync();
    window.addEventListener("aprovaia:timer-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("aprovaia:timer-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timer]);

  // Na tela /hoje o cronômetro completo já está visível
  if (!timer || pathname === "/hoje") return null;

  const elapsed =
    timer.accumulatedSeconds +
    Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000));
  const label = BLOCK_SHORT[timer.blockCode] ?? "Foco";

  if (compact) {
    return (
      <Link
        href="/hoje"
        title="Cronômetro em andamento — voltar para /hoje"
        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-white shadow-xs"
      >
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
        <span>{formatMinSec(elapsed)}</span>
      </Link>
    );
  }

  return (
    <Link
      href="/hoje"
      className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950 shadow-xs transition hover:bg-emerald-100/80"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-700" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold leading-tight">
            {label} em foco
          </p>
          <p className="font-mono text-[11px] font-semibold text-emerald-800">
            {formatMinSec(elapsed)} decorridos
          </p>
        </div>
      </div>
      <Flame className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
    </Link>
  );
}
