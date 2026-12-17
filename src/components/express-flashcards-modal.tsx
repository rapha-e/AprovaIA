"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  RotateCcw,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import type { ErrorNotebookEntry } from "@/types/database";

export function ExpressFlashcardsModal({
  entries,
  isPending,
  onReview,
  onClose,
}: {
  entries: ErrorNotebookEntry[];
  isPending: boolean;
  onReview: (errorId: string, wasCorrect: boolean) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  const current = entries[index] ?? null;

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === " " && current && !revealed) {
        e.preventDefault();
        setRevealed(true);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [current, revealed, onClose]);

  function handleAnswer(wasCorrect: boolean) {
    if (!current || isPending) return;
    onReview(current.id, wasCorrect);
    setReviewedCount((c) => c + 1);
    setRevealed(false);
    setIndex((i) => i + 1);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1D1A]/75 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#E7E3DA] bg-[#F7F5F0] shadow-2xl">
        {/* Topo */}
        <div className="flex items-center justify-between border-b border-[#E7E3DA] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-700" />
            <span className="text-xs font-bold text-[#1F1D1A]">
              Revisão Expressa · Flashcards 24h/7d/30d
            </span>
          </div>
          <div className="flex items-center gap-3">
            {current && (
              <span className="font-mono text-[11px] font-semibold text-[#6B655C]">
                {index + 1} / {entries.length}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#6B655C] hover:bg-[#F1EEE7] hover:text-[#1F1D1A]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Barra de progresso */}
        <div className="h-1.5 w-full bg-[#E7E3DA]">
          <div
            className="h-full bg-emerald-700 transition-all"
            style={{
              width: `${
                entries.length > 0
                  ? Math.min(100, Math.round((reviewedCount / entries.length) * 100))
                  : 100
              }%`,
            }}
          />
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-6">
          {!current ? (
            <div className="py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-[#1F1D1A]">
                Sessão Expressa Concluída!
              </h2>
              <p className="mt-1.5 text-xs text-[#6B655C]">
                Você revisou <strong>{reviewedCount}</strong> card(s). Cada
                acerto avançou no ciclo espaçado (24h → 7d → 30d).
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 rounded-xl bg-emerald-800 px-6 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                Voltar ao Caderno de Erros
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md bg-white px-2.5 py-1 font-semibold text-[#1F1D1A] ring-1 ring-[#E7E3DA]">
                  {current.discipline}
                </span>
                <span
                  className={`rounded-md px-2 py-1 font-mono font-semibold ${
                    current.outcome_type === "ERREI_COM_PENALIDADE"
                      ? "bg-rose-100 text-rose-900"
                      : "bg-sky-100 text-sky-900"
                  }`}
                >
                  {current.outcome_type === "ERREI_COM_PENALIDADE"
                    ? "ERREI -1"
                    : "BRANCO 0"}
                </span>
                <span className="rounded-md bg-amber-100 px-2 py-1 font-mono font-semibold text-amber-900">
                  Estágio {current.review_stage}
                </span>
              </div>

              <div className="rounded-2xl border border-[#E7E3DA] bg-white p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8377]">
                  Armadilha / Enunciado
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#1F1D1A]">
                  {current.poison_assertion}
                </p>
              </div>

              {revealed ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                      Regra de Ouro (Gabarito Comentado)
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm font-medium leading-relaxed text-emerald-950">
                      {current.golden_rule}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAnswer(false)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 py-3 text-xs font-bold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Errei (Voltar 24h)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAnswer(true)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Acertei (Avançar)</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F1D1A] py-3.5 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  <Eye className="h-4 w-4" />
                  <span>Revelar Regra de Ouro (Espaço)</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
