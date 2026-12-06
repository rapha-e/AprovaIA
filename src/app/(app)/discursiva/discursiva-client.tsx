"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  DiscursiveDrill,
  StudyPlan,
  SyllabusTopic,
} from "@/types/database";
import { deleteDiscursiveAction, saveDiscursiveDraftAction } from "./actions";

const MAX_LINES = 30;
const TARGET_SECONDS = 45 * 60; // 45 minutos

interface EvaluationResult {
  overall_score: number;
  criteria_breakdown: {
    criterion: string;
    score: number;
    max_score: number;
    feedback: string;
  }[];
  grammar_deduction_notes: string;
  improvement_actions: string[];
}

function estimateHandwrittenLines(text: string): number {
  if (!text.trim()) return 0;
  return text.split(/\r?\n/).reduce((acc, paragraph) => {
    const len = paragraph.trim().length;
    if (len === 0) return acc + 1;
    return acc + Math.max(1, Math.ceil(len / 85));
  }, 0);
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function DiscursivaClient({
  activePlan,
  topics,
  drills,
  initialTopicId,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  drills: DiscursiveDrill[];
  initialTopicId?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [selectedTopicId, setSelectedTopicId] = useState(
    initialTopicId && topics.some((t) => t.id === initialTopicId)
      ? initialTopicId
      : topics.find((t) => t.is_cross_domain_bridge)?.id ?? topics[0]?.id ?? ""
  );
  const [customTheme, setCustomTheme] = useState("");
  const [generating, setGenerating] = useState(false);

  const [activeDrill, setActiveDrill] = useState<DiscursiveDrill | null>(
    drills[0] ?? null
  );
  const [responseText, setResponseText] = useState(
    drills[0]?.user_response ?? ""
  );
  const [selfScoreInput, setSelfScoreInput] = useState(
    drills[0]?.self_score !== null && drills[0]?.self_score !== undefined
      ? String(drills[0].self_score)
      : ""
  );
  const [showMirror, setShowMirror] = useState(false);

  // Cronômetro 45 min
  const [elapsedSeconds, setElapsedSeconds] = useState(
    drills[0]?.duration_seconds ?? 0
  );
  const [isRunning, setIsRunning] = useState(false);

  // Avaliação IA Tier 3
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const lineCount = useMemo(
    () => estimateHandwrittenLines(responseText),
    [responseText]
  );
  const remainingSeconds = Math.max(0, TARGET_SECONDS - elapsedSeconds);
  const overLimit = lineCount > MAX_LINES;

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs p-8 text-center">
        <PenTool className="mx-auto h-8 w-8 text-emerald-700" />
        <h1 className="mt-3 text-lg font-bold text-stone-900">
          Nenhum plano ativo configurado
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Configure seu concurso no Onboarding para treinar discursivas de 30
          linhas.
        </p>
        <Link
          href="/onboarding"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white"
        >
          <Sparkles className="h-4 w-4" />
          <span>Ir para Onboarding</span>
        </Link>
      </div>
    );
  }

  function selectDrill(drill: DiscursiveDrill) {
    setActiveDrill(drill);
    setResponseText(drill.user_response ?? "");
    setSelfScoreInput(
      drill.self_score !== null ? String(drill.self_score) : ""
    );
    setElapsedSeconds(drill.duration_seconds ?? 0);
    setIsRunning(false);
    setShowMirror(false);
    setEvaluation(null);
    setFeedback(null);
  }

  async function handleGenerateCase() {
    if (!activePlan) return;
    setGenerating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/ai/generate-discursive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_case",
          planId: activePlan.id,
          topicId: selectedTopicId || null,
          customTheme: customTheme.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao gerar caso.");

      if (data.drill) {
        selectDrill(data.drill as DiscursiveDrill);
        setFeedback({
          type: "success",
          text: `Novo caso gerado (${data.modelTier}). Aperte "Iniciar 45 min" e responda em até 30 linhas!`,
        });
        router.refresh();
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao gerar proposta.",
      });
    } finally {
      setGenerating(false);
    }
  }

  function handleSaveDraft() {
    if (!activeDrill) return;
    setIsRunning(false);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveDiscursiveDraftAction({
        drillId: activeDrill.id,
        userResponse: responseText,
        lineCount,
        durationSeconds: elapsedSeconds,
        selfScore: selfScoreInput ? Number(selfScoreInput) : null,
      });

      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      setFeedback({
        type: "success",
        text: "Rascunho e tempo salvos no Supabase!",
      });
      router.refresh();
    });
  }

  async function handleEvaluateWithAi() {
    if (!activePlan || !activeDrill) return;
    setIsRunning(false);
    setEvaluating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/ai/generate-discursive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "evaluate_response",
          planId: activePlan.id,
          drillId: activeDrill.id,
          userResponse: responseText,
          lineCount: Math.max(1, lineCount),
          durationSeconds: elapsedSeconds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro na avaliação IA.");

      if (data.evaluation) {
        const evalData = data.evaluation as EvaluationResult;
        setEvaluation(evalData);
        setSelfScoreInput(String(evalData.overall_score));
        setShowMirror(true);
        setFeedback({
          type: "success",
          text: `Avaliação concluída via ${data.modelTier}: Nota ${evalData.overall_score}/100.`,
        });
        router.refresh();
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Falha ao avaliar texto.",
      });
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-500/25">
            <PenTool className="h-3.5 w-3.5" />
            45 min · Máx. 30 linhas · Espelho {activePlan.banca_name} (Tier 3)
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Arena Discursiva & Estudo de Caso
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Treino quinzenal sem introdução filosófica: responda diretamente aos
            quesitos (a), (b) e (c) usando terminologia técnica e jurídica exata.
          </p>
        </div>
      </div>

      {/* Gerador de Novo Caso */}
      <div className="grid gap-3 rounded-2xl border border-stone-200 bg-white shadow-xs p-4 md:grid-cols-12">
        <select
          value={selectedTopicId}
          onChange={(e) => setSelectedTopicId(e.target.value)}
          className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900 md:col-span-5"
        >
          <option value="">Tema livre (preencher ao lado)</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              [{t.discipline}] {t.topic}
              {t.is_cross_domain_bridge ? " [PONTE]" : ""}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={customTheme}
          onChange={(e) => setCustomTheme(e.target.value)}
          placeholder="Ou digite um tema específico (opcional)"
          className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900 md:col-span-4"
        />
        <button
          type="button"
          disabled={generating}
          onClick={handleGenerateCase}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 md:col-span-3"
        >
          <Sparkles className="h-4 w-4" />
          <span>{generating ? "Gerando..." : "Gerar Novo Caso (Tier 3)"}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            feedback.type === "error"
              ? "border border-rose-500/30 bg-rose-500/10 text-rose-900"
              : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Arena Principal + Histórico */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {!activeDrill ? (
            <div className="rounded-2xl border border-dashed border-stone-200 p-10 text-center text-sm text-stone-500">
              Clique em <strong>Gerar Novo Caso (Tier 3)</strong> acima para
              iniciar seu treino discursivo de 30 linhas.
            </div>
          ) : (
            <>
              {/* Enunciado + Timer 45 min */}
              <div className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-xs p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
                  <h2 className="text-base font-bold text-stone-900">
                    {activeDrill.prompt_title}
                  </h2>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF9F6] px-3 py-1.5 font-mono text-sm font-bold text-amber-800 ring-1 ring-stone-200">
                      <Clock className="h-3.5 w-3.5" />
                      {formatTimer(remainingSeconds)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsRunning((r) => !r)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      {isRunning ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>Iniciar</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      title="Zerar cronômetro"
                      onClick={() => {
                        setIsRunning(false);
                        setElapsedSeconds(0);
                      }}
                      className="rounded-lg border border-stone-200 bg-[#FAF9F6] p-1.5 text-stone-600 hover:text-stone-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="whitespace-pre-line text-sm leading-relaxed text-stone-800">
                  {activeDrill.case_prompt}
                </p>
              </div>

              {/* Editor 30 Linhas */}
              <div className="space-y-3 rounded-2xl border border-stone-200 bg-white shadow-xs p-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-700">
                    Folha de Resposta Definitiva
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono font-bold ${
                      overLimit
                        ? "bg-rose-500/20 text-rose-800 ring-1 ring-rose-500/40"
                        : "bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/30"
                    }`}
                  >
                    {lineCount} / {MAX_LINES} linhas estimadas
                  </span>
                </div>

                {overLimit && (
                  <p className="flex items-center gap-1.5 text-xs text-rose-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>
                      Atenção: seu texto ultrapassou o limite oficial de 30
                      linhas! Enxugue para não ter corte de avaliação.
                    </span>
                  </p>
                )}

                <textarea
                  rows={14}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Responda diretamente na ordem dos quesitos (a), (b) e (c)..."
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] p-4 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMirror((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-sky-800 hover:bg-[#F5F3EE]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>
                        {showMirror ? "Ocultar Espelho" : "Revelar Espelho"}
                      </span>
                    </button>

                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={selfScoreInput}
                      onChange={(e) => setSelfScoreInput(e.target.value)}
                      placeholder="Nota (0–100)"
                      className="w-28 rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-2 text-xs text-stone-900"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleSaveDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-[#F5F3EE] px-3.5 py-2 text-xs font-semibold text-stone-900 hover:bg-stone-200 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Salvar Rascunho</span>
                    </button>

                    <button
                      type="button"
                      disabled={evaluating || responseText.trim().length < 30}
                      onClick={handleEvaluateWithAi}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Award className="h-4 w-4" />
                      <span>
                        {evaluating
                          ? "Avaliando..."
                          : "Corrigir no Espelho (Tier 3)"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Espelho Oficial */}
              {showMirror && (
                <div className="space-y-2 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sky-800">
                    Espelho de Correção Objetivo
                  </h3>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-stone-800">
                    {activeDrill.mirror_criteria}
                  </p>
                </div>
              )}

              {/* Resultado da Avaliação IA */}
              {evaluation && (
                <div className="space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-emerald-800">
                      Relatório de Correção (Espelho {activePlan.banca_name})
                    </h3>
                    <span className="rounded-lg bg-emerald-500/20 px-3 py-1 font-mono text-base font-bold text-emerald-900">
                      {evaluation.overall_score} / 100
                    </span>
                  </div>

                  <div className="space-y-2">
                    {evaluation.criteria_breakdown.map((c) => (
                      <div
                        key={c.criterion}
                        className="rounded-lg bg-[#F5F3EE] p-3 text-xs ring-1 ring-stone-200"
                      >
                        <div className="flex items-center justify-between font-semibold text-stone-900">
                          <span>{c.criterion}</span>
                          <span className="font-mono text-emerald-800">
                            {c.score} / {c.max_score}
                          </span>
                        </div>
                        <p className="mt-1 text-stone-600">{c.feedback}</p>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-amber-900">
                    <strong>Descontos Gramaticais:</strong>{" "}
                    {evaluation.grammar_deduction_notes}
                  </p>

                  {evaluation.improvement_actions.length > 0 && (
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-stone-800">
                        Ações para a próxima discursiva:
                      </p>
                      <ul className="space-y-1 text-stone-700">
                        {evaluation.improvement_actions.map((act) => (
                          <li key={act} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            <span>{act}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Histórico de Discursivas */}
        <aside className="space-y-3 rounded-2xl border border-stone-200 bg-white shadow-xs p-5 lg:col-span-4">
          <h3 className="text-sm font-semibold text-stone-900">
            Histórico de Casos ({drills.length})
          </h3>
          {drills.length === 0 ? (
            <p className="text-xs text-stone-500">
              Nenhum estudo de caso gerado ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {drills.map((d) => (
                <div
                  key={d.id}
                  className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs transition-colors ${
                    activeDrill?.id === d.id
                      ? "border-amber-500/40 bg-amber-500/10"
                      : "border-stone-200 bg-[#F5F3EE] hover:border-stone-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectDrill(d)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate font-semibold text-stone-900">
                      {d.prompt_title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-600">
                      {d.line_count} linhas ·{" "}
                      {d.self_score !== null ? `Nota ${d.self_score}` : "Sem nota"}
                    </p>
                  </button>
                  <button
                    type="button"
                    title="Excluir caso"
                    disabled={isPending}
                    onClick={() => {
                      startTransition(async () => {
                        await deleteDiscursiveAction(d.id);
                        if (activeDrill?.id === d.id) setActiveDrill(null);
                        router.refresh();
                      });
                    }}
                    className="rounded p-1 text-stone-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
