"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  GitBranch,
  GraduationCap,
  LifeBuoy,
  Lock,
  Pencil,
  PlayCircle,
  Sparkles,
  Target,
  Unlock,
} from "lucide-react";
import { StudyTimerWidget } from "@/components/study-timer-widget";
import { WeeklyCycleEditor } from "@/components/weekly-cycle-editor";
import { buildGranQuestoesUrl } from "@/lib/gran-questoes";
import {
  buildDailyPlaylist,
  calculateBlockMinutes,
  evaluateWeeklyScheduleStatus,
  formatDurationShort,
  generateDefaultWeeklyCycle,
  getBrazilWeekdayKey,
  isSundayLockActive,
  WEEKDAY_META,
} from "@/lib/mentor-engine";
import type {
  BlockCode,
  CourseMapping,
  ErrorNotebookEntry,
  StudyPlan,
  StudySession,
  SyllabusTopic,
} from "@/types/database";
import {
  logStudySessionAction,
  quickAdvanceReviewAction,
  toggleLessonCompletedAction,
  updateCourseMappingLinkAction,
} from "./today-actions";

const BLOCK_LABELS: Record<
  BlockCode,
  { short: string; title: string; accent: string }
> = {
  A_ESPECIFICO: {
    short: "Bloco A",
    title: "Núcleo Específico",
    accent: "text-sky-700 border-sky-300 bg-sky-50/90",
  },
  B_BASICO_JURIDICO: {
    short: "Bloco B",
    title: "Básico & Jurídico",
    accent: "text-indigo-700 border-indigo-300 bg-indigo-50/90",
  },
  C_REVISAO_ERROS: {
    short: "Bloco C",
    title: "Revisão 24h/7d/30d",
    accent: "text-emerald-700 border-emerald-300 bg-emerald-50/90",
  },
  RESGATE: {
    short: "Resgate",
    title: "Modo Resgate Anti-Abandono",
    accent: "text-amber-800 border-amber-300 bg-amber-50/90",
  },
};

