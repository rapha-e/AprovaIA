import type {
  CourseMapping,
  SyllabusTopic,
  ThermometerStatus,
  TopicStatus,
  WeeklyCycleConfig,
} from "@/types/database";

export interface DrillMetrics {
  totalItems: number;
  answeredItems: number;
  netScore: number;
  netAccuracyPct: number;
  errorContaminationPct: number;
  blankRatePct: number;
  thermometer: ThermometerStatus;
  recommendedStatus: TopicStatus;
  studyProtocol: "PULAR_TEORIA_SO_REVISAO" | "ESTUDO_CIRURGICO" | "AULA_PDF_COMPLETO";
  calibrationAlert: string | null;
}

export function calculateBlockMinutes(
  dailyTargetMinutes: number,
  ratioSpecific = 50,
  ratioBasic = 30,
  ratioReview = 20
) {
  const blockA = Math.round((dailyTargetMinutes * ratioSpecific) / 100);
  const blockB = Math.round((dailyTargetMinutes * ratioBasic) / 100);
  const blockC = Math.max(0, dailyTargetMinutes - blockA - blockB);

  return {
    blockA,
    blockB,
    blockC,
    total: blockA + blockB + blockC,
  };
}

export function evaluateDrillMetrics(params: {
  correct: number;
  wrong: number;
  blank: number;
  penaltyFactor: number;
}): DrillMetrics {
  const { correct, wrong, blank, penaltyFactor } = params;
  const totalItems = correct + wrong + blank;
  const answeredItems = correct + wrong;

  if (totalItems === 0) {
    return {
      totalItems: 0,
      answeredItems: 0,
      netScore: 0,
      netAccuracyPct: 0,
      errorContaminationPct: 0,
      blankRatePct: 0,
      thermometer: "NEUTRO",
      recommendedStatus: "NAO_INICIADO",
      studyProtocol: "AULA_PDF_COMPLETO",
      calibrationAlert: null,
    };
  }

  const netScore = Number((correct - wrong * penaltyFactor).toFixed(2));
  const netAccuracyPct = Number(((netScore / totalItems) * 100).toFixed(1));
  const errorContaminationPct =
    answeredItems > 0 ? Number(((wrong / answeredItems) * 100).toFixed(1)) : 0;
  const blankRatePct = Number(((blank / totalItems) * 100).toFixed(1));

  // Termômetro Semafórico
  let thermometer: ThermometerStatus = "VERMELHO";
  if (netAccuracyPct >= 80) {
    thermometer = "VERDE";
  } else if (netAccuracyPct >= 60) {
    thermometer = "AMARELO";
  }

  // Gatilho de Estudo Reverso (80% / 65%)
  let studyProtocol: DrillMetrics["studyProtocol"] = "AULA_PDF_COMPLETO";
  let recommendedStatus: TopicStatus = "EM_ANDAMENTO";

  if (netAccuracyPct >= 80) {
    studyProtocol = "PULAR_TEORIA_SO_REVISAO";
    recommendedStatus = "VALIDADO";
  } else if (netAccuracyPct >= 65) {
    studyProtocol = "ESTUDO_CIRURGICO";
    recommendedStatus = "REVISANDO";
  }

  // Calibração de Risco / Chute (especialmente para fator de penalidade > 0)
  let calibrationAlert: string | null = null;
  if (penaltyFactor > 0) {
    if (errorContaminationPct > 20) {
      calibrationAlert = `Excesso de risco: você errou ${errorContaminationPct}% do que marcou. Deixar dúvidas em branco elevaria sua Nota Líquida.`;
    } else if (blankRatePct > 25 && errorContaminationPct < 12) {
      calibrationAlert = `Conservadorismo excessivo: ${blankRatePct}% em branco com erro baixo (${errorContaminationPct}%). Há margem para arriscar itens com convicção > 70%.`;
    }
  }

  return {
    totalItems,
    answeredItems,
    netScore,
    netAccuracyPct,
    errorContaminationPct,
    blankRatePct,
    thermometer,
    recommendedStatus,
    studyProtocol,
    calibrationAlert,
  };
}

export function isSundayLockActive(lockScheduleUntilSunday: boolean): boolean {
  if (!lockScheduleUntilSunday) return false;
  // Timezone explícito evita Hydration Mismatch #418 entre servidor UTC e navegador BRT
  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  return weekday !== "Sun";
}

export interface DailyPlaylistResult {
  todayItems: CourseMapping[];
  totalPlannedSeconds: number;
  remainingBudgetSeconds: number;
  practiceReserveMinutes: number;
  completedInScope: number;
  totalInScope: number;
  remainingInScope: number;
}

