"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Save, Sparkles } from "lucide-react";
import { saveWeeklyCycleAction } from "@/app/(app)/onboarding/actions";
import {
  generateDefaultWeeklyCycle,
  WEEKDAY_META,
} from "@/lib/mentor-engine";
import type { SyllabusTopic, WeeklyCycleConfig } from "@/types/database";

export function WeeklyCycleEditor({
  planId,
  initialCycle,
  topics,
  onSaved,
}: {
  planId: string;
  initialCycle?: WeeklyCycleConfig | null;
  topics: Pick<SyllabusTopic, "area" | "discipline">[];
  onSaved?: (cycle: WeeklyCycleConfig) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [cycle, setCycle] = useState<WeeklyCycleConfig>(() => {
    if (initialCycle && Object.keys(initialCycle).length > 0) {
      return initialCycle;
    }
    return generateDefaultWeeklyCycle(topics);
  });

  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const disciplines = Array.from(new Set(topics.map((t) => t.discipline))).sort(
    (a, b) => a.localeCompare(b)
  );

  function updateDay(
    dayKey: string,
    patch: Partial<WeeklyCycleConfig[string]>
  ) {
    setCycle((prev) => ({
      ...prev,
      [dayKey]: {
        blockA_discipline: prev[dayKey]?.blockA_discipline ?? "",
        blockB_discipline: prev[dayKey]?.blockB_discipline ?? "",
        focus_note: prev[dayKey]?.focus_note ?? "",
        is_simulado_day: prev[dayKey]?.is_simulado_day ?? false,
        ...patch,
      },
    }));
  }

  function handleAutoFill() {
    setCycle(generateDefaultWeeklyCycle(topics));
    setFeedback({
      type: "success",
      text: "Grade rotativa Seg–Dom gerada com base nas disciplinas do seu edital! Clique em Salvar.",
    });
  }

  function handleSave() {
    setFeedback(null);
    startTransition(async () => {
      const res = await saveWeeklyCycleAction(planId, cycle);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({
        type: "success",
        text: "Ciclo Semanal salvo! A Tela Hoje agora seleciona automaticamente a disciplina do dia.",
      });
      onSaved?.(cycle);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#E7E3DA] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E3DA] pb-3.5">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-emerald-700" />
          <div>
            <h3 className="text-sm font-bold text-[#1F1D1A]">
              Ciclo Semanal Rotativo (Segunda a Domingo)
            </h3>
            <p className="text-[11px] text-[#6B655C]">
              Defina qual disciplina entra no Bloco A e Bloco B em cada dia da
              semana.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAutoFill}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#1F1D1A] hover:bg-[#F1EEE7]"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
          <span>Gerar Grade Automática</span>
        </button>
      </div>

      <datalist id="weekly-disciplines-list">
        {disciplines.map((d) => (
          <option key={d} value={d} />
        ))}
        <option value="Simulado Integrado (60–80 itens)" />
        <option value="Autópsia de Erros & Rebalanceamento" />
      </datalist>

      <div className="space-y-2.5">
        {WEEKDAY_META.map((day) => {
          const item = cycle[day.key] ?? {
            blockA_discipline: "",
            blockB_discipline: "",
            focus_note: "",
            is_simulado_day: day.key === "0",
          };
          return (
            <div
              key={day.key}
              className="grid items-center gap-2 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-3 md:grid-cols-12"
            >
              <div className="flex items-center justify-between md:col-span-2 md:block">
                <span className="text-xs font-bold text-[#1F1D1A]">
                  {day.full}
                </span>
                <label className="mt-1 flex items-center gap-1.5 text-[10px] text-[#6B655C]">
                  <input
                    type="checkbox"
                    checked={Boolean(item.is_simulado_day)}
                    onChange={(e) =>
                      updateDay(day.key, { is_simulado_day: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-emerald-700"
                  />
                  <span>Dia de Simulado</span>
                </label>
              </div>

              <div className="md:col-span-4">
                <input
                  type="text"
                  list="weekly-disciplines-list"
                  value={item.blockA_discipline}
                  onChange={(e) =>
                    updateDay(day.key, { blockA_discipline: e.target.value })
                  }
                  placeholder="Bloco A (50% · Específico)"
                  className="w-full rounded-lg border border-[#E5E0D6] bg-white px-2.5 py-1.5 text-xs text-[#1F1D1A]"
                />
              </div>

              <div className="md:col-span-3">
                <input
                  type="text"
                  list="weekly-disciplines-list"
                  value={item.blockB_discipline}
                  onChange={(e) =>
                    updateDay(day.key, { blockB_discipline: e.target.value })
                  }
                  placeholder="Bloco B (30% · Básico/Jurídico)"
                  className="w-full rounded-lg border border-[#E5E0D6] bg-white px-2.5 py-1.5 text-xs text-[#1F1D1A]"
                />
              </div>

              <div className="md:col-span-3">
                <input
                  type="text"
                  value={item.focus_note ?? ""}
                  onChange={(e) =>
                    updateDay(day.key, { focus_note: e.target.value })
                  }
                  placeholder="Nota / foco do dia"
                  className="w-full rounded-lg border border-[#E5E0D6] bg-white px-2.5 py-1.5 text-xs text-[#6B655C]"
                />
              </div>
            </div>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            feedback.type === "error"
              ? "border border-rose-200 bg-rose-50 text-rose-900"
              : "border border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={isPending}
          onClick={handleSave}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{isPending ? "Salvando..." : "Salvar Ciclo Semanal"}</span>
        </button>
      </div>
    </div>
  );
}
