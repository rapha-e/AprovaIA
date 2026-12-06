"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookMarked,
  Check,
  Copy,
  Dna,
  ExternalLink,
  FileSearch,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  BancaDnaProfile,
  PastExamQuestion,
  StudyPlan,
  SyllabusTopic,
} from "@/types/database";
import {
  addPastQuestionAction,
  deleteDnaProfileAction,
  deletePastQuestionAction,
  importBatchQuestionsAction,
  linkQuestionTopicAction,
  recalculateIncidenceAction,
} from "./actions";

export function CorpusClient({
  activePlan,
  questions,
  dnaProfiles,
  topics,
  aiMode,
}: {
  activePlan: StudyPlan | null;
  questions: PastExamQuestion[];
  dnaProfiles: BancaDnaProfile[];
  topics: SyllabusTopic[];
  aiMode: "manual_google_ai_pro" | "gemini_api";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [tab, setTab] = useState<"dna" | "ingest" | "acervo">("dna");

  // Extração DNA
  const [dnaDiscipline, setDnaDiscipline] = useState("ALL");
  const [dnaLoading, setDnaLoading] = useState(false);
  const [dnaPrompt, setDnaPrompt] = useState<string | null>(null);
  const [dnaJson, setDnaJson] = useState("");
  const [dnaFeedback, setDnaFeedback] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Ingestão em Lote
  const [ingestMode, setIngestMode] = useState<"batch" | "single">("batch");
  const [examTitle, setExamTitle] = useState("");
  const [examYear, setExamYear] = useState(String(new Date().getFullYear()));
  const [discipline, setDiscipline] = useState("");
  const [topicId, setTopicId] = useState("");
  const [batchText, setBatchText] = useState("");
  const [singleNumber, setSingleNumber] = useState("");
  const [singleStatement, setSingleStatement] = useState("");
  const [singleAnswer, setSingleAnswer] = useState("C");
  const [ingestFeedback, setIngestFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // Filtro Acervo
  const [acervoDiscipline, setAcervoDiscipline] = useState("ALL");

  const disciplinesFromData = useMemo(() => {
    const set = new Set<string>();
    topics.forEach((t) => set.add(t.discipline));
    questions.forEach((q) => set.add(q.discipline));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [topics, questions]);

  const incidenceRanking = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of questions) {
      counts.set(q.discipline, (counts.get(q.discipline) ?? 0) + 1);
    }
    const total = questions.length || 1;
    return Array.from(counts.entries())
      .map(([disc, count]) => ({
        discipline: disc,
        count,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    if (acervoDiscipline === "ALL") return questions;
    return questions.filter((q) => q.discipline === acervoDiscipline);
  }, [questions, acervoDiscipline]);

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8 text-center">
        <FileSearch className="mx-auto h-8 w-8 text-emerald-400" />
        <h1 className="mt-3 text-lg font-bold text-zinc-100">
          Nenhum plano ativo encontrado
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Configure seu concurso e banca no Onboarding antes de subir o Corpus
          de Provas.
        </p>
        <Link
          href="/onboarding"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          <Sparkles className="h-4 w-4" />
          <span>Ir para Onboarding</span>
        </Link>
      </div>
    );
  }

  const searchQuery = encodeURIComponent(
    `${activePlan.title} ${activePlan.banca_name} prova anterior gabarito pdf`
  );

  async function handleExtractDna(withManualJson: boolean) {
    if (!activePlan) return;
    setDnaLoading(true);
    setDnaFeedback(null);

    try {
      const res = await fetch("/api/ai/extract-banca-dna", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: activePlan.id,
          disciplineFilter: dnaDiscipline,
          manualJsonInput: withManualJson ? dnaJson : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao extrair DNA.");

      if (data.status === "AWAITING_MANUAL_JSON") {
        setDnaPrompt(data.manualPrompt);
        setDnaFeedback({
          type: "info",
          text: "Prompt gerado! Rode no Google AI Pro e cole o JSON abaixo.",
        });
      } else {
        setDnaFeedback({
          type: "success",
          text: `${data.savedCount} perfil(is) de DNA da Banca salvos (${data.modelTier}).`,
        });
        setDnaJson("");
        router.refresh();
      }
    } catch (err) {
      setDnaFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Falha ao extrair DNA.",
      });
    } finally {
      setDnaLoading(false);
    }
  }

  function handleBatchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setIngestFeedback(null);

    startTransition(async () => {
      const res = await importBatchQuestionsAction({
        planId: activePlan.id,
        banca: activePlan.banca_name,
        examTitle,
        examYear: examYear ? Number(examYear) : null,
        discipline,
        topicId: topicId || null,
        rawText: batchText,
      });

      if (res.error) {
        setIngestFeedback({ type: "error", text: res.error });
        return;
      }

      setBatchText("");
      setIngestFeedback({
        type: "success",
        text: `${res.insertedCount} questões importadas no Corpus e incidência 80/20 atualizada!`,
      });
      router.refresh();
    });
  }

  function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setIngestFeedback(null);

    startTransition(async () => {
      const res = await addPastQuestionAction({
        planId: activePlan.id,
        banca: activePlan.banca_name,
        examTitle,
        examYear: examYear ? Number(examYear) : null,
        questionNumber: singleNumber,
        discipline,
        topicId: topicId || null,
        statement: singleStatement,
        officialAnswer: singleAnswer,
      });

      if (res.error) {
        setIngestFeedback({ type: "error", text: res.error });
        return;
      }

      setSingleNumber("");
      setSingleStatement("");
      setIngestFeedback({
        type: "success",
        text: "Questão salva no Corpus e incidência recalculada!",
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-300 ring-1 ring-indigo-500/25">
            <Dna className="h-3.5 w-3.5" />
            Engenharia Reversa · {activePlan.banca_name}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-100">
            Corpus de Provas & DNA da Banca
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Suba questões oficiais anteriores para mapear o 80/20 de incidência
            e extrair a assinatura sintática que calibra suas micro-baterias.
          </p>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            startTransition(async () => {
              await recalculateIncidenceAction(activePlan.id);
              router.refresh();
            });
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Recalcular Incidência 80/20</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">
            Questões no Corpus
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-100">
            {questions.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <p className="text-[11px] uppercase tracking-wider text-indigo-400">
            Perfis de DNA
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-300">
            {dnaProfiles.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <p className="text-[11px] uppercase tracking-wider text-emerald-400">
            Disciplinas no Corpus
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-300">
            {incidenceRanking.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <p className="text-[11px] uppercase tracking-wider text-amber-400">
            Maior Incidência
          </p>
          <p className="mt-1 truncate text-sm font-bold text-amber-300">
            {incidenceRanking[0]
              ? `${incidenceRanking[0].discipline} (${incidenceRanking[0].pct}%)`
              : "Sem dados ainda"}
          </p>
        </div>
      </div>

      {/* Mapa 80/20 */}
      {incidenceRanking.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Mapa de Incidência Real no Corpus (Regra 80/20)
          </h2>
          <div className="mt-3 space-y-2.5">
            {incidenceRanking.slice(0, 6).map((row) => (
              <div key={row.discipline} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">
                    {row.discipline}
                  </span>
                  <span className="text-zinc-400">
                    {row.count} itens ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${Math.max(4, row.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Abas */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { id: "dna" as const, label: `DNA da Banca (${dnaProfiles.length})` },
          { id: "ingest" as const, label: "Ingerir Provas Anteriores" },
          {
            id: "acervo" as const,
            label: `Acervo do Corpus (${questions.length})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === t.id
                ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ABA 1: DNA DA BANCA */}
      {tab === "dna" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Extrair / Atualizar DNA da Banca (Tier 2 · Reasoning)
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Analisa amostras podadas do seu Corpus para mapear fontes
                  primárias, padrões de pegadinha e estilo de assertiva.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={dnaDiscipline}
                  onChange={(e) => setDnaDiscipline(e.target.value)}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="ALL">Todas as disciplinas do corpus</option>
                  {disciplinesFromData.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={dnaLoading}
                  onClick={() => handleExtractDna(false)}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  <Dna className="h-4 w-4" />
                  <span>
                    {dnaLoading
                      ? "Analisando..."
                      : aiMode === "gemini_api"
                        ? "Extrair DNA com Gemini Pro"
                        : "Gerar Prompt DNA (Google AI Pro)"}
                  </span>
                </button>
              </div>
            </div>

            {dnaPrompt && (
              <div className="mt-4 space-y-2 rounded-lg bg-zinc-950 p-3 ring-1 ring-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-sky-300">
                    Prompt pronto para Google AI Pro:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(dnaPrompt);
                      setCopiedPrompt(true);
                      setTimeout(() => setCopiedPrompt(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-2 py-1 text-[11px] text-sky-200"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto text-[11px] text-zinc-400">
                  {dnaPrompt}
                </pre>
              </div>
            )}

            {/* Importação opcional via JSON do Google AI Pro */}
            <details className="mt-4">
              <summary className="cursor-pointer text-xs font-medium text-zinc-400 hover:text-zinc-200">
                Ou importar JSON de DNA gerado manualmente no Google AI Pro
              </summary>
              <div className="mt-2 space-y-2">
                <textarea
                  rows={4}
                  value={dnaJson}
                  onChange={(e) => setDnaJson(e.target.value)}
                  placeholder='{"profiles": [{"discipline": "...", "primary_sources": [...], "trap_patterns": [...], "question_style_summary": "..."}]}'
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-100"
                />
                <button
                  type="button"
                  disabled={dnaLoading || !dnaJson.trim()}
                  onClick={() => handleExtractDna(true)}
                  className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
                >
                  Validar Zod e Importar DNA
                </button>
              </div>
            </details>

            {dnaFeedback && (
              <div
                className={`mt-3 rounded-lg px-3 py-2 text-xs ${
                  dnaFeedback.type === "error"
                    ? "border border-rose-500/30 bg-rose-500/10 text-rose-200"
                    : dnaFeedback.type === "success"
                      ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                      : "border border-sky-500/30 bg-sky-500/10 text-sky-200"
                }`}
              >
                {dnaFeedback.text}
              </div>
            )}
          </div>

          {dnaProfiles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
              Nenhum perfil de DNA extraído ainda. Vá em{" "}
              <button
                type="button"
                onClick={() => setTab("ingest")}
                className="text-indigo-400 hover:underline"
              >
                Ingerir Provas Anteriores
              </button>{" "}
              e depois clique em <strong>Extrair DNA</strong>.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {dnaProfiles.map((profile) => (
                <div
                  key={profile.id}
                  className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                        {profile.banca}
                      </span>
                      <h3 className="text-base font-bold text-zinc-100">
                        {profile.discipline}
                      </h3>
                    </div>
                    <button
                      type="button"
                      title="Excluir perfil"
                      onClick={() => {
                        startTransition(async () => {
                          await deleteDnaProfileAction(profile.id);
                          router.refresh();
                        });
                      }}
                      className="rounded p-1 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-300">
                    {profile.question_style_summary}
                  </p>

                  {profile.primary_sources.length > 0 && (
                    <div>
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                        <BookMarked className="h-3.5 w-3.5" />
                        Fontes Primárias Preferidas
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.primary_sources.map((src) => (
                          <span
                            key={src}
                            className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 ring-1 ring-emerald-500/20"
                          >
                            {src}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {profile.trap_patterns.length > 0 && (
                    <div>
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Padrões de Pegadinha (Veneno)
                      </p>
                      <ul className="space-y-1 text-xs text-zinc-300">
                        {profile.trap_patterns.map((trap) => (
                          <li key={trap} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                            <span>{trap}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: INGERIR PROVAS */}
      {tab === "ingest" && (
        <div className="space-y-5">
          {/* Assistente de Busca Guiada */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Assistente de Busca Guiada (Sem Scraping Frágil)
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Localize cadernos oficiais e gabaritos definitivos pós-recursos
              para manter seu Corpus limpo:
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={`https://www.google.com/search?q=${searchQuery}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-zinc-800 hover:bg-zinc-900"
              >
                <span>Buscar PDFs no Google</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`https://www.pciconcursos.com.br/provas/${encodeURIComponent(activePlan.banca_name.toLowerCase())}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-zinc-800 hover:bg-zinc-900"
              >
                <span>PCI Concursos ({activePlan.banca_name})</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://questoes.grancursosonline.com.br/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-zinc-800 hover:bg-zinc-900"
              >
                <span>Gran Questões</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
            <div className="mb-4 flex gap-2">
              <button
                type="button"
                onClick={() => setIngestMode("batch")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  ingestMode === "batch"
                    ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                    : "bg-zinc-950 text-zinc-400"
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Importar em Lote (Texto Colado)</span>
              </button>
              <button
                type="button"
                onClick={() => setIngestMode("single")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  ingestMode === "single"
                    ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                    : "bg-zinc-950 text-zinc-400"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Cadastrar Item Individual</span>
              </button>
            </div>

            <form
              onSubmit={
                ingestMode === "batch" ? handleBatchSubmit : handleSingleSubmit
              }
              className="space-y-4"
            >
              <div className="grid gap-3 md:grid-cols-4">
                <input
                  type="text"
                  required
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="Prova (Ex.: PF Perito Área 3)"
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 md:col-span-2"
                />
                <input
                  type="number"
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  placeholder="Ano"
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                />
                <input
                  type="text"
                  required
                  list="disciplines-list"
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value)}
                  placeholder="Disciplina"
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                />
                <datalist id="disciplines-list">
                  {disciplinesFromData.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
              >
                <option value="">
                  Vincular a um tópico específico do edital (opcional)
                </option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.discipline}] {t.topic}
                  </option>
                ))}
              </select>

              {ingestMode === "batch" ? (
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">
                    Cole 1 questão por linha, terminando com o gabarito oficial
                    entre colchetes: <code className="text-zinc-200">[C]</code>{" "}
                    ou <code className="text-zinc-200">[E]</code> (ou{" "}
                    <code className="text-zinc-200">[A]..[E]</code>).
                  </label>
                  <textarea
                    rows={8}
                    required
                    value={batchText}
                    onChange={(e) => setBatchText(e.target.value)}
                    placeholder={`51. O isolamento do local de crime constitui a primeira etapa da cadeia de custódia prevista no art. 158-B do CPP. [E]\n52. A aquisição bit-stream garante cópia integral dos setores alocados e não alocados da mídia. [C]`}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-3 md:grid-cols-3">
                    <input
                      type="text"
                      value={singleNumber}
                      onChange={(e) => setSingleNumber(e.target.value)}
                      placeholder="Nº da questão (opcional)"
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                    />
                    <select
                      value={singleAnswer}
                      onChange={(e) => setSingleAnswer(e.target.value)}
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 md:col-span-2"
                    >
                      <option value="C">Gabarito Oficial: CERTO (C)</option>
                      <option value="E">Gabarito Oficial: ERRADO (E)</option>
                      <option value="A">Alternativa A</option>
                      <option value="B">Alternativa B</option>
                      <option value="D">Alternativa D</option>
                    </select>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={singleStatement}
                    onChange={(e) => setSingleStatement(e.target.value)}
                    placeholder="Cole o enunciado completo da questão oficial..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-100"
                  />
                </div>
              )}

              {ingestFeedback && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs ${
                    ingestFeedback.type === "error"
                      ? "border border-rose-500/30 bg-rose-500/10 text-rose-200"
                      : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  }`}
                >
                  {ingestFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>
                  {isPending
                    ? "Salvando..."
                    : ingestMode === "batch"
                      ? "Importar Lote no Corpus"
                      : "Salvar Questão no Corpus"}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABA 3: ACERVO DO CORPUS */}
      {tab === "acervo" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <select
              value={acervoDiscipline}
              onChange={(e) => setAcervoDiscipline(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
            >
              <option value="ALL">
                Todas as disciplinas ({questions.length})
              </option>
              {disciplinesFromData.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
              Nenhuma questão cadastrada neste filtro.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q) => (
                <div
                  key={q.id}
                  className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-zinc-800 px-2 py-0.5 font-semibold text-zinc-200">
                        {q.exam_title}
                        {q.exam_year ? ` (${q.exam_year})` : ""}
                        {q.question_number ? ` · Q${q.question_number}` : ""}
                      </span>
                      <span className="text-indigo-300">{q.discipline}</span>
                      <span
                        className={`rounded px-2 py-0.5 font-bold ${
                          q.official_answer === "C"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : q.official_answer === "E"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-sky-500/15 text-sky-300"
                        }`}
                      >
                        Gab: {q.official_answer}
                      </span>
                    </div>

                    <button
                      type="button"
                      title="Excluir questão (ex.: anulada)"
                      disabled={isPending}
                      onClick={() => {
                        startTransition(async () => {
                          await deletePastQuestionAction(q.id, activePlan.id);
                          router.refresh();
                        });
                      }}
                      className="rounded p-1 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-200">
                    {q.statement}
                  </p>

                  <select
                    value={q.topic_id ?? ""}
                    disabled={isPending}
                    onChange={(e) => {
                      const nextTopicId = e.target.value || null;
                      startTransition(async () => {
                        await linkQuestionTopicAction(
                          q.id,
                          nextTopicId,
                          activePlan.id
                        );
                        router.refresh();
                      });
                    }}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-300"
                  >
                    <option value="">Sem vínculo direto com tópico</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        [{t.discipline}] {t.topic}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
