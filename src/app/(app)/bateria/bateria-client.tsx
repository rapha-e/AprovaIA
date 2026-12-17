"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Database,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { buildGranQuestoesUrl } from "@/lib/gran-questoes";
import type { DrillMetrics } from "@/lib/mentor-engine";
import type {
  DrillSourceType,
  GeneratedQuestion,
  QuestionDrill,
  StudyPlan,
  SyllabusTopic,
} from "@/types/database";
import { submitDrillResultsAction } from "./actions";

type AnswerChoice = string; // 'C' | 'E' | 'A'..'E' | 'BLANK'

export function BateriaClient({
  activePlan,
  topics,
  recentDrills,
  initialTopicId,
  aiMode,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  recentDrills: QuestionDrill[];
  initialTopicId?: string;
  aiMode: "manual_google_ai_pro" | "gemini_api";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [mode, setMode] = useState<"ai_arena" | "manual_log">("ai_arena");

  // Arena IA
  const [selectedTopicId, setSelectedTopicId] = useState(
    initialTopicId && topics.some((t) => t.id === initialTopicId)
      ? initialTopicId
      : topics[0]?.id ?? ""
  );
  const [questionCount, setQuestionCount] = useState(5);
  const [questionFormat, setQuestionFormat] = useState<
    "CERTO_ERRADO" | "MULTIPLA_ESCOLHA"
  >(Number(activePlan?.penalty_factor ?? 0) > 0 ? "CERTO_ERRADO" : "MULTIPLA_ESCOLHA");
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [generationMeta, setGenerationMeta] = useState<{
    cacheHit: boolean;
    modelName: string;
    modelTier: string;
  } | null>(null);
  const [manualPrompt, setManualPrompt] = useState<string | null>(null);
  const [manualJson, setManualJson] = useState("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [arenaError, setArenaError] = useState<string | null>(null);

  // Respostas do usuário na Arena
  const [answers, setAnswers] = useState<Record<string, AnswerChoice>>({});
  const [submittedResult, setSubmittedResult] = useState<{
    metrics: DrillMetrics;
    errorsLoggedCount: number;
  } | null>(null);

  // Registro Rápido (Simulado / Gran Questões)
  const [logSource, setLogSource] = useState<DrillSourceType>("SIMULADO");
  const [logTopicId, setLogTopicId] = useState(topics[0]?.id ?? "");
  const [logDiscipline, setLogDiscipline] = useState(
    topics[0]?.discipline ?? ""
  );
  const [logCorrect, setLogCorrect] = useState(0);
  const [logWrong, setLogWrong] = useState(0);
  const [logBlank, setLogBlank] = useState(0);
  const [logResult, setLogResult] = useState<DrillMetrics | null>(null);
  const [logError, setLogError] = useState<string | null>(null);

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId]
  );

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs p-8 text-center">
        <Target className="mx-auto h-8 w-8 text-emerald-700" />
        <h1 className="mt-3 text-lg font-bold text-stone-900">
          Nenhum plano ativo configurado
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Configure seu concurso e importe o edital no Onboarding para gerar
          micro-baterias calibradas pela banca.
        </p>
        <Link
          href="/onboarding"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <Sparkles className="h-4 w-4" />
          <span>Ir para Onboarding</span>
        </Link>
      </div>
    );
  }

  async function handleGenerateDrill(
    forceRefresh: boolean,
    withManualJson = false
  ) {
    if (!activePlan || !selectedTopicId) {
      setArenaError("Selecione um tópico do edital primeiro.");
      return;
    }

    setLoadingQuestions(true);
    setArenaError(null);
    setSubmittedResult(null);

    try {
      const res = await fetch("/api/ai/generate-drill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: activePlan.id,
          topicId: selectedTopicId,
          count: questionCount,
          questionFormat,
          forceRefresh,
          manualJsonInput: withManualJson ? manualJson : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao gerar micro-bateria.");

      if (data.status === "AWAITING_MANUAL_JSON") {
        setManualPrompt(data.manualPrompt);
        return;
      }

      const loaded = (data.questions ?? []) as GeneratedQuestion[];
      setQuestions(loaded);
      setAnswers({});
      setManualPrompt(null);
      setManualJson("");
      setGenerationMeta({
        cacheHit: Boolean(data.cacheHit),
        modelName: data.modelName ?? "tier-1",
        modelTier: data.modelTier ?? "TIER_1_FAST",
      });
    } catch (err) {
      setArenaError(
        err instanceof Error ? err.message : "Erro ao carregar questões."
      );
    } finally {
      setLoadingQuestions(false);
    }
  }

  function handleFinishArena() {
    if (!activePlan || !selectedTopic || questions.length === 0) return;

    let correctCount = 0;
    let wrongCount = 0;
    let blankCount = 0;
    const failedItems: {
      outcomeType: "ERREI_COM_PENALIDADE" | "BRANCO_OU_DUVIDA";
      rootCause: "BASE" | "PEGADINHA_LITERALIDADE" | "ATENCAO";
      poisonAssertion: string;
      goldenRule: string;
    }[] = [];

    for (const q of questions) {
      const choice = answers[q.id] ?? "BLANK";
      if (choice === "BLANK") {
        blankCount += 1;
        failedItems.push({
          outcomeType: "BRANCO_OU_DUVIDA",
          rootCause: "BASE",
          poisonAssertion: q.poison_explanation,
          goldenRule: q.explanation,
        });
      } else if (choice === q.expected_answer.toUpperCase()) {
        correctCount += 1;
      } else {
        wrongCount += 1;
        failedItems.push({
          outcomeType: "ERREI_COM_PENALIDADE",
          rootCause: "PEGADINHA_LITERALIDADE",
          poisonAssertion: q.poison_explanation,
          goldenRule: q.explanation,
        });
      }
    }

    startTransition(async () => {
      const res = await submitDrillResultsAction({
        planId: activePlan.id,
        topicId: selectedTopic.id,
        banca: activePlan.banca_name,
        discipline: selectedTopic.discipline,
        sourceType: "MICRO_BATERIA_IA",
        correctCount,
        wrongCount,
        blankCount,
        penaltyFactor: Number(activePlan.penalty_factor),
        failedItems,
      });

      if (res.error) {
        setArenaError(res.error);
        return;
      }

      if (res.metrics) {
        setSubmittedResult({
          metrics: res.metrics,
          errorsLoggedCount: res.errorsLoggedCount ?? 0,
        });
        router.refresh();
      }
    });
  }

  function handleManualLogSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setLogError(null);

    const chosenTopic = topics.find((t) => t.id === logTopicId);
    const disciplineToSave =
      chosenTopic?.discipline || logDiscipline.trim() || "Geral";

    startTransition(async () => {
      const res = await submitDrillResultsAction({
        planId: activePlan.id,
        topicId: logTopicId || null,
        banca: activePlan.banca_name,
        discipline: disciplineToSave,
        sourceType: logSource,
        correctCount: logCorrect,
        wrongCount: logWrong,
        blankCount: logBlank,
        penaltyFactor: Number(activePlan.penalty_factor),
      });

      if (res.error) {
        setLogError(res.error);
        return;
      }

      if (res.metrics) {
        setLogResult(res.metrics);
        setLogCorrect(0);
        setLogWrong(0);
        setLogBlank(0);
        router.refresh();
      }
    });
  }

  const thermoColor = (t: DrillMetrics["thermometer"]) => {
    if (t === "VERDE")
      return "border-emerald-300 bg-emerald-50/90 text-emerald-900";
    if (t === "AMARELO")
      return "border-amber-300 bg-amber-50/90 text-amber-900";
    return "border-rose-300 bg-rose-50/90 text-rose-900";
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
            <Target className="h-3.5 w-3.5" />
            {activePlan.banca_name} · Penalidade {activePlan.penalty_factor}x
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Micro-Baterias IA & Termômetro Semafórico
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Valide a fixação pós-bloco com questões calibradas pelo DNA da
            banca, atualize o termômetro e alimente o Caderno de Erros
            automaticamente.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-stone-500">
              Banco Real (Gran Questões · 0 tokens):
            </span>
            <a
              href={buildGranQuestoesUrl(
                "questoes",
                selectedTopic
                  ? `${selectedTopic.discipline} ${selectedTopic.topic}`
                  : activePlan.banca_name
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1 font-semibold text-sky-900 hover:bg-sky-100"
            >
              <span>Questões do Tópico</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={buildGranQuestoesUrl("simulados")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 font-semibold text-indigo-900 hover:bg-indigo-100"
            >
              <span>Simulados</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={buildGranQuestoesUrl("raio-x")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <span>Raio-X</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={buildGranQuestoesUrl("discursivas")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
            >
              <span>Discursivas</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode("ai_arena")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              mode === "ai_arena"
                ? "bg-emerald-700 text-white"
                : "bg-[#F5F3EE] text-stone-700 ring-1 ring-stone-200"
            }`}
          >
            Arena Micro-Bateria IA
          </button>
          <button
            type="button"
            onClick={() => setMode("manual_log")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              mode === "manual_log"
                ? "bg-emerald-700 text-white"
                : "bg-[#F5F3EE] text-stone-700 ring-1 ring-stone-200"
            }`}
          >
            Registrar Simulado / Externo
          </button>
        </div>
      </div>

      {/* MODO 1: ARENA MICRO-BATERIA IA */}
      {mode === "ai_arena" && (
        <div className="space-y-6">
          {/* Controles de geração */}
          <div className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-xs p-5">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="space-y-1 md:col-span-5">
                <label className="text-xs font-medium text-stone-600">
                  Tópico do Edital para Validar
                </label>
                <select
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
                >
                  {topics.length === 0 ? (
                    <option value="">
                      Cadastre tópicos no Onboarding ou /edital primeiro
                    </option>
                  ) : (
                    topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        [{t.thermometer}] {t.discipline} — {t.topic}
                        {t.is_cross_domain_bridge ? " [PONTE]" : ""}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-medium text-stone-600">
                  Estilo da Banca
                </label>
                <select
                  value={questionFormat}
                  onChange={(e) =>
                    setQuestionFormat(
                      e.target.value as "CERTO_ERRADO" | "MULTIPLA_ESCOLHA"
                    )
                  }
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-2 text-xs text-stone-900"
                >
                  <option value="CERTO_ERRADO">Certo / Errado</option>
                  <option value="MULTIPLA_ESCOLHA">Múltipla Escolha</option>
                </select>
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-medium text-stone-600">
                  Qtd. Itens
                </label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
                >
                  <option value={5}>5 questões</option>
                  <option value={8}>8 questões</option>
                  <option value={10}>10 questões</option>
                </select>
              </div>

              <div className="flex items-end gap-2 md:col-span-3">
                <button
                  type="button"
                  disabled={loadingQuestions || !selectedTopicId}
                  onClick={() => handleGenerateDrill(false)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {loadingQuestions
                      ? "Carregando..."
                      : aiMode === "gemini_api"
                        ? "Gerar / Cache"
                        : "Gerar Prompt"}
                  </span>
                </button>
                <button
                  type="button"
                  title="Ignorar cache e gerar questões inéditas"
                  disabled={loadingQuestions || !selectedTopicId}
                  onClick={() => handleGenerateDrill(true)}
                  className="rounded-lg border border-stone-200 bg-[#FAF9F6] p-2 text-stone-700 hover:bg-stone-200 disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>

            {generationMeta && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2.5 py-0.5 ring-1 ring-stone-200">
                  <Database className="h-3 w-3 text-emerald-700" />
                  {generationMeta.cacheHit
                    ? "Cache Hit Supabase (0 tokens gastos)"
                    : `Gerado via ${generationMeta.modelTier} (${generationMeta.modelName})`}
                </span>
              </div>
            )}

            {manualPrompt && (
              <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-sky-800">
                    Modo Google AI Pro: copie o prompt e cole o JSON abaixo
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(manualPrompt);
                      setCopiedPrompt(true);
                      setTimeout(() => setCopiedPrompt(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-sky-100/80 px-2 py-1 text-[11px] text-sky-900"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copiar Prompt</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-36 overflow-auto rounded bg-[#FAF9F6] p-2 text-[11px] text-stone-600">
                  {manualPrompt}
                </pre>
                <textarea
                  rows={4}
                  value={manualJson}
                  onChange={(e) => setManualJson(e.target.value)}
                  placeholder='{"questions": [...]}'
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] p-2 font-mono text-xs text-stone-900"
                />
                <button
                  type="button"
                  disabled={loadingQuestions || !manualJson.trim()}
                  onClick={() => handleGenerateDrill(true, true)}
                  className="rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  Importar Questões e Iniciar Arena
                </button>
              </div>
            )}

            {arenaError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-900">
                {arenaError}
              </div>
            )}
          </div>

          {/* Resultado Pós-Correção */}
          {submittedResult && (
            <div
              className={`space-y-3 rounded-2xl border p-5 ${thermoColor(submittedResult.metrics.thermometer)}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Termômetro Atualizado: {submittedResult.metrics.thermometer}
                  </span>
                  <h2 className="text-xl font-bold">
                    Nota Líquida: {submittedResult.metrics.netScore} (
                    {submittedResult.metrics.netAccuracyPct}%)
                  </h2>
                </div>
                <Link
                  href="/erros"
                  className="rounded-lg bg-[#F5F3EE] px-3.5 py-2 text-xs font-semibold text-stone-900 ring-1 ring-stone-300 hover:bg-[#F5F3EE]"
                >
                  Ver {submittedResult.errorsLoggedCount} card(s) no Caderno de
                  Erros →
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-white/70 p-2.5">
                  <p className="opacity-75">Contaminação Erro</p>
                  <p className="text-base font-bold">
                    {submittedResult.metrics.errorContaminationPct}%
                  </p>
                </div>
                <div className="rounded-lg bg-white/70 p-2.5">
                  <p className="opacity-75">Taxa de Brancos</p>
                  <p className="text-base font-bold">
                    {submittedResult.metrics.blankRatePct}%
                  </p>
                </div>
                <div className="rounded-lg bg-white/70 p-2.5">
                  <p className="opacity-75">Estudo Reverso</p>
                  <p className="text-xs font-bold">
                    {submittedResult.metrics.studyProtocol ===
                    "PULAR_TEORIA_SO_REVISAO"
                      ? "Validado! Pular teoria longa"
                      : submittedResult.metrics.studyProtocol ===
                          "ESTUDO_CIRURGICO"
                        ? "Revisar só subtópicos errados"
                        : "Estudar PDF/aula completa"}
                  </p>
                </div>
              </div>

              {submittedResult.metrics.calibrationAlert && (
                <p className="flex items-start gap-2 rounded-lg bg-white/80 p-3 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submittedResult.metrics.calibrationAlert}</span>
                </p>
              )}
            </div>
          )}

          {/* Lista de Questões da Arena */}
          {questions.length > 0 && (
            <div className="space-y-4">
              {questions.map((q, idx) => {
                const chosen = answers[q.id] ?? "BLANK";
                const isCorrected = Boolean(submittedResult);
                const isRight =
                  isCorrected && chosen === q.expected_answer.toUpperCase();
                const isWrong =
                  isCorrected &&
                  chosen !== "BLANK" &&
                  chosen !== q.expected_answer.toUpperCase();

                return (
                  <div
                    key={q.id}
                    className={`space-y-3 rounded-xl border p-5 ${
                      isRight
                        ? "border-emerald-300 bg-emerald-50/60"
                        : isWrong
                          ? "border-rose-300 bg-rose-50/60"
                          : "border-stone-200 bg-white shadow-xs"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-stone-200 px-2 py-0.5 font-bold text-stone-800">
                          Item {idx + 1}
                        </span>
                        <span className="text-stone-600">{q.discipline}</span>
                        {q.is_cross_domain_bridge && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                            <GitBranch className="h-2.5 w-2.5" />
                            PONTE INTERDISCIPLINAR
                          </span>
                        )}
                      </div>

                      {isCorrected && (
                        <span className="inline-flex items-center gap-1 font-bold">
                          {isRight ? (
                            <span className="flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-4 w-4" /> Acertou (+1)
                            </span>
                          ) : isWrong ? (
                            <span className="flex items-center gap-1 text-rose-700">
                              <XCircle className="h-4 w-4" /> Errou (-
                              {activePlan.penalty_factor}) · Gab:{" "}
                              {q.expected_answer}
                            </span>
                          ) : (
                            <span className="text-amber-800">
                              Em Branco (0) · Gab: {q.expected_answer}
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    <p className="text-sm leading-relaxed text-stone-900">
                      {q.statement}
                    </p>

                    {/* Botões de resposta */}
                    {q.question_format === "CERTO_ERRADO" ? (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {[
                          { val: "C", label: "CERTO" },
                          { val: "E", label: "ERRADO" },
                          { val: "BLANK", label: "DEIXAR EM BRANCO" },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            disabled={isCorrected}
                            onClick={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                [q.id]: opt.val,
                              }))
                            }
                            className={`rounded-lg py-2 text-xs font-semibold ring-1 transition-colors ${
                              chosen === opt.val
                                ? opt.val === "BLANK"
                                  ? "bg-amber-100/80 text-amber-900 ring-amber-500/50"
                                  : "bg-emerald-100/80 text-emerald-900 ring-emerald-500/50"
                                : "bg-[#FAF9F6] text-stone-600 ring-stone-200 hover:text-stone-800"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1.5 pt-1">
                        {(q.options ?? []).map((optText, optIdx) => {
                          const letter = String.fromCharCode(65 + optIdx);
                          return (
                            <button
                              key={letter}
                              type="button"
                              disabled={isCorrected}
                              onClick={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: letter,
                                }))
                              }
                              className={`block w-full rounded-lg px-3 py-2 text-left text-xs ring-1 transition-colors ${
                                chosen === letter
                                  ? "bg-emerald-100/80 text-emerald-900 ring-emerald-500/50"
                                  : "bg-[#FAF9F6] text-stone-700 ring-stone-200 hover:bg-[#F5F3EE]"
                              }`}
                            >
                              {optText}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          disabled={isCorrected}
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: "BLANK",
                            }))
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ${
                            chosen === "BLANK"
                              ? "bg-amber-100/80 text-amber-900 ring-amber-500/50"
                              : "bg-[#FAF9F6] text-stone-600 ring-stone-200"
                          }`}
                        >
                          Deixar em Branco
                        </button>
                      </div>
                    )}

                    {/* Comentário Pós-Correção */}
                    {isCorrected && (
                      <div className="space-y-1.5 rounded-lg bg-[#F5F3EE] p-3 text-xs ring-1 ring-stone-200">
                        <p className="text-rose-800">
                          <strong>Veneno da Assertiva:</strong>{" "}
                          {q.poison_explanation}
                        </p>
                        <p className="text-emerald-900">
                          <strong>Regra de Ouro:</strong> {q.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}

              {!submittedResult && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleFinishArena}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isPending
                      ? "Corrigindo e atualizando Termômetro..."
                      : "Finalizar Micro-Bateria & Atualizar Termômetro"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODO 2: REGISTRO RÁPIDO DE SIMULADO / BATERIA EXTERNA */}
      {mode === "manual_log" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleManualLogSubmit}
            className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-xs p-6 lg:col-span-7"
          >
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                Registrar Bateria Externa (Simulado / Gran Questões)
              </h2>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <select
                value={logSource}
                onChange={(e) =>
                  setLogSource(e.target.value as DrillSourceType)
                }
                className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
              >
                <option value="SIMULADO">Simulado de Domingo</option>
                <option value="PROVA_ANTERIOR">Prova Anterior / Gran</option>
                <option value="MICRO_BATERIA_IA">Micro-Bateria</option>
              </select>

              <select
                value={logTopicId}
                onChange={(e) => {
                  setLogTopicId(e.target.value);
                  const found = topics.find((t) => t.id === e.target.value);
                  if (found) setLogDiscipline(found.discipline);
                }}
                className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
              >
                <option value="">Simulado Geral (sem tópico único)</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.discipline}] {t.topic}
                  </option>
                ))}
              </select>
            </div>

            {!logTopicId && (
              <input
                type="text"
                required
                value={logDiscipline}
                onChange={(e) => setLogDiscipline(e.target.value)}
                placeholder="Disciplina ou 'Simulado Integrado'"
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
              />
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-emerald-800">Certas</label>
                <input
                  type="number"
                  min="0"
                  value={logCorrect}
                  onChange={(e) => setLogCorrect(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm text-stone-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-rose-800">Erradas</label>
                <input
                  type="number"
                  min="0"
                  value={logWrong}
                  onChange={(e) => setLogWrong(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm text-stone-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-amber-800">Em Branco</label>
                <input
                  type="number"
                  min="0"
                  value={logBlank}
                  onChange={(e) => setLogBlank(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm text-stone-900"
                />
              </div>
            </div>

            {logError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-900">
                {logError}
              </div>
            )}

            {logResult && (
              <div
                className={`rounded-xl border p-4 text-xs ${thermoColor(logResult.thermometer)}`}
              >
                <p className="font-bold">
                  Salvo! Nota Líquida: {logResult.netScore} (
                  {logResult.netAccuracyPct}%) · Termômetro:{" "}
                  {logResult.thermometer}
                </p>
                {logResult.calibrationAlert && (
                  <p className="mt-1">{logResult.calibrationAlert}</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-lg bg-emerald-700 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Calcular Nota Líquida & Salvar
            </button>
          </form>

          {/* Histórico recente */}
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white shadow-xs p-5 lg:col-span-5">
            <h3 className="text-sm font-semibold text-stone-900">
              Últimas Baterias Registradas
            </h3>
            {recentDrills.length === 0 ? (
              <p className="text-xs text-stone-500">
                Nenhuma bateria registrada ainda.
              </p>
            ) : (
              <div className="space-y-2">
                {recentDrills.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-lg bg-[#F5F3EE] px-3 py-2.5 text-xs ring-1 ring-stone-200"
                  >
                    <div>
                      <p className="font-semibold text-stone-800">
                        {d.discipline}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {d.drill_date} · C:{d.correct_count} E:{d.wrong_count}{" "}
                        B:{d.blank_count}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-800">
                      {d.net_score} líq.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
