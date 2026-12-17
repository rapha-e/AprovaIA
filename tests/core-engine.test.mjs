import test from "node:test";
import assert from "node:assert/strict";
import {
  buildConsistencyHeatmap90d,
  buildDailyPlaylist,
  calculateBlockMinutes,
  evaluateDrillMetrics,
  evaluateExamCountdown,
  evaluateWeeklyScheduleStatus,
} from "../src/lib/mentor-engine.ts";
import { ParseSyllabusOutputSchema } from "../src/lib/ai-schemas.ts";
import {
  buildGranQuestoesUrl,
  parseGranCapturedError,
} from "../src/lib/gran-questoes.ts";

test("calculateBlockMinutes respeita regra 50/30/20", () => {
  const b = calculateBlockMinutes(180, 50, 30, 20);
  assert.equal(b.blockA, 90);
  assert.equal(b.blockB, 54);
  assert.equal(b.blockC, 36);
  assert.equal(b.total, 180);
});

test("evaluateDrillMetrics calcula nota líquida Cebraspe e dispara alerta de risco", () => {
  const m = evaluateDrillMetrics({
    correct: 6,
    wrong: 4,
    blank: 0,
    penaltyFactor: 1,
  });
  assert.equal(m.netScore, 2);
  assert.equal(m.netAccuracyPct, 20);
  assert.equal(m.errorContaminationPct, 40);
  assert.equal(m.thermometer, "VERMELHO");
  assert.ok(m.calibrationAlert?.includes("Excesso de risco"));
});

test("evaluateDrillMetrics classifica VERDE (>=80%) para FGV sem penalidade", () => {
  const m = evaluateDrillMetrics({
    correct: 9,
    wrong: 1,
    blank: 0,
    penaltyFactor: 0,
  });
  assert.equal(m.netScore, 9);
  assert.equal(m.netAccuracyPct, 90);
  assert.equal(m.thermometer, "VERDE");
  assert.equal(m.studyProtocol, "PULAR_TEORIA_SO_REVISAO");
});

test("evaluateWeeklyScheduleStatus detecta dias atrasados na semana respeitando planCreatedAt", () => {
  const wednesday = new Date("2026-12-09T15:00:00Z");
  const weeklyCycle = {
    "1": { blockA_discipline: "Informática", blockB_discipline: "Português" },
    "2": { blockA_discipline: "Redes", blockB_discipline: "Direito Penal" },
    "3": { blockA_discipline: "Segurança", blockB_discipline: "RLM" },
    "4": { blockA_discipline: "Banco de Dados", blockB_discipline: "CPP" },
    "5": { blockA_discipline: "SO", blockB_discipline: "Constitucional" },
    "6": { blockA_discipline: "Discursiva", blockB_discipline: "Erros" },
    "0": {
      blockA_discipline: "Simulado",
      blockB_discipline: "Autópsia",
      is_simulado_day: true,
    },
  };

  const res = evaluateWeeklyScheduleStatus({
    weeklyCycle,
    weekSessions: [],
    dailyTargetMinutes: 180,
    planCreatedAt: "2026-12-07T10:00:00Z",
    now: wednesday,
  });

  assert.equal(res.zeroStudyDaysCount, 2);
  assert.equal(res.overdueDays.length, 2);
  assert.equal(res.totalDeficitMinutes, 360);
  assert.equal(res.days[0].status, "ATRASADO");
  assert.equal(res.days[1].status, "ATRASADO");
  assert.equal(res.days[2].status, "HOJE_PENDENTE");
  assert.equal(res.days[3].status, "FUTURO");
});