export function TodayClient({
  activePlan,
  topics,
  mappings,
  todaySessions,
  weekSessions = [],
  dueErrors,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  mappings: CourseMapping[];
  todaySessions: StudySession[];
  weekSessions?: StudySession[];
  dueErrors: ErrorNotebookEntry[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const blocks = useMemo(() => {
    if (!activePlan) return calculateBlockMinutes(180, 50, 30, 20);
    return calculateBlockMinutes(
      activePlan.daily_target_minutes,
      activePlan.ratio_specific,
      activePlan.ratio_basic,
      activePlan.ratio_review
    );
  }, [activePlan]);

  const [rescueMode, setRescueMode] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<BlockCode>("A_ESPECIFICO");
  const [selectedTopicId, setSelectedTopicId] = useState<string>("");
  const [sessionFeedback, setSessionFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // Meta em minutos do bloco selecionado
  const plannedMinutesForBlock = useMemo(() => {
    if (selectedBlock === "RESGATE") {
      return activePlan?.rescue_mode_minutes ?? 60;
    }
    if (selectedBlock === "A_ESPECIFICO") return blocks.blockA;
    if (selectedBlock === "B_BASICO_JURIDICO") return blocks.blockB;
    return blocks.blockC;
  }, [selectedBlock, blocks, activePlan]);

  // Flashcards da fila de revisão
  const [revealedErrorIds, setRevealedErrorIds] = useState<Set<string>>(
    () => new Set()
  );

  // Edição inline do link exato da aula do dia
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [editLessonTitle, setEditLessonTitle] = useState("");
  const [editLessonUrl, setEditLessonUrl] = useState("");
  const [editLessonError, setEditLessonError] = useState<string | null>(null);

  // Playlist Inteligente do Dia (baseada na duração real das aulas sincronizadas)
  const [playlistMedia, setPlaylistMedia] = useState<"VIDEO" | "PDF" | "ALL">(
    "VIDEO"
  );
  const [playlistDiscipline, setPlaylistDiscipline] = useState<string>("");

  // Ciclo Semanal Rotativo (Seg–Dom)
  const todayWeekdayKey = getBrazilWeekdayKey();
  const [selectedWeekdayKey, setSelectedWeekdayKey] =
    useState<string>(todayWeekdayKey);
  const [showCycleEditor, setShowCycleEditor] = useState(false);

  const weeklyCycle = useMemo(() => {
    const saved = activePlan?.weekly_cycle;
    if (saved && Object.keys(saved).length > 0) return saved;
    return generateDefaultWeeklyCycle(topics);
  }, [activePlan?.weekly_cycle, topics]);

  const weeklySchedule = useMemo(
    () =>
      evaluateWeeklyScheduleStatus({
        weeklyCycle,
        weekSessions: weekSessions.length > 0 ? weekSessions : todaySessions,
        dailyTargetMinutes: activePlan?.daily_target_minutes ?? 180,
        planCreatedAt: activePlan?.created_at ?? null,
      }),
    [
      weeklyCycle,
      weekSessions,
      todaySessions,
      activePlan?.daily_target_minutes,
      activePlan?.created_at,
    ]
  );

  const currentDayPlan = weeklyCycle[selectedWeekdayKey];
  const scheduledDisciplineForBlock =
    selectedBlock === "A_ESPECIFICO"
      ? currentDayPlan?.blockA_discipline
      : selectedBlock === "B_BASICO_JURIDICO"
        ? currentDayPlan?.blockB_discipline
        : undefined;

  const hasSyncedPlaylist = useMemo(
    () => mappings.some((m) => (m.duration_seconds ?? 0) > 0),
    [mappings]
  );

  const courseDisciplines = useMemo(() => {
    const set = new Set<string>();
    for (const m of mappings) {
      if (m.discipline_name) set.add(m.discipline_name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [mappings]);

  const effectivePlaylistDiscipline = useMemo(() => {
    if (
      playlistDiscipline &&
      (playlistDiscipline === "ALL" ||
        courseDisciplines.includes(playlistDiscipline))
    ) {
      return playlistDiscipline;
    }
    if (courseDisciplines.length === 0) return "ALL";

    // Tenta alinhar automaticamente com a disciplina programada no Ciclo Semanal de hoje
    if (scheduledDisciplineForBlock) {
      const target = scheduledDisciplineForBlock.toLowerCase();
      const matched = courseDisciplines.find(
        (d) =>
          d.toLowerCase().includes(target) || target.includes(d.toLowerCase())
      );
      if (matched) return matched;
    }

    if (selectedBlock === "A_ESPECIFICO") {
      const espec = courseDisciplines.find((d) =>
        d.toLowerCase().includes("espec")
      );
      if (espec) return espec;
    }
    return courseDisciplines[0];
  }, [
    playlistDiscipline,
    courseDisciplines,
    selectedBlock,
    scheduledDisciplineForBlock,
  ]);

  const dailyPlaylist = useMemo(
    () =>
      buildDailyPlaylist({
        lessons: mappings,
        plannedMinutes: plannedMinutesForBlock,
        reservePracticeMinutes:
          selectedBlock === "A_ESPECIFICO"
            ? 15
            : selectedBlock === "B_BASICO_JURIDICO"
              ? 10
              : 0,
        disciplineName: effectivePlaylistDiscipline,
        mediaFilter: playlistMedia,
      }),
    [
      mappings,
      plannedMinutesForBlock,
      selectedBlock,
      effectivePlaylistDiscipline,
      playlistMedia,
    ]
  );

  // Tópicos filtrados e ordenados (Vermelho e Prioridade Alta primeiro)
  const blockTopics = useMemo(() => {
    const areaWanted =
      selectedBlock === "A_ESPECIFICO"
        ? "ESPECIFICO"
        : selectedBlock === "B_BASICO_JURIDICO"
          ? "BASICO_JURIDICO"
          : null;

    const filtered = areaWanted
      ? topics.filter((t) => t.area === areaWanted)
      : topics;

    const thermoRank: Record<string, number> = {
      VERMELHO: 0,
      AMARELO: 1,
      NEUTRO: 2,
      VERDE: 3,
    };
    const prioRank: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };

    return [...filtered].sort((a, b) => {
      // Prioriza primeiro a disciplina escalada no Ciclo Semanal para o dia selecionado
      if (scheduledDisciplineForBlock) {
        const sched = scheduledDisciplineForBlock.toLowerCase();
        const aMatch =
          a.discipline.toLowerCase().includes(sched) ||
          sched.includes(a.discipline.toLowerCase());
        const bMatch =
          b.discipline.toLowerCase().includes(sched) ||
          sched.includes(b.discipline.toLowerCase());
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
      }

      const tDiff = (thermoRank[a.thermometer] ?? 9) - (thermoRank[b.thermometer] ?? 9);
      if (tDiff !== 0) return tDiff;
      return (prioRank[a.priority] ?? 9) - (prioRank[b.priority] ?? 9);
    });
  }, [topics, selectedBlock, scheduledDisciplineForBlock]);

  const effectiveTopicId = useMemo(() => {
    if (selectedTopicId && blockTopics.some((t) => t.id === selectedTopicId)) {
      return selectedTopicId;
    }
    return blockTopics[0]?.id ?? "";
  }, [selectedTopicId, blockTopics]);

  const activeTopic = useMemo(
    () => topics.find((t) => t.id === effectiveTopicId) ?? null,
    [topics, effectiveTopicId]
  );

  const linkedLessons = useMemo(() => {
    if (!effectiveTopicId) return [];
    return mappings.filter((m) => m.topic_id === effectiveTopicId);
  }, [mappings, effectiveTopicId]);

  const bridgeTopic = useMemo(() => {
    return (
      topics.find(
        (t) => t.is_cross_domain_bridge && t.thermometer !== "VERDE"
      ) ??
      topics.find((t) => t.is_cross_domain_bridge) ??
      null
    );
  }, [topics]);

  const totalMinutesDoneToday = useMemo(
    () => todaySessions.reduce((acc, s) => acc + s.actual_minutes, 0),
    [todaySessions]
  );

  const minutesByBlockToday = useMemo(() => {
    const acc: Record<BlockCode, number> = {
      A_ESPECIFICO: 0,
      B_BASICO_JURIDICO: 0,
      C_REVISAO_ERROS: 0,
      RESGATE: 0,
    };
    for (const s of todaySessions) {
      acc[s.block_code] = (acc[s.block_code] ?? 0) + s.actual_minutes;
    }
    return acc;
  }, [todaySessions]);

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs p-8 text-center">
        <Flame className="mx-auto h-9 w-9 text-emerald-700" />
        <h1 className="mt-3 text-xl font-bold text-stone-900">
          Bem-vindo ao AprovaIA
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-stone-600">
          Configure seu concurso alvo, banca organizadora e carga horária
          líquida 50/30/20 no Onboarding para destravar sua central de execução
          diária.
        </p>
        <Link
          href="/onboarding"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <Sparkles className="h-4 w-4" />
          <span>Iniciar Onboarding Agora</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const dailyGoal = rescueMode
    ? activePlan.rescue_mode_minutes
    : activePlan.daily_target_minutes;
  const progressPct = Math.min(
    100,
    Math.round((totalMinutesDoneToday / Math.max(1, dailyGoal)) * 100)
  );
  const sundayLocked = isSundayLockActive(activePlan.lock_schedule_until_sunday);

  function handleSelectBlock(block: BlockCode) {
    setSelectedBlock(block);
    setSessionFeedback(null);
  }

  function handleToggleRescue() {
    const next = !rescueMode;
    setRescueMode(next);
    setSelectedBlock(next ? "RESGATE" : "A_ESPECIFICO");
    setSessionFeedback(null);
  }

  async function handleSaveSession(
    computedMinutes: number,
    notes: string
  ): Promise<boolean> {
    if (!activePlan) return false;
    setSessionFeedback(null);

    if (!computedMinutes || computedMinutes < 1) {
      setSessionFeedback({
        type: "error",
        text: "Rode o cronômetro ou informe os minutos estudados para salvar.",
      });
      return false;
    }

    const res = await logStudySessionAction({
      planId: activePlan.id,
      topicId:
        selectedBlock === "A_ESPECIFICO" ||
        selectedBlock === "B_BASICO_JURIDICO"
          ? effectiveTopicId || null
          : null,
      blockCode: selectedBlock,
      plannedMinutes: plannedMinutesForBlock,
      actualMinutes: computedMinutes,
      notes,
    });

    if (res.error) {
      setSessionFeedback({ type: "error", text: res.error });
      return false;
    }

    setSessionFeedback({
      type: "success",
      text: `Sessão de ${computedMinutes} min registrada em ${BLOCK_LABELS[selectedBlock].short}!`,
    });
    router.refresh();
    return true;
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Escudo Anti-Overengineering + Modo Resgate */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
              <Flame className="h-3.5 w-3.5" />
              {activePlan.title} · {activePlan.banca_name}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                sundayLocked
                  ? "bg-[#F5F3EE] text-stone-700 ring-stone-200"
                  : "bg-emerald-50/90 text-emerald-800 ring-emerald-200"
              }`}
            >
              {sundayLocked ? (
                <>
                  <Lock className="h-3 w-3 text-amber-700" />
                  <span>Escudo Ativo (Execução Seg–Sáb)</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3 text-emerald-700" />
                  <span>Domingo: Ajuste Semanal Liberado</span>
                </>
              )}
            </span>
          </div>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-stone-900">
            Hoje — Execução Líquida
          </h1>
          <p className="mt-0.5 text-xs text-stone-600">
            Meta do dia:{" "}
            <strong className="text-stone-800">
              {totalMinutesDoneToday} / {dailyGoal} min
            </strong>{" "}
            ({progressPct}%) · Regra {activePlan.ratio_specific}/
            {activePlan.ratio_basic}/{activePlan.ratio_review}
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleRescue}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ring-1 transition-colors ${
            rescueMode
              ? "bg-amber-600 text-white ring-amber-400"
              : "bg-amber-50/90 text-amber-800 ring-amber-200 hover:bg-amber-100/80"
          }`}
        >
          <LifeBuoy className="h-4 w-4" />
          <span>
            {rescueMode
              ? `Modo Resgate Ativo (${activePlan.rescue_mode_minutes}m)`
              : `Dia Apertado? Modo Resgate (${activePlan.rescue_mode_minutes}m)`}
          </span>
        </button>
      </div>

      {/* Barra de progresso da meta diária */}
      <div className="space-y-1.5">
        <div className="h-2.5 overflow-hidden rounded-full bg-[#F5F3EE] ring-1 ring-stone-200">
          <div
            className={`h-full rounded-full transition-all ${
              rescueMode ? "bg-amber-400" : "bg-emerald-500"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {rescueMode && (
          <p className="text-xs text-amber-800">
            Modo Resgate ativado: matéria nova suspensa hoje. Foque em zerar a
            fila vencida (24h/7d) abaixo + 15 questões rápidas. Zero acúmulo de
            dívida amanhã.
          </p>
        )}
      </div>

      {/* ALERTA DE CONTEÚDOS ATRASADOS NA SEMANA */}
      {weeklySchedule.overdueDays.length > 0 && (
        <section className="rounded-2xl border border-rose-200 bg-rose-50/85 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-rose-950">
                  Você tem {weeklySchedule.overdueDays.length}{" "}
                  {weeklySchedule.overdueDays.length === 1
                    ? "dia atrasado"
                    : "dias atrasados"}{" "}
                  nesta semana (déficit de{" "}
                  <span className="font-mono">
                    {formatDurationShort(weeklySchedule.totalDeficitMinutes * 60)}
                  </span>
                  )
                </p>
                <p className="text-[11px] leading-relaxed text-rose-900/90">
                  Clique em qualquer dia atrasado abaixo para carregar a
                  playlist daquela matéria agora, ou ative o{" "}
                  <strong>Modo Resgate</strong> para retomar sem sobrecarga.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {weeklySchedule.overdueDays.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedWeekdayKey(d.key)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                    selectedWeekdayKey === d.key
                      ? "bg-rose-700 text-white"
                      : "bg-white text-rose-900 ring-1 ring-rose-300 hover:bg-rose-100"
                  }`}
                >
                  {d.short}: {d.status === "ATRASADO" ? "Atrasado (0m)" : `${d.studiedMinutes}m`}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* STRIP DO CICLO SEMANAL ROTATIVO (SEG–DOM) */}
      <section className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-700" />
            <span className="text-xs font-bold text-[#1F1D1A]">
              Ciclo Semanal Rotativo
            </span>
            {currentDayPlan && (
              <span className="text-[11px] text-[#6B655C]">
                · A: <strong className="text-sky-900">{currentDayPlan.blockA_discipline}</strong>{" "}
                | B: <strong className="text-indigo-900">{currentDayPlan.blockB_discipline}</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <a
              href={buildGranQuestoesUrl(
                "questoes",
                currentDayPlan?.is_simulado_day
                  ? undefined
                  : `${currentDayPlan?.blockA_discipline ?? ""} ${activePlan.banca_name}`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
            >
              <span>Gran Questões</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => setShowCycleEditor((v) => !v)}
              className="text-[11px] font-semibold text-emerald-800 hover:underline"
            >
              {showCycleEditor ? "Fechar Editor" : "Configurar Ciclo Seg–Dom"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {weeklySchedule.days.map((day) => {
            const isToday = day.key === todayWeekdayKey;
            const isSelected = day.key === selectedWeekdayKey;

            const statusBadge =
              day.status === "ATRASADO"
                ? { text: "Atrasado", cls: "text-rose-700" }
                : day.status === "PARCIAL"
                  ? { text: `Parcial`, cls: "text-amber-700" }
                  : day.status === "CONCLUIDO"
                    ? { text: "Feito", cls: "text-emerald-700" }
                    : isToday
                      ? { text: "Hoje", cls: "text-emerald-800" }
                      : { text: "Agend.", cls: "text-[#8A8377]" };

            return (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedWeekdayKey(day.key)}
                className={`rounded-xl border px-1.5 py-2 text-center transition-all ${
                  isSelected
                    ? "border-emerald-400 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-300"
                    : day.status === "ATRASADO"
                      ? "border-rose-200 bg-rose-50/80 text-rose-950 hover:bg-rose-100/70"
                      : day.status === "PARCIAL"
                        ? "border-amber-200 bg-amber-50/70 text-amber-950 hover:bg-amber-100/60"
                        : day.status === "CONCLUIDO"
                          ? "border-emerald-200/80 bg-emerald-50/40 text-emerald-950 hover:bg-emerald-50"
                          : "border-[#E7E3DA] bg-[#FAF9F6] text-[#57524A] hover:bg-[#F1EEE7]"
                }`}
              >
                <p className="text-[11px] font-bold">
                  {day.short}
                  {isToday ? " ·" : ""}
                </p>
                <p className="mt-0.5 truncate text-[9px] text-[#6B655C]">
                  {day.is_simulado_day
                    ? "Simulado"
                    : day.blockA_discipline || "—"}
                </p>
                <p
                  className={`mt-1 font-mono text-[9px] font-bold uppercase ${statusBadge.cls}`}
                >
                  {statusBadge.text}
                </p>
              </button>
            );
          })}
        </div>

        {currentDayPlan?.is_simulado_day && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950">
            <span>
              <strong>Dia de Simulado Integrado:</strong> faça 60–80 questões
              cronometradas e rode a autópsia semanal.
            </span>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildGranQuestoesUrl("simulados")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100/60"
              >
                <span>Simulados Gran</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <Link
                href="/bateria"
                className="rounded-lg bg-indigo-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-800"
              >
                Registrar Simulado
              </Link>
              <Link
                href="/desempenho"
                className="rounded-lg bg-white px-3 py-1 text-[11px] font-semibold text-indigo-900 ring-1 ring-indigo-200 hover:bg-indigo-50"
              >
                Rebalancear Semana
              </Link>
            </div>
          </div>
        )}

        {showCycleEditor && (
          <div className="pt-2">
            <WeeklyCycleEditor
              planId={activePlan.id}
              initialCycle={activePlan.weekly_cycle}
              topics={topics}
              onSaved={() => setShowCycleEditor(false)}
            />
          </div>
        )}
      </section>

      {/* Cards Seletores dos Blocos 50/30/20 */}
      {!rescueMode && (
        <div className="grid gap-3 md:grid-cols-3">
          {(
            [
              {
                code: "A_ESPECIFICO" as const,
                planned: blocks.blockA,
                pct: activePlan.ratio_specific,
                desc: "Núcleo Específico + Micro-Bateria",
              },
              {
                code: "B_BASICO_JURIDICO" as const,
                planned: blocks.blockB,
                pct: activePlan.ratio_basic,
                desc: "Base Jurídica, Lei Seca & Básicas",
              },
              {
                code: "C_REVISAO_ERROS" as const,
                planned: blocks.blockC,
                pct: activePlan.ratio_review,
                desc: "Revisão Espaçada 24h/7d/30d",
              },
            ] as const
          ).map((b) => {
            const done = minutesByBlockToday[b.code];
            const isSelected = selectedBlock === b.code;
            const info = BLOCK_LABELS[b.code];

            return (
              <button
                key={b.code}
                type="button"
                onClick={() => handleSelectBlock(b.code)}
                className={`rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? `${info.accent} ring-1 ring-inset`
                    : "border-stone-200 bg-white shadow-xs hover:border-stone-300"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider">
                    {info.short} · {b.pct}%
                  </span>
                  <span className="text-stone-600">
                    {done}/{b.planned}m
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-stone-900">
                  {info.title}
                </p>
                <p className="mt-0.5 text-[11px] text-stone-600">{b.desc}</p>
              </button>
            );
          })}
        </div>
      )}

      {/* Grade Principal: Timer à esquerda + Fila de Revisão & Caso Rápido à direita */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* TIMER LÍQUIDO */}
        <section className="space-y-5 rounded-2xl border border-stone-200 bg-white shadow-xs p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {BLOCK_LABELS[selectedBlock].short} · Meta{" "}
                {plannedMinutesForBlock} min
              </span>
              <h2 className="text-base font-bold text-stone-900">
                Cronômetro de Tempo Líquido
              </h2>
            </div>
            <Link
              href={
                effectiveTopicId
                  ? `/bateria?topicId=${effectiveTopicId}`
                  : "/bateria"
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-emerald-800 ring-1 ring-stone-200 hover:bg-[#F5F3EE]"
            >
              <Target className="h-3.5 w-3.5" />
              <span>Validar em Micro-Bateria</span>
            </Link>
          </div>

          {/* Seletor de Tópico (para Blocos A e B) */}
          {(selectedBlock === "A_ESPECIFICO" ||
            selectedBlock === "B_BASICO_JURIDICO") && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-stone-600">
                Tópico alvo (ordenado por Termômetro Vermelho e Prioridade Alta)
              </label>
              <select
                value={effectiveTopicId}
                onChange={(e) => setSelectedTopicId(e.target.value)}
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
              >
                {blockTopics.length === 0 ? (
                  <option value="">
                    Nenhum tópico cadastrado nesta área (importe no Onboarding)
                  </option>
                ) : (
                  blockTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.thermometer}] {t.discipline} — {t.topic}
                    </option>
                  ))
                )}
              </select>

              {/* Aula Vinculada do Cursinho + Estudo Reverso */}
              {activeTopic && (
                <div className="rounded-xl border border-stone-200 bg-[#F5F3EE] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-stone-700">
                      Estudo Reverso:{" "}
                      <strong className="text-emerald-800">
                        {activeTopic.net_accuracy_pct >= 80
                          ? "≥80% — pule PDF extenso, faça questões!"
                          : activeTopic.net_accuracy_pct >= 65
                            ? "65–79% — ataque cirúrgico nos subtópicos errados"
                            : "Base / Inicial — estude a aula vinculada abaixo"}
                      </strong>
                    </span>
                  </div>

                  {/* PLAYLIST AUTOMÁTICA DO DIA POR TEMPO PLANEJADO */}
                  {hasSyncedPlaylist ? (
                    <div className="mt-3 space-y-3 border-t border-stone-200 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-stone-900">
                            Playlist Planejada para Hoje ({plannedMinutesForBlock}{" "}
                            min)
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {dailyPlaylist.todayItems.length}{" "}
                            {dailyPlaylist.todayItems.length === 1
                              ? "aula"
                              : "aulas"}{" "}
                            ·{" "}
                            <strong className="font-mono text-emerald-800">
                              {Math.round(
                                dailyPlaylist.totalPlannedSeconds / 60
                              )}{" "}
                              min
                            </strong>{" "}
                            de {plannedMinutesForBlock} min
                            {dailyPlaylist.remainingBudgetSeconds >= 300 && (
                              <span>
                                {" "}
                                (+
                                {Math.round(
                                  dailyPlaylist.remainingBudgetSeconds / 60
                                )}{" "}
                                min livres p/ Micro-Bateria)
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={effectivePlaylistDiscipline}
                            onChange={(e) =>
                              setPlaylistDiscipline(e.target.value)
                            }
                            className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-800"
                          >
                            {courseDisciplines.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                            <option value="ALL">Todas as disciplinas</option>
                          </select>

                          <div className="flex rounded-lg bg-[#F1EEE7] p-0.5 ring-1 ring-stone-200">
                            {(
                              [
                                { id: "VIDEO", label: "Vídeos" },
                                { id: "PDF", label: "PDFs" },
                                { id: "ALL", label: "Tudo" },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setPlaylistMedia(m.id)}
                                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                  playlistMedia === m.id
                                    ? "bg-white text-emerald-900 shadow-xs"
                                    : "text-stone-500 hover:text-stone-800"
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {dailyPlaylist.todayItems.length === 0 ? (
                        <p className="rounded-lg bg-emerald-50 p-2.5 text-[11px] text-emerald-900 ring-1 ring-emerald-200">
                          Todas as aulas deste filtro já foram concluídas (
                          {dailyPlaylist.completedInScope}/
                          {dailyPlaylist.totalInScope})! Troque a disciplina ou
                          o filtro acima.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {dailyPlaylist.todayItems.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 ring-1 ring-stone-200/80"
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-2">
                                <button
                                  type="button"
                                  title="Marcar aula como concluída"
                                  disabled={isPending}
                                  onClick={() => {
                                    startTransition(async () => {
                                      await toggleLessonCompletedAction(
                                        item.id,
                                        true
                                      );
                                      router.refresh();
                                    });
                                  }}
                                  className="mt-0.5 shrink-0 text-stone-400 hover:text-emerald-700"
                                >
                                  <Circle className="h-4 w-4" />
                                </button>

                                <div className="min-w-0 flex-1">
                                  {item.course_url ? (
                                    <a
                                      href={item.course_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex max-w-full items-center gap-1.5 text-xs font-semibold text-sky-900 hover:underline"
                                    >
                                      {item.material_type === "PDF" ? (
                                        <FileText className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                                      ) : (
                                        <PlayCircle className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                      )}
                                      <span className="truncate">
                                        {item.lesson_title}
                                      </span>
                                      <ExternalLink className="h-3 w-3 shrink-0 text-sky-700" />
                                    </a>
                                  ) : (
                                    <span className="text-xs font-semibold text-stone-800">
                                      {item.lesson_title}
                                    </span>
                                  )}
                                  {item.module_title && (
                                    <p className="truncate text-[10px] text-stone-500">
                                      {item.module_title}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <span className="shrink-0 rounded-md bg-[#F5F3EE] px-2 py-0.5 font-mono text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200">
                                {formatDurationShort(item.duration_seconds)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                        <span>
                          Progresso na disciplina:{" "}
                          <strong className="text-stone-700">
                            {dailyPlaylist.completedInScope}/
                            {dailyPlaylist.totalInScope}
                          </strong>{" "}
                          aulas concluídas
                        </span>
                        <a
                          href={`https://questoes.grancursosonline.com.br/questoes-de-concursos?q=${encodeURIComponent(`${effectivePlaylistDiscipline} ${activePlan.banca_name}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                        >
                          <span>Gran Questões ({effectivePlaylistDiscipline})</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ) : linkedLessons.length > 0 ? (
                    <div className="mt-2 space-y-1.5 border-t border-stone-200 pt-2">
                      {linkedLessons.map((lesson) => {
                        const isEditing = editingLessonId === lesson.id;
                        return (
                          <div key={lesson.id} className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {lesson.course_url ? (
                                <a
                                  href={lesson.course_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="group inline-flex min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900 ring-1 ring-sky-200 hover:bg-sky-100"
                                >
                                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                                  <span className="truncate">
                                    {lesson.lesson_title}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0 text-sky-700 opacity-75 group-hover:opacity-100" />
                                </a>
                              ) : (
                                <span className="flex min-w-0 flex-1 items-center gap-1.5 text-stone-700">
                                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                                  <span className="truncate font-medium">
                                    {lesson.lesson_title}
                                  </span>
                                </span>
                              )}
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  title="Editar nome ou link exato desta aula"
                                  onClick={() => {
                                    if (isEditing) {
                                      setEditingLessonId(null);
                                      setEditLessonError(null);
                                    } else {
                                      setEditingLessonId(lesson.id);
                                      setEditLessonTitle(lesson.lesson_title);
                                      setEditLessonUrl(lesson.course_url ?? "");
                                      setEditLessonError(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-[#F1EEE7] hover:text-stone-900"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>Editar</span>
                                </button>
                                <a
                                  href={`https://questoes.grancursosonline.com.br/questoes-de-concursos?q=${encodeURIComponent(`${activeTopic.discipline} ${activeTopic.topic} ${activePlan.banca_name}`)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                >
                                  <span>Gran Questões</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>

                            {isEditing && (
                              <div className="space-y-2 rounded-lg border border-sky-200 bg-white p-2.5">
                                <p className="text-[11px] text-stone-500">
                                  Abra a aula específica no Gran, copie a URL da
                                  barra do navegador e cole abaixo para ir direto
                                  a ela da próxima vez:
                                </p>
                                <input
                                  type="text"
                                  value={editLessonTitle}
                                  onChange={(e) =>
                                    setEditLessonTitle(e.target.value)
                                  }
                                  placeholder="Nome da aula (ex.: Aula 01 - Princípios Forenses)"
                                  className="w-full rounded border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-900"
                                />
                                <input
                                  type="url"
                                  value={editLessonUrl}
                                  onChange={(e) =>
                                    setEditLessonUrl(e.target.value)
                                  }
                                  placeholder="https://www.grancursosonline.com.br/aluno/..."
                                  className="w-full rounded border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-900"
                                />
                                {editLessonError && (
                                  <p className="text-[11px] text-rose-700">
                                    {editLessonError}
                                  </p>
                                )}
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingLessonId(null)}
                                    className="rounded px-2.5 py-1 text-[11px] text-stone-500 hover:text-stone-800"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => {
                                      setEditLessonError(null);
                                      startTransition(async () => {
                                        const res =
                                          await updateCourseMappingLinkAction({
                                            mappingId: lesson.id,
                                            lessonTitle: editLessonTitle,
                                            courseUrl: editLessonUrl,
                                          });
                                        if (res.error) {
                                          setEditLessonError(res.error);
                                          return;
                                        }
                                        setEditingLessonId(null);
                                        router.refresh();
                                      });
                                    }}
                                    className="rounded bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                  >
                                    Salvar Link Direto
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-stone-500">
                      Nenhuma aula do cursinho vinculada a este tópico. Vincule
                      em{" "}
                      <Link
                        href="/edital"
                        className="text-sky-700 hover:underline"
                      >
                        /edital
                      </Link>
                      .
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Widget Isolado do Relógio (zero re-render no resto da página) */}
          <StudyTimerWidget
            blockCode={selectedBlock}
            plannedMinutes={plannedMinutesForBlock}
            rescueMode={rescueMode}
            isSaving={isPending}
            feedback={sessionFeedback}
            onSaveSession={handleSaveSession}
          />
        </section>

        {/* COLUNA DIREITA: FILA DE REVISÃO 24h/7d/30d + CASO RÁPIDO + LOG DO DIA */}
        <div className="space-y-5 lg:col-span-5">
          {/* Fila de Revisão Vencida */}
          <section className="rounded-2xl border border-stone-200 bg-white shadow-xs p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-700" />
                <h2 className="text-sm font-semibold text-stone-900">
                  Fila de Revisão Hoje ({dueErrors.length})
                </h2>
              </div>
              <Link
                href="/erros"
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Abrir Caderno →
              </Link>
            </div>

            {dueErrors.length === 0 ? (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-emerald-50/60 p-3.5 text-xs text-emerald-900 ring-1 ring-emerald-500/20">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Nenhum card vencido agora! Quando errar ou deixar em branco na
                  Micro-Bateria, os cards aparecerão aqui.
                </span>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {dueErrors.slice(0, 4).map((err) => {
                  const revealed = revealedErrorIds.has(err.id);
                  return (
                    <div
                      key={err.id}
                      className="space-y-2.5 rounded-xl border border-stone-200 bg-[#F5F3EE] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-800">
                          {err.discipline}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              err.outcome_type === "ERREI_COM_PENALIDADE"
                                ? "bg-rose-100/80 text-rose-800"
                                : "bg-amber-100/80 text-amber-800"
                            }`}
                          >
                            {err.outcome_type === "ERREI_COM_PENALIDADE"
                              ? "ERREI -1"
                              : "BRANCO 0"}
                          </span>
                          <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] text-stone-700">
                            {err.review_stage}
                          </span>
                        </div>
                      </div>

                      <p className="text-stone-700">
                        <strong className="text-rose-800">Veneno:</strong>{" "}
                        {err.poison_assertion}
                      </p>

                      {revealed ? (
                        <div className="space-y-2.5 border-t border-stone-200 pt-2">
                          <p className="text-emerald-900">
                            <strong className="text-emerald-700">
                              Regra de Ouro:
                            </strong>{" "}
                            {err.golden_rule}
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                startTransition(async () => {
                                  await quickAdvanceReviewAction(err.id, true);
                                  router.refresh();
                                });
                              }}
                              className="rounded-lg bg-emerald-100/80 py-1.5 font-semibold text-emerald-800 ring-1 ring-emerald-300 hover:bg-emerald-500/30"
                            >
                              Acertei (Avançar)
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                startTransition(async () => {
                                  await quickAdvanceReviewAction(err.id, false);
                                  router.refresh();
                                });
                              }}
                              className="rounded-lg bg-rose-100/80 py-1.5 font-semibold text-rose-800 ring-1 ring-rose-300 hover:bg-rose-500/30"
                            >
                              Errei (Reset 24h)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedErrorIds((prev) => {
                              const next = new Set(prev);
                              next.add(err.id);
                              return next;
                            })
                          }
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 hover:underline"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Revelar Regra de Ouro</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Caso Rápido do Dia [PONTE INTERDISCIPLINAR] */}
          <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
            <div className="flex items-center gap-2 text-amber-800">
              <GitBranch className="h-4 w-4" />
              <h2 className="text-sm font-semibold">
                Caso Rápido · Ponte Interdisciplinar
              </h2>
            </div>
            {bridgeTopic ? (
              <div className="mt-2 space-y-2 text-xs">
                <p className="font-semibold text-stone-900">
                  {bridgeTopic.discipline} — {bridgeTopic.topic}
                </p>
                <p className="text-stone-600">
                  Tema híbrido de alta pontuação. Treine 2 itens interdisciplinares
                  ou um estudo de caso de 30 linhas.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={`/bateria?topicId=${bridgeTopic.id}`}
                    className="rounded-lg bg-amber-100/80 px-3 py-1.5 font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-500/30"
                  >
                    Micro-Bateria Híbrida
                  </Link>
                  <Link
                    href={`/discursiva?topicId=${bridgeTopic.id}`}
                    className="rounded-lg bg-[#F5F3EE] px-3 py-1.5 font-medium text-stone-800 ring-1 ring-stone-200 hover:bg-stone-200"
                  >
                    Arena Discursiva (30 linhas)
                  </Link>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-600">
                Marque tópicos híbridos com{" "}
                <strong>[PONTE INTERDISCIPLINAR]</strong> em{" "}
                <Link href="/edital" className="text-amber-800 hover:underline">
                  /edital
                </Link>{" "}
                para treinar cenários práticos aqui.
              </p>
            )}
          </section>

          {/* Sessões Registradas Hoje */}
          <section className="rounded-2xl border border-stone-200 bg-white shadow-xs p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-stone-600" />
              <h2 className="text-sm font-semibold text-stone-900">
                Sessões Registradas Hoje ({todaySessions.length})
              </h2>
            </div>
            {todaySessions.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">
                Nenhuma sessão salva hoje ainda. Inicie o timer para registrar
                suas horas líquidas.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {todaySessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-lg bg-[#F5F3EE] px-3 py-2 ring-1 ring-stone-200"
                  >
                    <div>
                      <span className="font-semibold text-stone-800">
                        {BLOCK_LABELS[s.block_code].short}
                      </span>
                      {s.notes && (
                        <p className="text-[11px] text-stone-500">{s.notes}</p>
                      )}
                    </div>
                    <span className="font-mono font-bold text-emerald-800">
                      +{s.actual_minutes} min
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
