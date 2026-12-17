"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Headphones,
  PenTool,
  Play,
  Radar,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  calculateBlockMinutes,
  estimateCourseCompletion,
  evaluateDrillMetrics,
  evaluateExamCountdown,
  evaluateWeeklyScheduleStatus,
  formatDurationShort,
  generateDefaultWeeklyCycle,
  getBrazilWeekdayKey,
  WEEKDAY_META,
} from "@/lib/mentor-engine";
import type {
  CourseMapping,
  ErrorNotebookEntry,
  QuestionDrill,
  StudyPlan,
  StudySession,
  SyllabusTopic,
} from "@/types/database";

export function DashboardClient({
  activePlan,
  topics,
  mappings,
  todaySessions,
  weekSessions,
  drills,
  errors,
  hasHackerReport,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  mappings: CourseMapping[];
  todaySessions: StudySession[];
  weekSessions: StudySession[];
  drills: QuestionDrill[];
  errors: ErrorNotebookEntry[];
  hasHackerReport: boolean;
}) {
  const todayKey = getBrazilWeekdayKey();
  const todayMeta =
    WEEKDAY_META.find((d) => d.key === todayKey) ?? WEEKDAY_META[0];

  const weeklyCycle = useMemo(() => {
    const saved = activePlan?.weekly_cycle;
    if (saved && Object.keys(saved).length > 0) return saved;
    return generateDefaultWeeklyCycle(topics);
  }, [activePlan?.weekly_cycle, topics]);

  const todayPlan = weeklyCycle[todayKey];

  const weeklySchedule = useMemo(
    () =>
      evaluateWeeklyScheduleStatus({
        weeklyCycle,
        weekSessions,
        dailyTargetMinutes: activePlan?.daily_target_minutes ?? 180,
        planCreatedAt: activePlan?.created_at ?? null,
      }),
    [weeklyCycle, weekSessions, activePlan?.daily_target_minutes, activePlan?.created_at]
  );

  const blocks = useMemo(() => {
    if (!activePlan) return calculateBlockMinutes(180, 50, 30, 20);
    return calculateBlockMinutes(
      activePlan.daily_target_minutes,
      activePlan.ratio_specific,
      activePlan.ratio_basic,
      activePlan.ratio_review
    );
  }, [activePlan]);

  const minutesToday = useMemo(
    () => todaySessions.reduce((acc, s) => acc + s.actual_minutes, 0),
    [todaySessions]
  );

  const minutesWeek = useMemo(
    () => weekSessions.reduce((acc, s) => acc + s.actual_minutes, 0),
    [weekSessions]
  );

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

  const thermometerCounts = useMemo(() => {
    const counts = { VERDE: 0, AMARELO: 0, VERMELHO: 0, NEUTRO: 0 };
    for (const t of topics) {
      counts[t.thermometer] = (counts[t.thermometer] ?? 0) + 1;
    }
    return counts;
  }, [topics]);

  const validatedPct = useMemo(() => {
    if (topics.length === 0) return 0;
    const valid = topics.filter(
      (t) => t.status === "VALIDADO" || t.thermometer === "VERDE"
    ).length;
    return Math.round((valid / topics.length) * 100);
  }, [topics]);

  const urgentTopics = useMemo(() => {
    const rank: Record<string, number> = {
      VERMELHO: 0,
      AMARELO: 1,
      NEUTRO: 2,
      VERDE: 3,
    };
    const prio: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
    return [...topics]
      .filter((t) => t.thermometer !== "VERDE")
      .sort((a, b) => {
        const rd = (rank[a.thermometer] ?? 9) - (rank[b.thermometer] ?? 9);
        if (rd !== 0) return rd;
        return (prio[a.priority] ?? 9) - (prio[b.priority] ?? 9);
      })
      .slice(0, 4);
  }, [topics]);

  const errorStats = useMemo(() => {
    const now = Date.now();
    const dueNow = errors.filter(
      (e) =>
        e.review_stage !== "ARCHIVED" &&
        new Date(e.next_review_at).getTime() <= now
    ).length;
    const penaltyActive = errors.filter(
      (e) =>
        e.review_stage !== "ARCHIVED" &&
        e.outcome_type === "ERREI_COM_PENALIDADE"
    ).length;
    const archived = errors.filter((e) => e.review_stage === "ARCHIVED").length;
    return { dueNow, penaltyActive, archived };
  }, [errors]);

  const courseForecast = useMemo(() => {
    const contentMinPerDay = Math.round(
      ((activePlan?.daily_target_minutes ?? 180) *
        ((activePlan?.ratio_specific ?? 50) + (activePlan?.ratio_basic ?? 30))) /
        100
    );
    return estimateCourseCompletion({
      lessons: mappings,
      dailyStudyMinutesForContent: contentMinPerDay,
    });
  }, [mappings, activePlan]);

  const examCountdown = useMemo(() => {
    const contentMinPerDay = Math.round(
      ((activePlan?.daily_target_minutes ?? 180) *
        ((activePlan?.ratio_specific ?? 50) + (activePlan?.ratio_basic ?? 30))) /
        100
    );
    return evaluateExamCountdown({
      examDate: activePlan?.exam_date,
      remainingCourseHours: courseForecast.remainingHours,
      dailyContentMinutes: contentMinPerDay,
    });
  }, [activePlan, courseForecast.remainingHours]);

  if (!activePlan) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-[#E7E3DA] bg-white p-10 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-800 text-white">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-[#1F1D1A]">
          Bem-vindo ao AprovaIA
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#6B655C]">
          Configure seu concurso alvo, banca organizadora, grade do cursinho e
          meta diária 50/30/20 no Onboarding para ativar seu Radar de Aprovação.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-900"
        >
          <span>Configurar Meu Primeiro Plano</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const dailyPct = Math.min(
    100,
    Math.round(
      (minutesToday / Math.max(1, activePlan.daily_target_minutes)) * 100
    )
  );
  const weeklyGoalMin = activePlan.daily_target_minutes * 7;
  const weeklyPct = Math.min(
    100,
    Math.round((minutesWeek / Math.max(1, weeklyGoalMin)) * 100)
  );

  return (
    <div className="space-y-7">
      {/* HERO EXECUTIVO */}
      <section className="relative overflow-hidden rounded-3xl border border-[#E7E3DA] bg-white p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                <CalendarDays className="h-3.5 w-3.5" />
                {todayMeta.full} · Ciclo {activePlan.ratio_specific}/
                {activePlan.ratio_basic}/{activePlan.ratio_review}
              </span>
              <span className="rounded-full bg-[#F1EEE7] px-2.5 py-1 text-xs font-medium text-[#57524A]">
                {activePlan.banca_name}
              </span>
              {examCountdown && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-xs font-semibold ring-1 ${
                    examCountdown.isBehindPace
                      ? "bg-amber-50 text-amber-900 ring-amber-200"
                      : "bg-indigo-50 text-indigo-900 ring-indigo-200"
                  }`}
                >
                  {examCountdown.isPast
                    ? `Prova: ${examCountdown.examDateLabel}`
                    : `D-${examCountdown.daysRemaining} · Prova ${examCountdown.examDateLabel}`}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[#1F1D1A] md:text-3xl">
              {activePlan.title}
            </h1>

            {todayPlan && (
              <p className="text-sm leading-relaxed text-[#57524A]">
                Foco escalado para hoje:{" "}
                <strong className="text-sky-900">
                  {todayPlan.blockA_discipline}
                </strong>{" "}
                ({blocks.blockA}m) +{" "}
                <strong className="text-indigo-900">
                  {todayPlan.blockB_discipline}
                </strong>{" "}
                ({blocks.blockB}m) + Revisão 24h/7d/30d ({blocks.blockC}m).
              </p>
            )}
            {examCountdown?.paceMessage && (
              <p
                className={`text-xs font-medium ${
                  examCountdown.isBehindPace
                    ? "text-amber-800"
                    : "text-emerald-800"
                }`}
              >
                {examCountdown.paceMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/hoje"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-xs font-semibold text-white shadow-sm hover:bg-emerald-900"
            >
              <Play className="h-4 w-4" />
              <span>Iniciar Sessão de Hoje</span>
            </Link>

            <Link
              href="/erros"
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
                errorStats.dueNow > 0
                  ? "border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100"
                  : "border-[#E5E0D6] bg-[#FAF9F6] text-[#1F1D1A] hover:bg-[#F1EEE7]"
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
              <span>
                {errorStats.dueNow > 0
                  ? `Revisar ${errorStats.dueNow} Vencido(s)`
                  : "Caderno em Dia"}
              </span>
            </Link>
          </div>
        </div>

        {/* Barra de progresso diária */}
        <div className="mt-6 space-y-1.5 border-t border-[#F1EEE7] pt-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#57524A]">
              Progresso líquido de hoje
            </span>
            <span className="font-mono font-bold text-emerald-800">
              {minutesToday} / {activePlan.daily_target_minutes} min ({dailyPct}
              %)
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#F1EEE7]">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all"
              style={{ width: `${dailyPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* ALERTA DE CRONOGRAMA ATRASADO NA SEMANA */}
      {weeklySchedule.overdueDays.length > 0 && (
        <section className="rounded-2xl border border-rose-200 bg-rose-50/80 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-rose-950">
                  Cronograma atrasado: {weeklySchedule.overdueDays.length}{" "}
                  {weeklySchedule.overdueDays.length === 1
                    ? "dia pendente"
                    : "dias pendentes"}{" "}
                  nesta semana (déficit de{" "}
                  <span className="font-mono">
                    {formatDurationShort(weeklySchedule.totalDeficitMinutes * 60)}
                  </span>
                  )
                </p>
                <p className="text-xs leading-relaxed text-rose-900/90">
                  {weeklySchedule.zeroStudyDaysCount > 0
                    ? `${weeklySchedule.zeroStudyDaysCount} dia(s) ficaram com 0 min estudados. `
                    : "Alguns dias ficaram abaixo da meta diária. "}
                  Conteúdos em atraso:{" "}
                  <strong>
                    {weeklySchedule.overdueDisciplines.slice(0, 4).join(", ")}
                    {weeklySchedule.overdueDisciplines.length > 4
                      ? ` +${weeklySchedule.overdueDisciplines.length - 4}`
                      : ""}
                  </strong>
                  .
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {weeklySchedule.overdueDays.map((d) => (
                    <span
                      key={d.key}
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        d.status === "ATRASADO"
                          ? "bg-rose-100 text-rose-900 ring-1 ring-rose-300"
                          : "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                      }`}
                    >
                      {d.short}:{" "}
                      {d.status === "ATRASADO"
                        ? "0m (Atrasado)"
                        : `${d.studiedMinutes}m / ${d.targetMinutes}m`}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <Link
              href="/hoje"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-rose-800"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Recuperar Atraso em Hoje</span>
            </Link>
          </div>
        </section>
      )}

      {/* 4 KPIs EXECUTIVOS DO RADAR DE APROVAÇÃO */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E7E3DA] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B655C]">
              Ritmo Semanal
            </span>
            <Clock className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1F1D1A]">
            {(minutesWeek / 60).toFixed(1)}h
          </p>
          <p className="mt-1 text-[11px] text-[#8A8377]">
            {weeklyPct}% da meta de {(weeklyGoalMin / 60).toFixed(0)}h/sem
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E3DA] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B655C]">
              Acerto Líquido
            </span>
            <TrendingUp className="h-4 w-4 text-indigo-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1F1D1A]">
            {globalMetrics.totalItems > 0
              ? `${globalMetrics.netAccuracyPct}%`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-[#8A8377]">
            {globalMetrics.totalItems > 0
              ? `${globalMetrics.totalItems} itens · Erro ${globalMetrics.errorContaminationPct}%`
              : "Faça sua 1ª micro-bateria"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E3DA] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B655C]">
              Edital Validado
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1F1D1A]">
            {validatedPct}%
          </p>
          <p className="mt-1 text-[11px] text-[#8A8377]">
            {thermometerCounts.VERDE}/{topics.length} tópicos em VERDE
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E3DA] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B655C]">
              Previsão Curso
            </span>
            <GraduationCap className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1F1D1A]">
            {courseForecast.totalLessons > 0
              ? `${courseForecast.remainingHours}h`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-[#8A8377]">
            {courseForecast.estimatedFinishDateLabel
              ? `Término ~${courseForecast.estimatedFinishDateLabel}`
              : courseForecast.totalLessons > 0
                ? "100% concluído!"
                : "Sincronize o Gran na Etapa 3"}
          </p>
        </div>
      </section>

      {/* PAINEL CENTRAL (2 COLUNAS) */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Esquerda: Termômetro do Edital + Tópicos Prioritários */}
        <div className="space-y-5 rounded-2xl border border-[#E7E3DA] bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1F1D1A]">
                Termômetro do Edital & Próximos Ataques
              </h2>
              <p className="text-xs text-[#6B655C]">
                Distribuição de domínio por tópico (Verde ≥80% · Amarelo 60–79%
                · Vermelho &lt;60%)
              </p>
            </div>
            <Link
              href="/edital"
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              Ver Edital →
            </Link>
          </div>

          {/* Barra segmentada do Termômetro */}
          {topics.length > 0 && (
            <div className="space-y-2">
              <div className="flex h-3 overflow-hidden rounded-full bg-[#F1EEE7]">
                {thermometerCounts.VERDE > 0 && (
                  <div
                    className="bg-emerald-600"
                    style={{
                      width: `${(thermometerCounts.VERDE / topics.length) * 100}%`,
                    }}
                  />
                )}
                {thermometerCounts.AMARELO > 0 && (
                  <div
                    className="bg-amber-400"
                    style={{
                      width: `${(thermometerCounts.AMARELO / topics.length) * 100}%`,
                    }}
                  />
                )}
                {thermometerCounts.VERMELHO > 0 && (
                  <div
                    className="bg-rose-500"
                    style={{
                      width: `${(thermometerCounts.VERMELHO / topics.length) * 100}%`,
                    }}
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-[#6B655C]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  Verde: {thermometerCounts.VERDE}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Amarelo: {thermometerCounts.AMARELO}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Vermelho: {thermometerCounts.VERMELHO}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#D9D3C7]" />
                  Sem Bateria: {thermometerCounts.NEUTRO}
                </span>
              </div>
            </div>
          )}

          {/* Lista de Tópicos Prioritários */}
          <div className="space-y-2.5 pt-1">
            {urgentTopics.length === 0 ? (
              <p className="rounded-xl bg-[#FAF9F6] p-4 text-xs text-[#6B655C]">
                Nenhum tópico pendente. Importe seu edital ou grade pré-edital
                em{" "}
                <Link
                  href="/onboarding"
                  className="font-semibold text-emerald-800 hover:underline"
                >
                  Onboarding
                </Link>
                .
              </p>
            ) : (
              urgentTopics.map((topic) => (
                <div
                  key={topic.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-indigo-800">
                      {topic.discipline}
                    </p>
                    <p className="truncate text-xs font-medium text-[#1F1D1A]">
                      {topic.topic}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={`/bateria?topicId=${topic.id}`}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50"
                    >
                      Bateria
                    </Link>
                    <Link
                      href="/estudio"
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#57524A] ring-1 ring-[#E7E3DA] hover:bg-[#F1EEE7]"
                    >
                      Mapa/Áudio
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Direita: Radar da Semana + Caderno de Erros */}
        <div className="space-y-5 lg:col-span-5">
          {/* Radar Semanal Compacto */}
          <div className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1F1D1A]">
                Radar da Semana (Seg–Dom)
              </h2>
              <Link
                href="/hoje"
                className="text-[11px] font-semibold text-emerald-800 hover:underline"
              >
                Editar Ciclo →
              </Link>
            </div>
            <div className="space-y-1.5">
              {weeklySchedule.days.map((day) => {
                const isToday = day.key === todayKey;
                const rowStyle =
                  day.status === "ATRASADO"
                    ? "bg-rose-50/90 text-rose-950 ring-1 ring-rose-200"
                    : day.status === "PARCIAL"
                      ? "bg-amber-50/80 text-amber-950 ring-1 ring-amber-200"
                      : isToday
                        ? "bg-emerald-50 font-semibold text-emerald-950 ring-1 ring-emerald-200"
                        : day.status === "CONCLUIDO"
                          ? "bg-emerald-50/40 text-[#1F1D1A] ring-1 ring-emerald-200/70"
                          : "bg-[#FAF9F6] text-[#57524A]";

                const badge =
                  day.status === "ATRASADO"
                    ? { label: "Atrasado", cls: "bg-rose-100 text-rose-800" }
                    : day.status === "PARCIAL"
                      ? {
                          label: `Parcial ${day.studiedMinutes}m`,
                          cls: "bg-amber-100 text-amber-900",
                        }
                      : day.status === "CONCLUIDO"
                        ? {
                            label: `Feito ${day.studiedMinutes}m`,
                            cls: "bg-emerald-100 text-emerald-800",
                          }
                        : day.status === "EM_ANDAMENTO"
                          ? {
                              label: `Hoje ${day.studiedMinutes}m`,
                              cls: "bg-emerald-100 text-emerald-800",
                            }
                          : day.status === "HOJE_PENDENTE"
                            ? {
                                label: "Hoje",
                                cls: "bg-emerald-100 text-emerald-800",
                              }
                            : day.status === "ANTES_DO_PLANO"
                              ? { label: "—", cls: "bg-stone-100 text-stone-500" }
                              : {
                                  label: "Agendado",
                                  cls: "bg-stone-100 text-stone-500",
                                };

                return (
                  <div
                    key={day.key}
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-xs ${rowStyle}`}
                  >
                    <span className="w-9 shrink-0 font-mono text-[11px] font-semibold">
                      {day.short}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {day.is_simulado_day
                        ? "Simulado Integrado + Autópsia"
                        : `${day.blockA_discipline} · ${day.blockB_discipline}`}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Saúde do Caderno de Erros */}
          <div className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1F1D1A]">
                Caderno de Erros 24h / 7d / 30d
              </h2>
              <Link
                href="/erros"
                className="text-[11px] font-semibold text-emerald-800 hover:underline"
              >
                Abrir →
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-amber-50 p-2.5 ring-1 ring-amber-200">
                <p className="text-[10px] font-medium text-amber-800">
                  Vencidos
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-amber-900">
                  {errorStats.dueNow}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 p-2.5 ring-1 ring-rose-200">
                <p className="text-[10px] font-medium text-rose-800">
                  ERREI -1
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-rose-900">
                  {errorStats.penaltyActive}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5 ring-1 ring-emerald-200">
                <p className="text-[10px] font-medium text-emerald-800">
                  Consolidados
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-emerald-900">
                  {errorStats.archived}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GRADE DE ATALHOS RÁPIDOS PARA TODOS OS MÓDULOS */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#1F1D1A]">
          Acesso Rápido aos Módulos
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              href: "/hoje",
              icon: Flame,
              title: "Hoje · Timer 50/30/20",
              desc: "Playlist do dia com duração real, Modo Resgate e fila vencida.",
              badge: `${minutesToday}/${activePlan.daily_target_minutes}m`,
            },
            {
              href: "/estudio",
              icon: Headphones,
              title: "Estúdio (Mapa · Clipe · Áudio)",
              desc: "Mapa Mental, Stories narrados, Áudio-Resumo e Treino Oral.",
              badge: "Multimídia",
            },
            {
              href: "/hacker-banca",
              icon: Radar,
              title: "Hacker da Banca",
              desc: "Pesos por disciplina, pegadinhas, chute inteligente e exemplos.",
              badge: hasHackerReport ? "Gerado" : "Gerar",
            },
            {
              href: "/bateria",
              icon: Target,
              title: "Micro-Bateria IA",
              desc: "Valide a fixação (Certo/Errado ou Múltipla Escolha) e atualize o termômetro.",
              badge: `${drills.length} baterias`,
            },
            {
              href: "/discursiva",
              icon: PenTool,
              title: "Arena Discursiva",
              desc: "Treino cronometrado de 45 min, contador de 30 linhas e espelho.",
              badge: "30 linhas",
            },
            {
              href: "/desempenho",
              icon: Activity,
              title: "Desempenho & Tokens",
              desc: "Nota Líquida, Contaminação por Erro, Rebalanceamento e custo IA.",
              badge: "Métricas",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group flex items-start gap-3.5 rounded-2xl border border-[#E7E3DA] bg-white p-4 transition-all hover:border-emerald-300 hover:shadow-xs"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EEE7] text-emerald-800 group-hover:bg-emerald-800 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-bold text-[#1F1D1A]">
                      {card.title}
                    </p>
                    <span className="shrink-0 rounded-full bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#57524A]">
                      {card.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#6B655C]">
                    {card.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
