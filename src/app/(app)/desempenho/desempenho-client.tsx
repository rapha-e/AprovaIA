"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Clock,
  Cpu,
  Database,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  estimateCourseCompletion,
  evaluateDrillMetrics,
} from "@/lib/mentor-engine";
import type {
  AiUsageLog,
  CourseMapping,
  ErrorNotebookEntry,
  QuestionDrill,
  StudyPlan,
  StudySession,
  SyllabusTopic,
} from "@/types/database";

interface RebalanceResponse {
  rationale: string;
  adjustments: {
    discipline: string;
    delta_minutes: number;
    reason: string;
  }[];
}

export function DesempenhoClient({
  activePlan,
  topics,
  drills,
  sessions7d,
  errors,
  aiLogs,
  courseLessons,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  drills: QuestionDrill[];
  sessions7d: StudySession[];
  errors: ErrorNotebookEntry[];
  aiLogs: AiUsageLog[];
  courseLessons: CourseMapping[];
}) {
  const [rebalanceLoading, setRebalanceLoading] = useState(false);
  const [rebalanceData, setRebalanceData] = useState<RebalanceResponse | null>(
    null
  );
  const [rebalanceError, setRebalanceError] = useState<string | null>(null);

  const globalMetrics = useMemo(() => {
    const totals = drills.reduce(
      (acc, d) => ({
        correct: acc.correct + d.correct_count,
        wrong: acc.wrong + d.wrong_count,
        blank: acc.blank + d.blank_count,
      }),
      { correct: 0, wrong: 0, blank: 0 }
    );

    return evaluateDrillMetrics({
      correct: totals.correct,
      wrong: totals.wrong,
      blank: totals.blank,
      penaltyFactor: Number(activePlan?.penalty_factor ?? 1),
    });
  }, [drills, activePlan]);

  const validatedCoveragePct = useMemo(() => {
    if (topics.length === 0) return 0;
    const valid = topics.filter(
      (t) => t.status === "VALIDADO" || t.thermometer === "VERDE"
    ).length;
    return Math.round((valid / topics.length) * 100);
  }, [topics]);

  const courseForecast = useMemo(() => {
    const contentMinutesPerDay = Math.round(
      ((activePlan?.daily_target_minutes ?? 180) *
        ((activePlan?.ratio_specific ?? 50) + (activePlan?.ratio_basic ?? 30))) /
        100
    );
    return estimateCourseCompletion({
      lessons: courseLessons,
      dailyStudyMinutesForContent: contentMinutesPerDay,
    });
  }, [courseLessons, activePlan]);

  const weeklyMinutes = useMemo(() => {
    const total = sessions7d.reduce((acc, s) => acc + s.actual_minutes, 0);
    const rescueCount = sessions7d.filter(
      (s) => s.block_code === "RESGATE"
    ).length;
    const goal = (activePlan?.daily_target_minutes ?? 180) * 7;
    return {
      total,
      goal,
      pct: Math.min(100, Math.round((total / Math.max(1, goal)) * 100)),
      rescueCount,
    };
  }, [sessions7d, activePlan]);

  const disciplineBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        correct: number;
        wrong: number;
        blank: number;
        redTopics: number;
        greenTopics: number;
      }
    >();

    const ensure = (d: string) => {
      const ex = map.get(d);
      if (ex) return ex;
      const fresh = {
        correct: 0,
        wrong: 0,
        blank: 0,
        redTopics: 0,
        greenTopics: 0,
      };
      map.set(d, fresh);
      return fresh;
    };

    for (const t of topics) {
      const s = ensure(t.discipline);
      if (t.thermometer === "VERMELHO") s.redTopics += 1;
      if (t.thermometer === "VERDE") s.greenTopics += 1;
    }

    for (const d of drills) {
      const s = ensure(d.discipline);
      s.correct += d.correct_count;
      s.wrong += d.wrong_count;
      s.blank += d.blank_count;
    }

    const penalty = Number(activePlan?.penalty_factor ?? 1);
    return Array.from(map.entries())
      .map(([discipline, s]) => {
        const m = evaluateDrillMetrics({
          correct: s.correct,
          wrong: s.wrong,
          blank: s.blank,
          penaltyFactor: penalty,
        });
        return { discipline, ...s, metrics: m };
      })
      .sort((a, b) => a.metrics.netAccuracyPct - b.metrics.netAccuracyPct);
  }, [topics, drills, activePlan]);

  const rootCauseStats = useMemo(() => {
    const counts = { BASE: 0, PEGADINHA_LITERALIDADE: 0, ATENCAO: 0 };
    for (const e of errors) {
      counts[e.root_cause] = (counts[e.root_cause] ?? 0) + 1;
    }
    return counts;
  }, [errors]);

  const tokenStats = useMemo(() => {
    const totalCalls = aiLogs.length;
    const cacheHits = aiLogs.filter((l) => l.cache_hit).length;
    const manualZeroCost = aiLogs.filter(
      (l) => l.model_tier === "MANUAL_GOOGLE_AI_PRO"
    ).length;
    const inputTokens = aiLogs.reduce((acc, l) => acc + l.input_tokens, 0);
    const outputTokens = aiLogs.reduce((acc, l) => acc + l.output_tokens, 0);
    const totalCostUsd = aiLogs.reduce(
      (acc, l) => acc + Number(l.estimated_cost_usd),
      0
    );
    const cacheRate =
      totalCalls > 0 ? Math.round((cacheHits / totalCalls) * 100) : 0;
    return {
      totalCalls,
      cacheHits,
      manualZeroCost,
      cacheRate,
      inputTokens,
      outputTokens,
      totalCostUsd,
    };
  }, [aiLogs]);

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs p-8 text-center">
        <Activity className="mx-auto h-8 w-8 text-emerald-700" />
        <h1 className="mt-3 text-lg font-bold text-stone-900">
          Nenhum plano ativo configurado
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Configure seu concurso no Onboarding para acompanhar métricas reais e
          consumo de tokens.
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

  async function handleRunRebalance() {
    if (!activePlan) return;
    setRebalanceLoading(true);
    setRebalanceError(null);

    try {
      const res = await fetch("/api/ai/rebalance-week", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: activePlan.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro no rebalanceamento.");
      if (data.rebalance) {
        setRebalanceData(data.rebalance as RebalanceResponse);
      }
    } catch (err) {
      setRebalanceError(
        err instanceof Error ? err.message : "Erro ao gerar rebalanceamento."
      );
    } finally {
      setRebalanceLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
            <TrendingUp className="h-3.5 w-3.5" />
            {activePlan.title} · {activePlan.banca_name}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Desempenho Real, Rebalanceamento & Tokens
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Métricas que definem aprovação (sem vaidade): Nota Líquida,
            Contaminação por Erro, Brancos e Cobertura Validada.
          </p>
        </div>

        <button
          type="button"
          disabled={rebalanceLoading}
          onClick={handleRunRebalance}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${rebalanceLoading ? "animate-spin" : ""}`}
          />
          <span>
            {rebalanceLoading
              ? "Analisando Semana (Tier 2)..."
              : "Rebalancear Semana (Tier 2)"}
          </span>
        </button>
      </div>

      {/* As 4 Métricas Que Realmente Importam */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-emerald-700">
            Taxa de Acerto Líquido
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {globalMetrics.netAccuracyPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            Meta competitiva: ≥ 65%–70% ({globalMetrics.totalItems} itens)
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-rose-700">
            Contaminação por Erro
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-800">
            {globalMetrics.errorContaminationPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            Erradas / Marcadas (ideal &lt; 15%)
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-amber-700">
            Taxa de Brancos
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-800">
            {globalMetrics.blankRatePct}%
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            Referência Cebraspe: 15% a 20%
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-sky-700">
            Cobertura Validada
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-800">
            {validatedCoveragePct}%
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            Tópicos em VERDE / VALIDADO
          </p>
        </div>
      </section>

      {globalMetrics.calibrationAlert && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{globalMetrics.calibrationAlert}</span>
        </div>
      )}

      {/* Resultado do Rebalanceamento Semanal */}
      {rebalanceError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-900">
          {rebalanceError}
        </div>
      )}

      {rebalanceData && (
        <section className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
          <div className="flex items-center gap-2 text-indigo-800">
            <ShieldCheck className="h-4 w-4" />
            <h2 className="text-sm font-bold">
              Recomendação de Rebalanceamento Semanal (Mentor IA · Tier 2)
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-stone-800">
            {rebalanceData.rationale}
          </p>
          <div className="grid gap-2 md:grid-cols-2">
            {rebalanceData.adjustments.map((adj) => (
              <div
                key={adj.discipline}
                className="flex items-start justify-between gap-3 rounded-xl bg-[#F5F3EE] p-3 text-xs ring-1 ring-stone-200"
              >
                <div>
                  <p className="font-semibold text-stone-900">
                    {adj.discipline}
                  </p>
                  <p className="mt-0.5 text-stone-600">{adj.reason}</p>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-1 font-mono font-bold ${
                    adj.delta_minutes >= 0
                      ? "bg-emerald-100/80 text-emerald-800"
                      : "bg-amber-100/80 text-amber-800"
                  }`}
                >
                  {adj.delta_minutes >= 0
                    ? `+${adj.delta_minutes}m`
                    : `${adj.delta_minutes}m`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Previsão Automática de Conclusão do Curso Sincronizado */}
      {courseForecast.totalLessons > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Previsão de Conclusão do Curso Sincronizado
            </p>
            <p className="mt-1 text-sm font-semibold text-stone-900">
              {courseForecast.completedLessons}/{courseForecast.totalLessons}{" "}
              aulas concluídas · Faltam{" "}
              <span className="font-mono text-emerald-800">
                {courseForecast.remainingHours}h
              </span>{" "}
              de conteúdo
            </p>
            <p className="mt-0.5 text-xs text-stone-600">
              {courseForecast.estimatedFinishDateLabel
                ? `No seu ritmo configurado (${Math.round(((activePlan.daily_target_minutes * (activePlan.ratio_specific + activePlan.ratio_basic)) / 100) / 60 * 10) / 10}h/dia de conteúdo), previsão de conclusão em ${courseForecast.estimatedDays} dias (${courseForecast.estimatedFinishDateLabel}).`
                : "Parabéns! 100% das aulas sincronizadas foram concluídas."}
            </p>
          </div>
          <Link
            href="/hoje"
            className="rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            Abrir Playlist de Hoje →
          </Link>
        </section>
      )}

      {/* Horas Semanais + Autópsia de Erros */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-xs p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-semibold text-stone-900">
                Ritmo Líquido (Últimos 7 Dias)
              </h2>
            </div>
            <span className="font-mono text-xs font-bold text-emerald-800">
              {(weeklyMinutes.total / 60).toFixed(1)}h /{" "}
              {(weeklyMinutes.goal / 60).toFixed(1)}h ({weeklyMinutes.pct}%)
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#FAF9F6] ring-1 ring-stone-200">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${weeklyMinutes.pct}%` }}
            />
          </div>
          <p className="text-xs text-stone-600">
            Sessões registradas nos últimos 7 dias:{" "}
            <strong className="text-stone-800">{sessions7d.length}</strong> ·
            Acionamentos do Modo Resgate:{" "}
            <strong className="text-amber-800">
              {weeklyMinutes.rescueCount}
            </strong>
            .
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-stone-200 bg-white shadow-xs p-5 lg:col-span-6">
          <h2 className="text-sm font-semibold text-stone-900">
            Autópsia de Causas Raiz (Caderno de Erros)
          </h2>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
              <p className="text-stone-600">Pegadinha / Lei</p>
              <p className="mt-1 text-xl font-bold text-amber-800">
                {rootCauseStats.PEGADINHA_LITERALIDADE}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
              <p className="text-stone-600">Falta de Base</p>
              <p className="mt-1 text-xl font-bold text-rose-800">
                {rootCauseStats.BASE}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
              <p className="text-stone-600">Atenção</p>
              <p className="mt-1 text-xl font-bold text-sky-800">
                {rootCauseStats.ATENCAO}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Raio-X por Disciplina */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="border-b border-stone-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-stone-900">
            Raio-X por Disciplina (Ordenado das Piores para as Melhores)
          </h2>
        </div>
        {disciplineBreakdown.length === 0 ? (
          <p className="p-6 text-xs text-stone-500">
            Faça micro-baterias ou registre simulados em /bateria para ver o
            ranking por disciplina.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#F5F3EE] text-[11px] uppercase text-stone-600">
                <tr>
                  <th className="px-4 py-2.5">Disciplina</th>
                  <th className="px-4 py-2.5">Itens</th>
                  <th className="px-4 py-2.5">Acerto Líq.</th>
                  <th className="px-4 py-2.5">Contam. Erro</th>
                  <th className="px-4 py-2.5">Brancos</th>
                  <th className="px-4 py-2.5">Tópicos (V / G)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {disciplineBreakdown.map((row) => (
                  <tr key={row.discipline} className="hover:bg-white shadow-xs">
                    <td className="px-4 py-2.5 font-medium text-stone-900">
                      {row.discipline}
                    </td>
                    <td className="px-4 py-2.5 text-stone-600">
                      {row.metrics.totalItems}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-emerald-800">
                      {row.metrics.netAccuracyPct}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-rose-800">
                      {row.metrics.errorContaminationPct}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-amber-800">
                      {row.metrics.blankRatePct}%
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      <span className="text-rose-700">{row.redTopics}V</span> /{" "}
                      <span className="text-emerald-700">
                        {row.greenTopics}G
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Monitor de Consumo & Economia de Tokens (ai_usage_logs) */}
      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-xs p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-sky-700" />
            <h2 className="text-sm font-semibold text-stone-900">
              Monitor do Roteador Inteligente de Modelos & Tokens
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
            <Database className="h-3 w-3" />
            Cache Hit: {tokenStats.cacheRate}%
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
            <p className="text-[11px] text-stone-600">Chamadas Totais</p>
            <p className="mt-1 text-lg font-bold text-stone-900">
              {tokenStats.totalCalls}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
            <p className="text-[11px] text-stone-600">Cache Hits (Custo $0)</p>
            <p className="mt-1 text-lg font-bold text-emerald-800">
              {tokenStats.cacheHits + tokenStats.manualZeroCost}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
            <p className="text-[11px] text-stone-600">Tokens (In / Out)</p>
            <p className="mt-1 font-mono text-sm font-bold text-sky-800">
              {tokenStats.inputTokens.toLocaleString("pt-BR")} /{" "}
              {tokenStats.outputTokens.toLocaleString("pt-BR")}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F3EE] p-3 ring-1 ring-stone-200">
            <p className="text-[11px] text-stone-600">Custo Estimado (USD)</p>
            <p className="mt-1 font-mono text-lg font-bold text-amber-800">
              ${tokenStats.totalCostUsd.toFixed(5)}
            </p>
          </div>
        </div>

        {aiLogs.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-stone-200 bg-[#FAF9F6] text-stone-600">
                <tr>
                  <th className="px-3 py-2">Tarefa</th>
                  <th className="px-3 py-2">Tier</th>
                  <th className="px-3 py-2">Modelo</th>
                  <th className="px-3 py-2">Cache</th>
                  <th className="px-3 py-2">Tokens</th>
                  <th className="px-3 py-2">Custo USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {aiLogs.slice(0, 10).map((log) => (
                  <tr key={log.id}>
                    <td className="px-3 py-2 font-mono text-stone-800">
                      {log.task_type}
                    </td>
                    <td className="px-3 py-2 text-indigo-800">
                      {log.model_tier}
                    </td>
                    <td className="px-3 py-2 text-stone-600">
                      {log.model_name}
                    </td>
                    <td className="px-3 py-2">
                      {log.cache_hit ? (
                        <span className="text-emerald-700">HIT</span>
                      ) : (
                        <span className="text-stone-500">MISS</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-stone-700">
                      {log.input_tokens}/{log.output_tokens}
                    </td>
                    <td className="px-3 py-2 font-mono text-amber-800">
                      ${Number(log.estimated_cost_usd).toFixed(5)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