export function formatDurationShort(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function buildDailyPlaylist(params: {
  lessons: CourseMapping[];
  plannedMinutes: number;
  reservePracticeMinutes?: number;
  disciplineName?: string | null;
  topicId?: string | null;
  mediaFilter: "VIDEO" | "PDF" | "ALL";
}): DailyPlaylistResult {
  const {
    lessons,
    plannedMinutes,
    reservePracticeMinutes = 0,
    disciplineName,
    topicId,
    mediaFilter,
  } = params;

  const filtered = lessons
    .filter((l) => {
      if (mediaFilter !== "ALL" && l.material_type !== mediaFilter) {
        return false;
      }
      if (disciplineName && disciplineName !== "ALL") {
        return (l.discipline_name ?? "Geral") === disciplineName;
      }
      if (topicId) {
        return l.topic_id === topicId;
      }
      return true;
    })
    .sort((a, b) => a.sort_order - b.sort_order);

  const completedInScope = filtered.filter((l) => l.completed).length;
  const pending = filtered.filter((l) => !l.completed);

  const effectiveReserve =
    plannedMinutes > reservePracticeMinutes + 15 ? reservePracticeMinutes : 0;
  const studyMinutes = Math.max(15, plannedMinutes - effectiveReserve);
  const budgetSeconds = studyMinutes * 60;

  const todayItems: CourseMapping[] = [];
  let accSeconds = 0;

  for (const item of pending) {
    const itemDur = item.duration_seconds > 0 ? item.duration_seconds : 1200;
    if (todayItems.length === 0) {
      todayItems.push(item);
      accSeconds += itemDur;
      if (accSeconds >= budgetSeconds) break;
    } else if (accSeconds + itemDur <= budgetSeconds) {
      todayItems.push(item);
      accSeconds += itemDur;
    } else {
      break;
    }
  }

  return {
    todayItems,
    totalPlannedSeconds: accSeconds,
    remainingBudgetSeconds: Math.max(0, plannedMinutes * 60 - accSeconds),
    practiceReserveMinutes: effectiveReserve,
    completedInScope,
    totalInScope: filtered.length,
    remainingInScope: pending.length,
  };
}

export interface CourseForecast {
  totalLessons: number;
  completedLessons: number;
  remainingHours: number;
  estimatedDays: number;
  estimatedFinishDateLabel: string | null;
}

export function estimateCourseCompletion(params: {
  lessons: CourseMapping[];
  dailyStudyMinutesForContent: number;
}): CourseForecast {
  const { lessons, dailyStudyMinutesForContent } = params;
  const totalLessons = lessons.length;
  const completedLessons = lessons.filter((l) => l.completed).length;
  const remainingSeconds = lessons
    .filter((l) => !l.completed)
    .reduce(
      (acc, l) => acc + (l.duration_seconds > 0 ? l.duration_seconds : 1200),
      0
    );

  const remainingHours = Number((remainingSeconds / 3600).toFixed(1));
  const dailySec = Math.max(1800, dailyStudyMinutesForContent * 60);
  const estimatedDays =
    remainingSeconds > 0 ? Math.ceil(remainingSeconds / dailySec) : 0;

  let estimatedFinishDateLabel: string | null = null;
  if (estimatedDays > 0) {
    const finish = new Date(Date.now() + estimatedDays * 24 * 60 * 60 * 1000);
    estimatedFinishDateLabel = finish.toLocaleDateString("pt-BR");
  }

  return {
    totalLessons,
    completedLessons,
    remainingHours,
    estimatedDays,
    estimatedFinishDateLabel,
  };
}

export const WEEKDAY_META: { key: string; short: string; full: string }[] = [
  { key: "1", short: "Seg", full: "Segunda-feira" },
  { key: "2", short: "Ter", full: "Terça-feira" },
  { key: "3", short: "Qua", full: "Quarta-feira" },
  { key: "4", short: "Qui", full: "Quinta-feira" },
  { key: "5", short: "Sex", full: "Sexta-feira" },
  { key: "6", short: "Sáb", full: "Sábado" },
  { key: "0", short: "Dom", full: "Domingo" },
];

export function getBrazilWeekdayKey(): string {
  const short = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  const map: Record<string, string> = {
    Sun: "0",
    Mon: "1",
    Tue: "2",
    Wed: "3",
    Thu: "4",
    Fri: "5",
    Sat: "6",
  };
  return map[short] ?? "1";
}

export function generateDefaultWeeklyCycle(
  topics: Pick<SyllabusTopic, "area" | "discipline">[]
): WeeklyCycleConfig {
  const specificSet = new Set<string>();
  const basicSet = new Set<string>();

  for (const t of topics) {
    if (t.area === "ESPECIFICO") specificSet.add(t.discipline);
    else basicSet.add(t.discipline);
  }

  const specificList = Array.from(specificSet);
  const basicList = Array.from(basicSet);

  const fallbackSpecific =
    specificList.length > 0 ? specificList : ["Núcleo Específico"];
  const fallbackBasic =
    basicList.length > 0 ? basicList : ["Base Jurídica / Gerais"];

  const cycle: WeeklyCycleConfig = {};
  const studyDays = ["1", "2", "3", "4", "5", "6"];

  studyDays.forEach((dayKey, idx) => {
    cycle[dayKey] = {
      blockA_discipline: fallbackSpecific[idx % fallbackSpecific.length],
      blockB_discipline: fallbackBasic[idx % fallbackBasic.length],
      focus_note:
        dayKey === "6"
          ? "Treino discursivo quinzenal + varredura do Caderno de Erros"
          : "70% teoria/playlist + 30% micro-bateria de validação",
      is_simulado_day: false,
    };
  });

  cycle["0"] = {
    blockA_discipline: "Simulado Integrado (60–80 itens)",
    blockB_discipline: "Autópsia de Erros & Rebalanceamento",
    focus_note: "Bateria cronometrada + ajuste da rota semanal",
    is_simulado_day: true,
  };

  return cycle;
}
