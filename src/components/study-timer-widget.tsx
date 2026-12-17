"use client";

import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Save } from "lucide-react";
import type { BlockCode } from "@/types/database";

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function StudyTimerWidget({
  blockCode,
  plannedMinutes,
  rescueMode,
  isSaving,
  feedback,
  onSaveSession,
}: {
  blockCode: BlockCode;
  plannedMinutes: number;
  rescueMode: boolean;
  isSaving: boolean;
  feedback: { type: "error" | "success"; text: string } | null;
  onSaveSession: (actualMinutes: number, notes: string) => Promise<boolean>;
}) {
  const [accumulatedSeconds, setAccumulatedSeconds] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [manualMinutesOverride, setManualMinutesOverride] = useState("");
  const [sessionNotes, setSessionNotes] = useState("");

  const isRunning = startedAtMs !== null;
  const elapsedSeconds =
    accumulatedSeconds +
    (startedAtMs !== null
      ? Math.max(0, Math.floor((nowTickMs - startedAtMs) / 1000))
      : 0);

  // Restaura estado do timer para o bloco atual (protege contra F5 acidental)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`aprovaia_timer_${blockCode}`);
      if (!saved) {
        setAccumulatedSeconds(0);
        setStartedAtMs(null);
        return;
      }
      const parsed = JSON.parse(saved) as {
        accumulatedSeconds?: number;
        startedAtMs?: number | null;
      };
      setAccumulatedSeconds(
        typeof parsed.accumulatedSeconds === "number"
          ? parsed.accumulatedSeconds
          : 0
      );
      setStartedAtMs(
        typeof parsed.startedAtMs === "number" ? parsed.startedAtMs : null
      );
      setNowTickMs(Date.now());
    } catch {
      // ignora erro de storage
    }
  }, [blockCode]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `aprovaia_timer_${blockCode}`,
        JSON.stringify({ accumulatedSeconds, startedAtMs })
      );
      if (startedAtMs !== null) {
        localStorage.setItem(
          "aprovaia_active_timer",
          JSON.stringify({
            blockCode,
            accumulatedSeconds,
            startedAtMs,
            plannedMinutes,
          })
        );
      } else {
        const curRaw = localStorage.getItem("aprovaia_active_timer");
        if (curRaw) {
          const cur = JSON.parse(curRaw) as { blockCode?: string };
          if (cur.blockCode === blockCode) {
            localStorage.removeItem("aprovaia_active_timer");
          }
        }
      }
      window.dispatchEvent(new Event("aprovaia:timer-change"));
    } catch {
      // ignora erro de storage
    }
  }, [blockCode, accumulatedSeconds, startedAtMs, plannedMinutes]);

  // Tick isolado neste componente — zero re-render na tela Hoje inteira!
  useEffect(() => {
    if (startedAtMs === null) return;
    setNowTickMs(Date.now());
    const interval = setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [startedAtMs]);

  const remainingSeconds = Math.max(0, plannedMinutes * 60 - elapsedSeconds);
  const pct = Math.min(
    100,
    Math.round((elapsedSeconds / Math.max(1, plannedMinutes * 60)) * 100)
  );

  function toggleTimer() {
    if (startedAtMs !== null) {
      const gained = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
      setAccumulatedSeconds((prev) => prev + gained);
      setStartedAtMs(null);
    } else {
      const now = Date.now();
      setNowTickMs(now);
      setStartedAtMs(now);
    }
  }

  function resetTimer() {
    setStartedAtMs(null);
    setAccumulatedSeconds(0);
  }

  async function handleSave() {
    let totalSec = elapsedSeconds;
    if (startedAtMs !== null) {
      const gained = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
      totalSec = accumulatedSeconds + gained;
      setAccumulatedSeconds(totalSec);
      setStartedAtMs(null);
    }

    const computedMinutes = manualMinutesOverride
      ? Number(manualMinutesOverride)
      : Math.max(1, Math.round(totalSec / 60));

    const ok = await onSaveSession(computedMinutes, sessionNotes);
    if (ok) {
      resetTimer();
      setManualMinutesOverride("");
      setSessionNotes("");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E7E3DA] bg-[#FAF8F4] px-6 py-8 text-center">
        <div className="mx-auto mb-5 max-w-xs">
          <div className="h-1.5 overflow-hidden rounded-full bg-[#E7E3DA]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                rescueMode ? "bg-amber-600" : "bg-emerald-700"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <p className="font-mono tabular-nums text-5xl font-semibold tracking-tight text-[#1F1D1A] md:text-6xl">
          {formatClock(remainingSeconds)}
        </p>
        <p className="mt-2.5 text-xs text-[#6B655C]">
          Tempo líquido decorrido:{" "}
          <strong className="font-mono tabular-nums text-emerald-800">
            {formatClock(elapsedSeconds)}
          </strong>
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={toggleTimer}
            className={`inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-semibold shadow-xs transition-all ${
              isRunning
                ? "bg-amber-600 text-white hover:bg-amber-700"
                : "bg-emerald-800 text-white hover:bg-emerald-900"
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="h-4 w-4" />
                <span>Pausar Foco</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>{elapsedSeconds > 0 ? "Retomar Foco" : "Iniciar Bloco"}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={resetTimer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E0D6] bg-white px-4 py-2.5 text-xs font-medium text-[#57524A] hover:bg-[#F1EEE7]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Zerar</span>
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <input
          type="number"
          min="1"
          max="600"
          value={manualMinutesOverride}
          onChange={(e) => setManualMinutesOverride(e.target.value)}
          placeholder={`Minutos (auto: ${Math.max(1, Math.round(elapsedSeconds / 60))}m)`}
          className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400"
        />
        <input
          type="text"
          value={sessionNotes}
          onChange={(e) => setSessionNotes(e.target.value)}
          placeholder="Nota curta da sessão (opcional)"
          className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 md:col-span-2"
        />
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            feedback.type === "error"
              ? "border border-rose-200 bg-rose-50/90 text-rose-900"
              : "border border-emerald-200 bg-emerald-50/90 text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <button
        type="button"
        disabled={isSaving}
        onClick={handleSave}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-stone-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
      >
        <Save className="h-4 w-4" />
        <span>
          {isSaving ? "Salvando..." : "Encerrar e Registrar Tempo Líquido"}
        </span>
      </button>
    </div>
  );
}