test("buildDailyPlaylist encaixa aulas respeitando o tempo do bloco", () => {
  const lessons = [
    {
      id: "1",
      user_id: "u",
      plan_id: "p",
      topic_id: null,
      provider_name: "Gran",
      course_title: "Curso",
      lesson_title: "Aula 01",
      discipline_name: "Redes",
      module_title: "Mod 1",
      duration_seconds: 1800,
      sort_order: 1,
      material_type: "VIDEO",
      course_url: "https://example.com/1",
      completed: false,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "2",
      user_id: "u",
      plan_id: "p",
      topic_id: null,
      provider_name: "Gran",
      course_title: "Curso",
      lesson_title: "Aula 02",
      discipline_name: "Redes",
      module_title: "Mod 1",
      duration_seconds: 1800,
      sort_order: 2,
      material_type: "VIDEO",
      course_url: "https://example.com/2",
      completed: false,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "3",
      user_id: "u",
      plan_id: "p",
      topic_id: null,
      provider_name: "Gran",
      course_title: "Curso",
      lesson_title: "Aula 03",
      discipline_name: "Redes",
      module_title: "Mod 1",
      duration_seconds: 3600,
      sort_order: 3,
      material_type: "VIDEO",
      course_url: "https://example.com/3",
      completed: false,
      created_at: "2026-01-01T00:00:00Z",
    },
  ];

  const playlist = buildDailyPlaylist({
    lessons,
    plannedMinutes: 90,
    reservePracticeMinutes: 20,
    disciplineName: "Redes",
    mediaFilter: "VIDEO",
  });

  assert.equal(playlist.todayItems.length, 2);
  assert.equal(playlist.totalPlannedSeconds, 3600);
});

test("ParseSyllabusOutputSchema normaliza campos alternativos e ignora itens sem tópico", () => {
  const messyAiOutput = {
    topics: [
      {
        area: "Conhecimentos Específicos",
        disciplina: "Redes",
        topico: "Protocolo TCP/IP",
        prioridade: "ALTA",
      },
      {
        area: "BASICO",
        discipline: "Português",
        title: "Interpretação de Texto",
      },
      { area: "ESPECIFICO", discipline: "Vazio" },
    ],
  };

  const parsed = ParseSyllabusOutputSchema.parse(messyAiOutput);
  assert.equal(parsed.topics.length, 2);
  assert.equal(parsed.topics[0].area, "ESPECIFICO");
  assert.equal(parsed.topics[0].topic, "Protocolo TCP/IP");
  assert.equal(parsed.topics[1].area, "BASICO_JURIDICO");
  assert.equal(parsed.topics[1].topic, "Interpretação de Texto");
});

test("Gran Questões URL builder e parser de erro funcionam corretamente", () => {
  const url = buildGranQuestoesUrl("questoes", "Cebraspe Redes");
  assert.ok(url.includes("desatualizada=0"));
  assert.ok(url.includes("anulada=0"));
  assert.ok(url.includes("pesquisa=Cebraspe+Redes"));

  const ok = parseGranCapturedError(
    JSON.stringify({
      questionCode: "Q4309899",
      discipline: "Redes de Computadores",
      banca: "Cebraspe",
      ano: "2026",
      statement: "O protocolo UDP garante entrega ordenada.",
    })
  );
  assert.ok(ok.data);
  assert.equal(ok.data.discipline, "Redes de Computadores");
  assert.ok(ok.data.poisonAssertion.includes("[Q4309899 · Cebraspe · 2026]"));
});

test("evaluateExamCountdown calcula D-dias e detecta atraso de ritmo", () => {
  const now = new Date("2026-12-10T15:00:00Z"); // 2026-12-10 BRT
  const res = evaluateExamCountdown({
    examDate: "2026-12-20",
    remainingCourseHours: 40,
    dailyContentMinutes: 120, // 2h/dia atual, mas precisa 4h/dia
    now,
  });
  assert.ok(res);
  assert.equal(res.daysRemaining, 10);
  assert.equal(res.requiredDailyContentHours, 4);
  assert.equal(res.isBehindPace, true);
});

test("buildConsistencyHeatmap90d calcula 90 dias, streak atual e recorde", () => {
  const now = new Date("2026-12-10T15:00:00Z");
  const hm = buildConsistencyHeatmap90d({
    sessions: [
      { study_date: "2026-12-08", actual_minutes: 180 },
      { study_date: "2026-12-09", actual_minutes: 150 },
      { study_date: "2026-12-10", actual_minutes: 90 },
    ],
    dailyTargetMinutes: 180,
    now,
  });
  assert.equal(hm.days.length, 90);
  assert.equal(hm.activeDaysCount, 3);
  assert.equal(hm.currentStreak, 3);
  assert.equal(hm.longestStreak, 3);
});
