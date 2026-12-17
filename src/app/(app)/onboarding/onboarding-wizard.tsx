"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  FileText,
  GraduationCap,
  Layers,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { GranSyncPanel } from "@/components/gran-sync-panel";
import { calculateBlockMinutes } from "@/lib/mentor-engine";
import type { StudyPlan } from "@/types/database";
import {
  activateStudyPlanAction,
  deleteStudyPlanAction,
  quickLinkCourseToPlanAction,
  saveStudyPlanAction,
} from "./actions";

const BANCA_PRESETS = [
  { name: "Pré-Edital (Banca Indefinida)", banca: "Pré-Edital (Misto)", penalty: 0.0 },
  { name: "Cebraspe (Certo/Errado)", banca: "Cebraspe", penalty: 1.0 },
  { name: "FGV (Múltipla Escolha)", banca: "FGV", penalty: 0.0 },
  { name: "FCC (Múltipla Escolha)", banca: "FCC", penalty: 0.0 },
  { name: "Vunesp (Múltipla Escolha)", banca: "Vunesp", penalty: 0.0 },
];

export function OnboardingWizard({
  initialActivePlan,
  allPlans,
  aiMode,
}: {
  initialActivePlan: StudyPlan | null;
  allPlans: StudyPlan[];
  aiMode: "manual_google_ai_pro" | "gemini_api";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [plans, setPlans] = useState<StudyPlan[]>(allPlans);
  const [activePlan, setActivePlan] = useState<StudyPlan | null>(
    initialActivePlan
  );

  // Etapa 1 — Configuração do Plano
  const [title, setTitle] = useState(initialActivePlan?.title ?? "");
  const [bancaName, setBancaName] = useState(
    initialActivePlan?.banca_name ?? "Cebraspe"
  );
  const [penaltyFactor, setPenaltyFactor] = useState(
    initialActivePlan?.penalty_factor ?? 1.0
  );
  const [dailyMinutes, setDailyMinutes] = useState(
    initialActivePlan?.daily_target_minutes ?? 180
  );
  const [ratioSpecific, setRatioSpecific] = useState(
    initialActivePlan?.ratio_specific ?? 50
  );
  const [ratioBasic, setRatioBasic] = useState(
    initialActivePlan?.ratio_basic ?? 30
  );
  const [ratioReview, setRatioReview] = useState(
    initialActivePlan?.ratio_review ?? 20
  );
  const [rescueMinutes, setRescueMinutes] = useState(
    initialActivePlan?.rescue_mode_minutes ?? 60
  );
  const [lockSunday, setLockSunday] = useState(
    initialActivePlan?.lock_schedule_until_sunday ?? true
  );
  const [examDate, setExamDate] = useState(
    initialActivePlan?.exam_date?.slice(0, 10) ?? ""
  );
  const [planFeedback, setPlanFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // Etapa 2 — Edital Verticalizado ou Pré-Edital (Grade do Curso)
  const [syllabusSourceMode, setSyllabusSourceMode] = useState<
    "edital" | "pre_edital_curso"
  >("pre_edital_curso");
  const [rawSyllabus, setRawSyllabus] = useState("");
  const [syllabusPdfFile, setSyllabusPdfFile] = useState<File | null>(null);
  const [syllabusPrompt, setSyllabusPrompt] = useState<string | null>(null);
  const [syllabusJson, setSyllabusJson] = useState("");
  const [syllabusStatus, setSyllabusStatus] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [syllabusLoading, setSyllabusLoading] = useState(false);

  // Etapa 3 — Cursinho (Gran Cursos etc.)
  const [providerName, setProviderName] = useState("Gran Cursos");
  const [courseTitle, setCourseTitle] = useState("");
  const [baseCourseUrl, setBaseCourseUrl] = useState("");
  const [rawLessons, setRawLessons] = useState("");
  const [coursePrompt, setCoursePrompt] = useState<string | null>(null);
  const [courseJson, setCourseJson] = useState("");
  const [courseStatus, setCourseStatus] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [courseLoading, setCourseLoading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showManualSyllabusJson, setShowManualSyllabusJson] = useState(
    aiMode === "manual_google_ai_pro"
  );

  const blocks = calculateBlockMinutes(
    dailyMinutes,
    ratioSpecific,
    ratioBasic,
    ratioReview
  );
  const ratiosSum = ratioSpecific + ratioBasic + ratioReview;

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setPlanFeedback(null);

    startTransition(async () => {
      const res = await saveStudyPlanAction({
        id: activePlan?.id,
        title,
        banca_name: bancaName,
        penalty_factor: penaltyFactor,
        daily_target_minutes: dailyMinutes,
        ratio_specific: ratioSpecific,
        ratio_basic: ratioBasic,
        ratio_review: ratioReview,
        rescue_mode_minutes: rescueMinutes,
        lock_schedule_until_sunday: lockSunday,
        exam_date: examDate || null,
      });

      if (res.error) {
        setPlanFeedback({ type: "error", text: res.error });
        return;
      }

      if (res.plan) {
        const saved = res.plan;
        setActivePlan(saved);
        setPlans((prev) => {
          const exists = prev.some((p) => p.id === saved.id);
          return exists
            ? prev.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...prev];
        });
        setPlanFeedback({
          type: "success",
          text: `Plano "${saved.title}" salvo e ativado!`,
        });
        setStep(2);
        router.refresh();
      }
    });
  }

  function handleNewBlankPlan() {
    setActivePlan(null);
    setTitle("");
    setBancaName("Cebraspe");
    setPenaltyFactor(1.0);
    setDailyMinutes(180);
    setRatioSpecific(50);
    setRatioBasic(30);
    setRatioReview(20);
    setRescueMinutes(60);
    setLockSunday(true);
    setPlanFeedback(null);
    setStep(1);
  }

  async function handleProcessSyllabus(withManualJson: boolean) {
    if (!activePlan) {
      setSyllabusStatus({
        type: "error",
        text: "Salve primeiro a Etapa 1 para gerar um plano ativo.",
      });
      return;
    }

    setSyllabusLoading(true);
    setSyllabusStatus(null);

    try {
      let res: Response;

      if (syllabusSourceMode === "edital" && syllabusPdfFile && !withManualJson) {
        const formData = new FormData();
        formData.append("planId", activePlan.id);
        formData.append("examTitle", activePlan.title);
        formData.append("bancaName", activePlan.banca_name);
        formData.append("sourceMode", syllabusSourceMode);
        formData.append("rawSyllabusText", rawSyllabus);
        formData.append("pdfFile", syllabusPdfFile);

        res = await fetch("/api/ai/parse-syllabus", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/ai/parse-syllabus", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId: activePlan.id,
            examTitle: activePlan.title,
            bancaName: activePlan.banca_name,
            sourceMode: syllabusSourceMode,
            rawSyllabusText: rawSyllabus,
            manualJsonInput: withManualJson ? syllabusJson : undefined,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao processar edital.");

      if (data.status === "AWAITING_MANUAL_JSON") {
        setSyllabusPrompt(data.manualPrompt);
        setSyllabusStatus({
          type: "info",
          text: "Prompt gerado! Copie, rode no seu Google AI Pro e cole o JSON retornado abaixo.",
        });
      } else {
        setSyllabusStatus({
          type: "success",
          text: `${data.insertedCount} tópicos importados no Edital Verticalizado (${data.modelTier}).`,
        });
        setSyllabusJson("");
        router.refresh();
      }
    } catch (err) {
      setSyllabusStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Falha na importação.",
      });
    } finally {
      setSyllabusLoading(false);
    }
  }

  function handleQuickLinkCourse() {
    if (!activePlan) {
      setCourseStatus({
        type: "error",
        text: "Salve primeiro a Etapa 1 para gerar um plano ativo.",
      });
      return;
    }

    setCourseStatus(null);
    startTransition(async () => {
      const res = await quickLinkCourseToPlanAction({
        planId: activePlan.id,
        providerName,
        courseTitle: courseTitle || `Pacote ${activePlan.title}`,
        courseUrl: baseCourseUrl,
      });

      if (res.error) {
        setCourseStatus({ type: "error", text: res.error });
        return;
      }

      setCourseStatus({
        type: "success",
        text: `Pronto! ${res.linkedCount} tópicos do edital vinculados ao ${providerName} em 1 clique (0 tokens gastos).`,
      });
      router.refresh();
    });
  }

  async function handleProcessCourse(withManualJson: boolean) {
    if (!activePlan) {
      setCourseStatus({
        type: "error",
        text: "Salve primeiro a Etapa 1 para gerar um plano ativo.",
      });
      return;
    }

    setCourseLoading(true);
    setCourseStatus(null);

    try {
      const res = await fetch("/api/ai/map-course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: activePlan.id,
          providerName,
          courseTitle: courseTitle || `Pacote ${activePlan.title}`,
          baseCourseUrl,
          rawLessonsText: rawLessons,
          manualJsonInput: withManualJson ? courseJson : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao mapear cursinho.");

      if (data.status === "AWAITING_MANUAL_JSON") {
        setCoursePrompt(data.manualPrompt);
        setCourseStatus({
          type: "info",
          text: "Prompt de De-Para gerado! Rode no Google AI Pro e cole o JSON abaixo.",
        });
      } else {
        setCourseStatus({
          type: "success",
          text: `${data.insertedCount} aulas cadastradas (${data.linkedTopicsCount} vinculadas automaticamente aos tópicos do edital).`,
        });
        setCourseJson("");
        router.refresh();
      }
    } catch (err) {
      setCourseStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Falha no mapeamento.",
      });
    } finally {
      setCourseLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
            <Compass className="h-3.5 w-3.5" />
            Onboarding Agnóstico ·{" "}
            {aiMode === "manual_google_ai_pro"
              ? "Google AI Pro (Custo Zero API)"
              : "Gemini API"}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Configurar Plano de Concurso
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Defina qualquer concurso, banca e carga horária, verticalize o
            edital e vincule suas aulas do cursinho.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewBlankPlan}
          className="rounded-lg border border-stone-300 bg-[#F5F3EE] px-3.5 py-2 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-200"
        >
          + Criar Novo Concurso
        </button>
      </div>

      {/* Seletor de planos existentes (multi-concurso) */}
      {plans.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white shadow-xs p-3 text-xs">
          <span className="font-medium text-stone-600">Seus planos:</span>
          {plans.map((p) => (
            <div
              key={p.id}
              className={`inline-flex items-center gap-1 rounded-full pl-3 pr-1.5 py-1 font-medium transition-colors ${
                activePlan?.id === p.id
                  ? "bg-emerald-100/80 text-emerald-800 ring-1 ring-emerald-300"
                  : "bg-[#F5F3EE] text-stone-600"
              }`}
            >
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  startTransition(async () => {
                    await activateStudyPlanAction(p.id);
                    setActivePlan(p);
                    setTitle(p.title);
                    setBancaName(p.banca_name);
                    setPenaltyFactor(p.penalty_factor);
                    setDailyMinutes(p.daily_target_minutes);
                    setRatioSpecific(p.ratio_specific);
                    setRatioBasic(p.ratio_basic);
                    setRatioReview(p.ratio_review);
                    setRescueMinutes(p.rescue_mode_minutes);
                    setLockSunday(p.lock_schedule_until_sunday);
                    setExamDate(p.exam_date?.slice(0, 10) ?? "");
                    router.refresh();
                  });
                }}
                className="hover:underline"
              >
                {p.title} ({p.banca_name})
              </button>
              <button
                type="button"
                disabled={isPending}
                title={`Excluir plano "${p.title}"`}
                onClick={() => {
                  const ok = window.confirm(
                    `Tem certeza que deseja excluir o plano "${p.title} (${p.banca_name})"? Isso removerá também os tópicos, aulas vinculadas e registros desse plano.`
                  );
                  if (!ok) return;
                  startTransition(async () => {
                    const res = await deleteStudyPlanAction(p.id);
                    if (res.error) {
                      setPlanFeedback({ type: "error", text: res.error });
                      return;
                    }
                    setPlans((prev) => prev.filter((item) => item.id !== p.id));
                    const next = res.nextActivePlan ?? null;
                    setActivePlan(next);
                    if (next) {
                      setTitle(next.title);
                      setBancaName(next.banca_name);
                      setPenaltyFactor(next.penalty_factor);
                      setDailyMinutes(next.daily_target_minutes);
                      setRatioSpecific(next.ratio_specific);
                      setRatioBasic(next.ratio_basic);
                      setRatioReview(next.ratio_review);
                      setRescueMinutes(next.rescue_mode_minutes);
                      setLockSunday(next.lock_schedule_until_sunday);
                      setExamDate(next.exam_date?.slice(0, 10) ?? "");
                    } else {
                      setTitle("");
                      setBancaName("Cebraspe");
                      setExamDate("");
                    }
                    setPlanFeedback({
                      type: "success",
                      text: `Plano "${p.title}" excluído com sucesso.`,
                    });
                    router.refresh();
                  });
                }}
                className="ml-0.5 rounded-full p-1 text-stone-400 transition hover:bg-rose-100 hover:text-rose-700"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          { num: 1 as const, label: "1. Cargo & 50/30/20", icon: ShieldCheck },
          { num: 2 as const, label: "2. Edital Verticalizado", icon: FileText },
          { num: 3 as const, label: "3. Grade do Cursinho", icon: GraduationCap },
          { num: 4 as const, label: "4. Pronto para Estudar", icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                isCurrent
                  ? "border-emerald-500/50 bg-emerald-50/90 text-emerald-900"
                  : isDone
                    ? "border-stone-200 bg-white shadow-xs text-stone-800"
                    : "border-stone-200 bg-[#FAF9F6] text-stone-500 hover:text-stone-700"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ETAPA 1 */}
      {step === 1 && (
        <form
          onSubmit={handleSavePlan}
          className="space-y-6 rounded-2xl border border-stone-200 bg-white shadow-xs p-6"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-medium text-stone-700">
                Concurso / Cargo Alvo
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Perito Criminal - Informática (PF / PCDF) ou Auditor Fiscal..."
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-700">
                Banca Organizadora
              </label>
              <input
                type="text"
                required
                value={bancaName}
                onChange={(e) => setBancaName(e.target.value)}
                placeholder="Ex.: Cebraspe, FGV, FCC..."
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2.5 text-sm text-stone-900 focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {BANCA_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setBancaName(preset.banca);
                      setPenaltyFactor(preset.penalty);
                    }}
                    className="rounded-md bg-[#F5F3EE] px-2 py-1 text-[11px] text-stone-600 ring-1 ring-stone-200 hover:text-stone-900"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-700">
                Fator de Penalidade por Erro (Ex.: 1.00 = Cebraspe)
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                max="2"
                value={penaltyFactor}
                onChange={(e) => setPenaltyFactor(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2.5 text-sm text-stone-900 focus:border-emerald-500 focus:outline-none"
              />
              <p className="text-[11px] text-stone-500">
                `1.00` = 1 errada anula 1 certa. `0.00` = sem desconto negativo.
              </p>

              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-medium text-stone-700">
                  Data da Prova (opcional — ativa contagem regressiva)
                </label>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm text-stone-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-t border-stone-200 pt-5 md:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-700">
                Meta Diária Líquida (minutos)
              </label>
              <input
                type="number"
                min="30"
                max="720"
                step="15"
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm text-stone-900 focus:border-emerald-500 focus:outline-none"
              />
              <p className="text-[11px] text-stone-500">
                Equivale a {(dailyMinutes / 60).toFixed(1)}h/dia (
                {((dailyMinutes * 7) / 60).toFixed(1)}h/semana)
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-700">
                Modo Resgate (minutos)
              </label>
              <input
                type="number"
                min="20"
                max="180"
                step="5"
                value={rescueMinutes}
                onChange={(e) => setRescueMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm text-stone-900 focus:border-emerald-500 focus:outline-none"
              />
              <p className="text-[11px] text-stone-500">
                Teto anti-abandono para dias corridos.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-5">
              <input
                id="lockSunday"
                type="checkbox"
                checked={lockSunday}
                onChange={(e) => setLockSunday(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 bg-[#FAF9F6] accent-emerald-500"
              />
              <label htmlFor="lockSunday" className="text-xs text-stone-700">
                Ativar Escudo Anti-Overengineering (travar grade até domingo)
              </label>
            </div>
          </div>

          {/* Distribuição 50/30/20 */}
          <div className="rounded-xl border border-stone-200 bg-[#F5F3EE] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-stone-800">
                Distribuição dos Blocos (Soma atual: {ratiosSum}%)
              </p>
              {ratiosSum !== 100 && (
                <span className="text-xs font-medium text-rose-700">
                  A soma precisa ser 100%
                </span>
              )}
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <label className="text-[11px] text-sky-800">
                  Bloco A · Específico ({blocks.blockA} min)
                </label>
                <input
                  type="number"
                  min="10"
                  max="80"
                  value={ratioSpecific}
                  onChange={(e) => setRatioSpecific(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#F5F3EE] px-2.5 py-1.5 text-sm text-stone-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-indigo-800">
                  Bloco B · Básico/Jurídico ({blocks.blockB} min)
                </label>
                <input
                  type="number"
                  min="10"
                  max="80"
                  value={ratioBasic}
                  onChange={(e) => setRatioBasic(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#F5F3EE] px-2.5 py-1.5 text-sm text-stone-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-emerald-800">
                  Bloco C · Revisão & Erros ({blocks.blockC} min)
                </label>
                <input
                  type="number"
                  min="10"
                  max="60"
                  value={ratioReview}
                  onChange={(e) => setRatioReview(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-200 bg-[#F5F3EE] px-2.5 py-1.5 text-sm text-stone-900"
                />
              </div>
            </div>
          </div>

          {planFeedback && (
            <div
              className={`rounded-lg px-3 py-2 text-xs ${
                planFeedback.type === "error"
                  ? "border border-rose-200 bg-rose-50/90 text-rose-900"
                  : "border border-emerald-200 bg-emerald-50/90 text-emerald-900"
              }`}
            >
              {planFeedback.text}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending || ratiosSum !== 100}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
            >
              <span>
                {isPending ? "Salvando..." : "Salvar Plano e Ir para o Edital"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}

      {/* ETAPA 2 — EDITAL VERTICALIZADO */}
      {step === 2 && (
        <div className="space-y-5 rounded-2xl border border-stone-200 bg-white shadow-xs p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Grade de Estudos ({activePlan?.title ?? "Salve a Etapa 1"})
              </h2>
              <p className="text-xs text-stone-600">
                Escolha <strong>Pré-Edital (Grade do Curso)</strong> quando o
                edital ainda não saiu ou <strong>Edital Publicado</strong> para
                subir o PDF oficial.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="text-xs font-medium text-stone-600 hover:text-stone-800"
            >
              Pular para Etapa 3 →
            </button>
          </div>

          {/* Seletor Pré-Edital vs Edital Publicado */}
          <div className="grid grid-cols-1 gap-2 rounded-xl bg-[#F5F3EE] p-1.5 ring-1 ring-stone-200 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSyllabusSourceMode("pre_edital_curso")}
              className={`rounded-lg px-3 py-2 text-left text-xs transition-all ${
                syllabusSourceMode === "pre_edital_curso"
                  ? "bg-white font-semibold text-emerald-900 shadow-xs ring-1 ring-emerald-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span className="block">Pré-Edital · Grade do Curso</span>
              <span className="text-[11px] font-normal text-stone-500">
                Sem edital publicado / banca indefinida
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSyllabusSourceMode("edital")}
              className={`rounded-lg px-3 py-2 text-left text-xs transition-all ${
                syllabusSourceMode === "edital"
                  ? "bg-white font-semibold text-emerald-900 shadow-xs ring-1 ring-emerald-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span className="block">Edital Publicado (PDF ou Texto)</span>
              <span className="text-[11px] font-normal text-stone-500">
                Subir PDF oficial ou colar conteúdo programático
              </span>
            </button>
          </div>

          {/* Upload de PDF (somente no modo Edital Publicado) */}
          {syllabusSourceMode === "edital" && (
            <div className="rounded-xl border border-dashed border-stone-300 bg-[#FAF9F6] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                    <Upload className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-stone-900">
                      {syllabusPdfFile
                        ? syllabusPdfFile.name
                        : "Enviar PDF do Edital (leitura nativa pela Gemini IA)"}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {syllabusPdfFile
                        ? `${(syllabusPdfFile.size / (1024 * 1024)).toFixed(2)} MB pronto para verticalização`
                        : "Formato .pdf até 4 MB · O Gemini extrai automaticamente o conteúdo programático do cargo."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {syllabusPdfFile && (
                    <button
                      type="button"
                      onClick={() => setSyllabusPdfFile(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:text-rose-700"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remover</span>
                    </button>
                  )}
                  <label className="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-[#F5F3EE]">
                    <span>
                      {syllabusPdfFile ? "Trocar PDF" : "Selecionar PDF"}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        if (!file) return;
                        if (file.size > 4 * 1024 * 1024) {
                          setSyllabusStatus({
                            type: "error",
                            text: "O PDF ultrapassa 4 MB (limite de upload da Vercel). Extraia as páginas do Conteúdo Programático ou cole o texto abaixo.",
                          });
                          return;
                        }
                        setSyllabusStatus(null);
                        setSyllabusPdfFile(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          <textarea
            rows={6}
            value={rawSyllabus}
            onChange={(e) => setRawSyllabus(e.target.value)}
            placeholder={
              syllabusSourceMode === "pre_edital_curso"
                ? "Opcional: liste apenas as disciplinas do seu curso (ex.: Português, Direito Penal, Processo Penal, Criminalística, Forense Digital, Redes, Segurança, SO, Bancos de Dados, LODF...) — ou deixe em branco para a IA montar automaticamente a grade pré-edital completa para o cargo!"
                : "Ou cole aqui os tópicos do edital (Conhecimentos Básicos e Específicos)..."
            }
            className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] p-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={
                syllabusLoading ||
                !activePlan ||
                (syllabusSourceMode === "edital" &&
                  !syllabusPdfFile &&
                  !rawSyllabus.trim())
              }
              onClick={() => handleProcessSyllabus(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {syllabusLoading
                  ? syllabusSourceMode === "pre_edital_curso"
                    ? "Montando Grade Pré-Edital..."
                    : syllabusPdfFile
                      ? "Lendo PDF e Verticalizando..."
                      : "Processando..."
                  : aiMode === "manual_google_ai_pro"
                    ? "Gerar Prompt para Google AI Pro"
                    : syllabusSourceMode === "pre_edital_curso"
                      ? "Gerar Grade Pré-Edital pela IA (Tier 1)"
                      : syllabusPdfFile
                        ? "Ler PDF e Verticalizar com Gemini IA"
                        : "Verticalizar com Gemini API (Tier 1)"}
              </span>
            </button>
          </div>

          {syllabusPrompt && (
            <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-800">
                  1. Copie e cole este prompt no seu Google AI Pro
                </span>
                <button
                  type="button"
                  onClick={() => copyText("syllabus", syllabusPrompt)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-100/80 px-2.5 py-1 text-xs font-medium text-sky-900 hover:bg-sky-500/30"
                >
                  {copiedId === "syllabus" ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar Prompt</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg bg-[#FAF9F6] p-3 text-[11px] text-stone-700">
                {syllabusPrompt}
              </pre>
            </div>
          )}

          {/* Importação JSON Manual (visível por padrão apenas no modo manual_google_ai_pro) */}
          <div className="space-y-3 border-t border-stone-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {aiMode === "gemini_api" ? (
                <button
                  type="button"
                  onClick={() => setShowManualSyllabusJson((v) => !v)}
                  className="text-xs font-medium text-stone-500 underline-offset-2 hover:text-stone-800 hover:underline"
                >
                  {showManualSyllabusJson
                    ? "Ocultar importação manual por JSON"
                    : "Modo avançado: colar JSON manual"}
                </button>
              ) : (
                <span className="text-xs font-semibold text-stone-800">
                  2. Cole aqui o JSON retornado pelo Google AI Pro para importar
                  no Supabase
                </span>
              )}

              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:underline"
              >
                <span>Avançar para Vínculo do Cursinho</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {showManualSyllabusJson && (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={syllabusJson}
                  onChange={(e) => setSyllabusJson(e.target.value)}
                  placeholder='{"topics": [{"area": "ESPECIFICO", "discipline": "...", "topic": "...", "priority": "ALTA", "is_cross_domain_bridge": true}]}'
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] p-3 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={syllabusLoading || !syllabusJson.trim() || !activePlan}
                  onClick={() => handleProcessSyllabus(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  <Layers className="h-4 w-4" />
                  <span>Validar e Importar Tópicos (JSON)</span>
                </button>
              </div>
            )}
          </div>

          {syllabusStatus && (
            <div
              className={`rounded-lg px-3 py-2 text-xs ${
                syllabusStatus.type === "error"
                  ? "border border-rose-200 bg-rose-50/90 text-rose-900"
                  : syllabusStatus.type === "success"
                    ? "border border-emerald-200 bg-emerald-50/90 text-emerald-900"
                    : "border border-sky-200 bg-sky-50/90 text-sky-900"
              }`}
            >
              {syllabusStatus.text}
            </div>
          )}
        </div>
      )}

      {/* ETAPA 3 — VÍNCULO CURSINHO (GRAN CURSOS) */}
      {step === 3 && (
        <div className="space-y-5 rounded-2xl border border-stone-200 bg-white shadow-xs p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Conectar seu Cursinho (Gran, Estratégia, Direção, Hotmart e Outros)
              </h2>
              <p className="text-xs text-stone-600">
                Use o Bookmarklet Universal V4 para capturar aulas e durações em
                qualquer plataforma onde você tenha assinatura, ou cole apenas o
                link da sua sala de aula para vincular todos os tópicos do edital.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="text-xs font-medium text-stone-600 hover:text-stone-800"
            >
              Pular para Conclusão →
            </button>
          </div>

          {/* CAPTURA AUTOMÁTICA DE LINKS EXATOS VIA BOOKMARKLET */}
          {activePlan && (
            <GranSyncPanel
              planId={activePlan.id}
              providerName={providerName}
              courseTitle={courseTitle || `Pacote ${activePlan.title}`}
              baseCourseUrl={baseCourseUrl}
            />
          )}

          {/* MODO ALTERNATIVO: VÍNCULO RÁPIDO EM 1 CLIQUE (URL BASE) */}
          <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">
                  Plataforma do Cursinho
                </label>
                <input
                  type="text"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder="Ex.: Gran Cursos, Estratégia, Direção, Hotmart..."
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">
                  Nome do Pacote (opcional)
                </label>
                <input
                  type="text"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  placeholder={activePlan?.title || "Ex.: Perito Criminal PF"}
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-semibold text-stone-700">
                  URL da sua sala de aula no cursinho
                </label>
                <input
                  type="url"
                  value={baseCourseUrl}
                  onChange={(e) => setBaseCourseUrl(e.target.value)}
                  placeholder="https://app.grancursosonline.com.br/aluno/espaco/cursos/..."
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={isPending || !activePlan || !baseCourseUrl.trim()}
                onClick={handleQuickLinkCourse}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <GraduationCap className="h-4 w-4" />
                <span>
                  {isPending
                    ? "Vinculando..."
                    : "Vincular a Todos os Tópicos do Edital (1 Clique)"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline"
              >
                <span>Concluir Onboarding</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {courseStatus && (
            <div
              className={`rounded-lg px-3 py-2 text-xs ${
                courseStatus.type === "error"
                  ? "border border-rose-200 bg-rose-50/90 text-rose-900"
                  : courseStatus.type === "success"
                    ? "border border-emerald-200 bg-emerald-50/90 text-emerald-900"
                    : "border border-sky-200 bg-sky-50/90 text-sky-900"
              }`}
            >
              {courseStatus.text}
            </div>
          )}

          {/* OPÇÃO AVANÇADA (RECOLHIDA): MAPEAR AULAS INDIVIDUAIS VIA IA */}
          <details className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-4">
            <summary className="cursor-pointer text-xs font-semibold text-stone-700 hover:text-stone-900">
              Opções avançadas: mapear lista de aulas específicas por IA ou JSON
            </summary>
            <div className="mt-4 space-y-4">
              <textarea
                rows={5}
                value={rawLessons}
                onChange={(e) => setRawLessons(e.target.value)}
                placeholder="Se desejar detalhar uma disciplina específica, cole aqui a lista de aulas/PDFs..."
                className="w-full rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
              />

              <button
                type="button"
                disabled={courseLoading || !activePlan || !rawLessons.trim()}
                onClick={() => handleProcessCourse(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {courseLoading
                    ? "Processando..."
                    : aiMode === "manual_google_ai_pro"
                      ? "Gerar Prompt de De-Para (Google AI Pro)"
                      : "Mapear Aulas Específicas com IA (Tier 1)"}
                </span>
              </button>

              {coursePrompt && (
                <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-sky-800">
                      Prompt para Google AI Pro
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText("course", coursePrompt)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-sky-100/80 px-2.5 py-1 text-xs font-medium text-sky-900"
                    >
                      {copiedId === "course" ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copiar Prompt</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-white p-3 text-[11px] text-stone-700">
                    {coursePrompt}
                  </pre>
                </div>
              )}

              <div className="space-y-2 border-t border-stone-200 pt-3">
                <textarea
                  rows={4}
                  value={courseJson}
                  onChange={(e) => setCourseJson(e.target.value)}
                  placeholder='{"mappings": [{"discipline": "...", "topic_hint": "...", "lesson_title": "Aula 01...", "material_type": "PDF_E_VIDEO"}]}'
                  className="w-full rounded-xl border border-stone-200 bg-white p-3 font-mono text-xs text-stone-900"
                />
                <button
                  type="button"
                  disabled={courseLoading || !courseJson.trim() || !activePlan}
                  onClick={() => handleProcessCourse(true)}
                  className="rounded-lg bg-stone-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-900 disabled:opacity-50"
                >
                  Validar Zod e Importar JSON
                </button>
              </div>
            </div>
          </details>
        </div>
      )}

      {/* ETAPA 4 — CONCLUSÃO */}
      {step === 4 && (
        <div className="space-y-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Base do Plano Configurada!
              </h2>
              <p className="mt-1 text-sm text-stone-700">
                Plano ativo:{" "}
                <strong>{activePlan?.title ?? "Nenhum plano salvo"}</strong> (
                {activePlan?.banca_name ?? "-"} ·{" "}
                {activePlan?.daily_target_minutes ?? 180} min/dia).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/edital"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <BookOpen className="h-4 w-4" />
              <span>Abrir Edital Verticalizado</span>
            </Link>
            <Link
              href="/corpus"
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-[#F5F3EE] px-4 py-2.5 text-xs font-semibold text-stone-900 hover:bg-stone-200"
            >
              <span>Ir para Corpus & DNA da Banca</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
