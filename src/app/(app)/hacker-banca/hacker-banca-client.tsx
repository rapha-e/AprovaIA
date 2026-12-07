"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookMarked,
  CheckCircle2,
  Compass,
  Crosshair,
  Info,
  Lightbulb,
  Radar,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import type { BancaHackerReport, StudyPlan } from "@/types/database";

export function HackerBancaClient({
  activePlan,
  initialReport,
}: {
  activePlan: StudyPlan | null;
  initialReport: BancaHackerReport | null;
}) {
  const router = useRouter();
  const [report, setReport] = useState<BancaHackerReport | null>(initialReport);
  const [examYearInput, setExamYearInput] = useState(
    initialReport?.exam_year_label ?? "Pré-Edital / Último Certame"
  );
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-[#E7E3DA] bg-white p-10 text-center">
        <Radar className="mx-auto h-9 w-9 text-emerald-700" />
        <h1 className="mt-3 text-xl font-bold text-[#1F1D1A]">
          Nenhum plano de concurso ativo
        </h1>
        <p className="mt-1 text-sm text-[#6B655C]">
          Configure seu concurso e banca no Onboarding para gerar o dossiê
          estratégico do Hacker da Banca.
        </p>
        <Link
          href="/onboarding"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
        >
          <Sparkles className="h-4 w-4" />
          <span>Ir para Onboarding</span>
        </Link>
      </div>
    );
  }

  async function handleGenerate(forceRefresh: boolean) {
    if (!activePlan) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/hacker-banca", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: activePlan.id,
          examYearLabel: examYearInput.trim() || undefined,
          forceRefresh,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao gerar análise Hacker da Banca.");
      }
      if (data.report) {
        setReport(data.report as BancaHackerReport);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gerar dossiê.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!activePlan) return;
    setDeleting(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/ai/hacker-banca?planId=${encodeURIComponent(activePlan.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Erro ao excluir análise.");
      }
      setReport(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao excluir.");
    } finally {
      setDeleting(false);
    }
  }

  const data = report?.report_data ?? null;
  const generatedDate = report
    ? new Date(report.updated_at).toLocaleDateString("pt-BR")
    : null;

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7E3DA] pb-6">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <Radar className="h-3.5 w-3.5" />
              Hacker da Banca · {activePlan.banca_name}
            </span>
            {report && (
              <span className="inline-flex items-center rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#57524A] ring-1 ring-[#E7E3DA]">
                Edital ref.: {report.exam_year_label}
              </span>
            )}
            {generatedDate && (
              <span className="text-xs text-[#8A8377]">
                Gerada em {generatedDate}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#1F1D1A] md:text-3xl">
            {activePlan.title}
          </h1>
          <p className="mt-1 text-sm text-[#6B655C]">
            Análise estratégica detalhada com pesos por disciplina, padrões de
            resposta, pegadinhas, chute inteligente e exemplos práticos
            comentados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report && (
            <button
              type="button"
              disabled={deleting || loading}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{deleting ? "Excluindo..." : "Excluir"}</span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => handleGenerate(Boolean(report))}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-900 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>
              {loading
                ? "Gerando Dossiê (Tier 2)..."
                : report
                  ? "Atualizar Análise"
                  : "Gerar Análise Hacker da Banca"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
          {error}
        </div>
      )}

      {/* Estado Inicial (sem análise salva) */}
      {!data ? (
        <div className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-[#E7E3DA] bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200">
            <Radar className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-[#1F1D1A]">
              Raio-X Estratégico da sua Banca
            </h2>
            <p className="text-sm leading-relaxed text-[#6B655C]">
              Nossa IA (Tier 2 Reasoning) cruza seu edital/grade atual, o fator
              de penalidade da banca e o seu Corpus de provas para gerar um
              dossiê completo — salvo em cache no Supabase para consulta
              instantânea com custo zero.
            </p>
          </div>

          <div className="mx-auto max-w-sm space-y-1.5 text-left">
            <label className="text-xs font-semibold text-[#44403C]">
              Referência do Edital (opcional)
            </label>
            <input
              type="text"
              value={examYearInput}
              onChange={(e) => setExamYearInput(e.target.value)}
              placeholder="Ex.: Edital 2025 ou Pré-Edital PCDF"
              className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#1F1D1A]"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => handleGenerate(false)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-900 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {loading
                ? "Analisando Edital e Padrões da Banca..."
                : "Gerar Dossiê Hacker da Banca Agora"}
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Aviso de Referência */}
          {data.notice_banner && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{data.notice_banner}</span>
            </div>
          )}

          {/* 1. PESO POR DISCIPLINA + FORMATO DA PROVA */}
          <section className="rounded-2xl border border-[#E7E3DA] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E3DA] pb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-emerald-700" />
                <div>
                  <h2 className="text-lg font-bold text-[#1F1D1A]">
                    Peso por Disciplina
                  </h2>
                  <p className="text-xs text-[#6B655C]">
                    Das mais cobradas para as menos cobradas no seu plano
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#F1EEE7] px-3 py-1 text-xs font-semibold text-[#1F1D1A] ring-1 ring-[#E7E3DA]">
                Formato: {data.exam_format_label}
              </span>
            </div>

            <div className="mt-5 space-y-3">
              {data.discipline_weights.map((item, idx) => (
                <div key={`${item.discipline}-${idx}`} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1F1D1A]">
                      <span className="mr-1.5 font-mono text-[#8A8377]">
                        {idx + 1}.
                      </span>
                      {item.discipline}
                    </span>
                    <span className="font-mono font-bold text-emerald-800">
                      {item.weight_pct.toFixed(1).replace(".", ",")}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#F1EEE7]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0
                          ? "bg-emerald-700"
                          : idx <= 2
                            ? "bg-emerald-600/80"
                            : "bg-stone-400"
                      }`}
                      style={{ width: `${Math.max(2, Math.min(100, item.weight_pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. CARACTERÍSTICAS + DIFERENCIAIS DA BANCA */}
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-6 lg:col-span-7">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-emerald-700" />
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Características da Banca
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#44403C]">
                {data.banca_characteristics}
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-6 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-700" />
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Diferenciais da Banca
                </h2>
              </div>
              <ul className="space-y-2.5 text-xs leading-relaxed text-[#44403C]">
                {data.banca_differentials.map((diff) => (
                  <li key={diff} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{diff}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* 3. PADRÕES DE RESPOSTA */}
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#1F1D1A]">
                Padrões de Resposta
              </h2>
              <p className="text-xs text-[#6B655C]">
                Como identificar assertivas verdadeiras e armadilhas típicas
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
                <div className="flex items-center gap-2 text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <h3 className="text-sm font-bold">Respostas Corretas</h3>
                </div>
                <p className="text-xs leading-relaxed text-emerald-950/90">
                  {data.answer_patterns.correct_summary}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {data.answer_patterns.correct_tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-900 ring-1 ring-emerald-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/50 p-5">
                <div className="flex items-center gap-2 text-rose-900">
                  <XCircle className="h-4 w-4 text-rose-700" />
                  <h3 className="text-sm font-bold">Respostas Erradas</h3>
                </div>
                <p className="text-xs leading-relaxed text-rose-950/90">
                  {data.answer_patterns.wrong_summary}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {data.answer_patterns.wrong_tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-rose-900 ring-1 ring-rose-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 4. TÓPICOS DE ESTUDO PRIORITÁRIOS */}
          {data.priority_topics.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Tópicos de Estudo Prioritários (80/20)
                </h2>
                <p className="text-xs text-[#6B655C]">
                  Temas centrais do programa e como treinar cada um na prática
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {data.priority_topics.map((topic) => (
                  <div
                    key={topic.title}
                    className="space-y-2.5 rounded-2xl border border-[#E7E3DA] bg-white p-5"
                  >
                    <h3 className="text-sm font-bold text-[#1F1D1A]">
                      {topic.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#57524A]">
                      {topic.why_it_falls}
                    </p>
                    <div className="rounded-xl bg-[#F7F5F0] p-3 text-xs text-[#1F1D1A] ring-1 ring-[#E7E3DA]">
                      <strong className="text-emerald-800">Como treinar:</strong>{" "}
                      {topic.how_to_train}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        href="/estudio"
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                      >
                        Estúdio (Mapa / Áudio) →
                      </Link>
                      <Link
                        href="/bateria"
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#44403C] ring-1 ring-[#E7E3DA] hover:bg-[#F1EEE7]"
                      >
                        Treinar Micro-Bateria →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. FONTES DE ESTUDO */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-emerald-700" />
              <h2 className="text-lg font-bold text-[#1F1D1A]">
                Fontes de Estudo
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  title: "Legislação",
                  icon: Scale,
                  body: data.study_sources.legislation,
                },
                {
                  title: "Doutrina & Normas Técnicas",
                  icon: BookMarked,
                  body: data.study_sources.doctrine,
                },
                {
                  title: "Jurisprudência",
                  icon: ShieldAlert,
                  body: data.study_sources.jurisprudence,
                },
              ].map((src) => {
                const Icon = src.icon;
                return (
                  <div
                    key={src.title}
                    className="space-y-2 rounded-2xl border border-[#E7E3DA] bg-white p-5"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                      <Icon className="h-4 w-4" />
                      <span>{src.title}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#57524A]">
                      {src.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 6. PEGADINHAS COMUNS */}
          {data.common_traps.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Pegadinhas Comuns
                </h2>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {data.common_traps.map((trap) => (
                  <div
                    key={trap.title}
                    className="space-y-2.5 rounded-2xl border border-[#E7E3DA] bg-white p-5"
                  >
                    <h3 className="text-sm font-bold text-rose-900">
                      {trap.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#57524A]">
                      {trap.mistake}
                    </p>
                    <div className="rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-950 ring-1 ring-emerald-200">
                      <strong className="text-emerald-800">Como evitar:</strong>{" "}
                      {trap.how_to_avoid}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 7. CHUTE INTELIGENTE + DICAS DE ESTUDO */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-6">
              <div className="flex items-center gap-2">
                <Crosshair className="h-4 w-4 text-indigo-700" />
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Estratégias de Chute Inteligente
                </h2>
              </div>
              <div className="space-y-3">
                {data.smart_guess_strategies.map((s) => (
                  <div
                    key={s.title}
                    className="rounded-xl bg-[#F7F5F0] p-3.5 text-xs ring-1 ring-[#E7E3DA]"
                  >
                    <p className="font-bold text-[#1F1D1A]">{s.title}</p>
                    <p className="mt-1 leading-relaxed text-[#57524A]">
                      {s.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-6">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-amber-700" />
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Dicas de Estudo Direcionado
                </h2>
              </div>
              <div className="space-y-3">
                {data.study_tips.map((tip) => (
                  <div
                    key={tip.title}
                    className="rounded-xl bg-[#F7F5F0] p-3.5 text-xs ring-1 ring-[#E7E3DA]"
                  >
                    <p className="font-bold text-[#1F1D1A]">{tip.title}</p>
                    <p className="mt-1 leading-relaxed text-[#57524A]">
                      {tip.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 8. EXEMPLOS PRÁTICOS COMENTADOS */}
          {data.practical_examples.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#1F1D1A]">
                  Exemplos Práticos Comentados
                </h2>
                <p className="text-xs text-[#6B655C]">
                  Casos concretos com a fundamentação da resposta correta e a
                  armadilha típica da banca
                </p>
              </div>

              <div className="space-y-4">
                {data.practical_examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-5"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="shrink-0 rounded-lg bg-[#F1EEE7] px-2.5 py-1 font-mono text-xs font-bold text-[#1F1D1A]">
                        Exemplo {idx + 1}
                      </span>
                      <p className="text-sm font-medium leading-relaxed text-[#1F1D1A]">
                        {ex.statement}
                      </p>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs">
                        <p className="font-bold text-emerald-900">
                          Correta · {ex.correct_label}
                        </p>
                        <p className="mt-1 leading-relaxed text-emerald-950/90">
                          {ex.correct_reason}
                        </p>
                      </div>
                      <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 text-xs">
                        <p className="font-bold text-rose-900">
                          Pegadinha · {ex.trap_label}
                        </p>
                        <p className="mt-1 leading-relaxed text-rose-950/90">
                          {ex.trap_reason}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
