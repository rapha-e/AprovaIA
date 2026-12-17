"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  Bookmark,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { ExpressFlashcardsModal } from "@/components/express-flashcards-modal";
import {
  buildGranQuestoesUrl,
  GRAN_ERROR_BOOKMARKLET_HREF,
  parseGranCapturedError,
} from "@/lib/gran-questoes";
import type {
  ErrorNotebookEntry,
  ErrorOutcomeType,
  ErrorRootCause,
  ReviewStage,
  StudyPlan,
  SyllabusTopic,
} from "@/types/database";
import {
  advanceErrorReviewAction,
  createErrorEntryAction,
  deleteErrorEntryAction,
} from "./actions";

type StageFilter = "DUE_NOW" | ReviewStage | "ALL";

const CAUSE_LABELS: Record<ErrorRootCause, string> = {
  BASE: "Falta de Base",
  PEGADINHA_LITERALIDADE: "Pegadinha / Literalidade",
  ATENCAO: "Atenção / Leitura",
};

export function ErrosClient({
  activePlan,
  entries,
  topics,
}: {
  activePlan: StudyPlan | null;
  entries: ErrorNotebookEntry[];
  topics: SyllabusTopic[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [stageFilter, setStageFilter] = useState<StageFilter>("DUE_NOW");
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | ErrorOutcomeType>(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());

  // Form Novo Erro
  const [showAdd, setShowAdd] = useState(false);
  const [discipline, setDiscipline] = useState(topics[0]?.discipline ?? "");
  const [topicId, setTopicId] = useState("");
  const [outcomeType, setOutcomeType] = useState<ErrorOutcomeType>(
    "ERREI_COM_PENALIDADE"
  );
  const [rootCause, setRootCause] = useState<ErrorRootCause>(
    "PEGADINHA_LITERALIDADE"
  );
  const [poisonAssertion, setPoisonAssertion] = useState("");
  const [goldenRule, setGoldenRule] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Importador 1-Clique do Gran Questões
  const [showGranImport, setShowGranImport] = useState(false);
  const [showExpressMode, setShowExpressMode] = useState(false);
  const [granRawInput, setGranRawInput] = useState("");
  const [granFeedback, setGranFeedback] = useState<string | null>(null);
  const [copiedBookmark, setCopiedBookmark] = useState(false);
  const granBookmarkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (showGranImport && granBookmarkRef.current) {
      granBookmarkRef.current.setAttribute("href", GRAN_ERROR_BOOKMARKLET_HREF);
    }
  }, [showGranImport]);

  function handleApplyGranCapture(raw: string) {
    setGranFeedback(null);
    const { data, error } = parseGranCapturedError(raw);
    if (error || !data) {
      setGranFeedback(error ?? "Não foi possível ler o erro capturado.");
      return;
    }

    if (data.discipline) {
      setDiscipline(data.discipline);
      const normDisc = data.discipline.toLowerCase();
      const matchedTopic = topics.find(
        (t) =>
          t.discipline.toLowerCase().includes(normDisc) ||
          normDisc.includes(t.discipline.toLowerCase())
      );
      if (matchedTopic) setTopicId(matchedTopic.id);
    }
    setPoisonAssertion(data.poisonAssertion);
    if (data.goldenRule) setGoldenRule(data.goldenRule);
    setGranRawInput("");
    setShowGranImport(false);
    setShowAdd(true);
  }

  async function handlePasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setGranFeedback("Sua área de transferência está vazia.");
        return;
      }
      handleApplyGranCapture(text);
    } catch {
      setGranFeedback(
        "Cole manualmente (Ctrl+V) na caixa abaixo e clique em Preencher Formulário."
      );
    }
  }

  const nowMs = Date.now();

  const stats = useMemo(() => {
    const dueNow = entries.filter(
      (e) =>
        e.review_stage !== "ARCHIVED" &&
        new Date(e.next_review_at).getTime() <= nowMs
    ).length;
    const penaltyActive = entries.filter(
      (e) =>
        e.review_stage !== "ARCHIVED" &&
        e.outcome_type === "ERREI_COM_PENALIDADE"
    ).length;
    const blankActive = entries.filter(
      (e) =>
        e.review_stage !== "ARCHIVED" && e.outcome_type === "BRANCO_OU_DUVIDA"
    ).length;
    const archived = entries.filter(
      (e) => e.review_stage === "ARCHIVED"
    ).length;
    return { dueNow, penaltyActive, blankActive, archived };
  }, [entries, nowMs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (stageFilter === "DUE_NOW") {
        if (
          e.review_stage === "ARCHIVED" ||
          new Date(e.next_review_at).getTime() > nowMs
        ) {
          return false;
        }
      } else if (stageFilter !== "ALL" && e.review_stage !== stageFilter) {
        return false;
      }

      if (outcomeFilter !== "ALL" && e.outcome_type !== outcomeFilter) {
        return false;
      }

      if (q) {
        const hay =
          `${e.discipline} ${e.poison_assertion} ${e.golden_rule}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, stageFilter, outcomeFilter, search, nowMs]);

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-700" />
        <h1 className="mt-3 text-lg font-bold text-stone-900">
          Nenhum plano ativo configurado
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Configure seu concurso no Onboarding para usar o Caderno de Erros
          24h/7d/30d.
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

  function handleAddError(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setFormError(null);

    startTransition(async () => {
      const res = await createErrorEntryAction({
        planId: activePlan.id,
        topicId: topicId || null,
        discipline,
        outcomeType,
        rootCause,
        poisonAssertion,
        goldenRule,
      });

      if (res.error) {
        setFormError(res.error);
        return;
      }

      setPoisonAssertion("");
      setGoldenRule("");
      setShowAdd(false);
      router.refresh();
    });
  }

  function handleReview(errorId: string, wasCorrect: boolean) {
    startTransition(async () => {
      await advanceErrorReviewAction(errorId, wasCorrect);
      setRevealedIds((prev) => {
        const next = new Set(prev);
        next.delete(errorId);
        return next;
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50/90 px-2.5 py-1 text-xs font-medium text-rose-800 ring-1 ring-rose-200">
            <AlertTriangle className="h-3.5 w-3.5" />
            Ciclo Espaçado 24h → 7d → 30d → Arquivar
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Caderno de Erros Calibrado
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Priorize zerar cards <strong>ERREI -1</strong> (excesso de
            confiança) nos 30 minutos do Bloco C.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => setShowExpressMode(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F1D1A] px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800"
            >
              <Zap className="h-3.5 w-3.5 text-amber-300" />
              <span>Revisão Expressa ({filtered.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-[#F1EEE7]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGranImport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/90 px-3 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Importar do Gran Questões</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar Erro / Dúvida</span>
          </button>
        </div>
      </div>

      {/* Modal Modo Flashcard Expresso */}
      {showExpressMode && (
        <ExpressFlashcardsModal
          entries={filtered}
          isPending={isPending}
          onReview={(errorId, wasCorrect) => {
            startTransition(async () => {
              await advanceErrorReviewAction(errorId, wasCorrect);
              router.refresh();
            });
          }}
          onClose={() => setShowExpressMode(false)}
        />
      )}

      {/* Painel Importador 1-Clique do Gran Questões */}
      {showGranImport && (
        <section className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-sky-950">
                Captura de Erro do Gran Questões (1 Clique · 0 Tokens)
              </h2>
              <p className="mt-0.5 text-sky-900/80">
                Errou uma questão no Gran Questões? Clique no favorito lá para
                copiar enunciado, código e banca — e cole aqui para entrar no
                ciclo 24h/7d/30d.
              </p>
            </div>
            <a
              href={buildGranQuestoesUrl("questoes", activePlan.banca_name)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 font-semibold text-sky-900 ring-1 ring-sky-200 hover:bg-sky-100"
            >
              <span>Abrir Gran Questões</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200/80 bg-white p-3">
            <a
              ref={granBookmarkRef}
              onClick={(e) => {
                e.preventDefault();
                navigator.clipboard.writeText(GRAN_ERROR_BOOKMARKLET_HREF);
                setCopiedBookmark(true);
                setTimeout(() => setCopiedBookmark(false), 2500);
              }}
              className="inline-flex cursor-grab items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 font-semibold text-white hover:bg-sky-800 active:cursor-grabbing"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Capturar Erro Gran → AprovaIA</span>
            </a>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(GRAN_ERROR_BOOKMARKLET_HREF);
                setCopiedBookmark(true);
                setTimeout(() => setCopiedBookmark(false), 2500);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 font-medium text-stone-700 hover:bg-[#F1EEE7]"
            >
              {copiedBookmark ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Código copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar código</span>
                </>
              )}
            </button>

            <span className="text-[11px] text-stone-500">
              Arraste o botão azul para a barra de favoritos. Dica: selecione o
              enunciado da questão se quiser capturar um trecho exato.
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-sky-950">
                Cole aqui (Ctrl+V) o que o favorito copiou:
              </label>
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>Colar Erro Capturado Agora</span>
              </button>
            </div>
            <textarea
              rows={2}
              value={granRawInput}
              onChange={(e) => setGranRawInput(e.target.value)}
              placeholder='{"source":"gran_questoes","questionCode":"Q4309899","discipline":"...","statement":"..."}'
              className="w-full rounded-lg border border-sky-200 bg-white p-2.5 font-mono text-[11px] text-stone-900"
            />
            {granRawInput.trim() && (
              <button
                type="button"
                onClick={() => handleApplyGranCapture(granRawInput)}
                className="rounded-lg bg-sky-800 px-3 py-1.5 font-semibold text-white hover:bg-sky-900"
              >
                Preencher Formulário de Erro →
              </button>
            )}
            {granFeedback && (
              <p className="text-rose-700 font-medium">{granFeedback}</p>
            )}
          </div>
        </section>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-amber-700">
            Vencidos Hoje
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-800">
            {stats.dueNow}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-rose-700">
            ERREI -1 Ativos
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-800">
            {stats.penaltyActive}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-sky-700">
            BRANCO 0 Ativos
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-800">
            {stats.blankActive}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-emerald-700">
            Consolidados (30d+)
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-800">
            {stats.archived}
          </p>
        </div>
      </div>

      {/* Formulário Rápido */}
      {showAdd && (
        <form
          onSubmit={handleAddError}
          className="space-y-4 rounded-xl border border-emerald-200 bg-white shadow-xs p-5"
        >
          <h2 className="text-sm font-semibold text-stone-900">
            Novo Registro (Log de Auditoria Enxuto)
          </h2>

          <div className="grid gap-3 md:grid-cols-3">
            <select
              value={topicId}
              onChange={(e) => {
                setTopicId(e.target.value);
                const found = topics.find((t) => t.id === e.target.value);
                if (found) setDiscipline(found.discipline);
              }}
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            >
              <option value="">Tópico do edital (opcional)</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.discipline}] {t.topic}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              placeholder="Disciplina"
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            />

            <select
              value={outcomeType}
              onChange={(e) =>
                setOutcomeType(e.target.value as ErrorOutcomeType)
              }
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            >
              <option value="ERREI_COM_PENALIDADE">
                [ERREI -1] Perda de ponto líquido
              </option>
              <option value="BRANCO_OU_DUVIDA">
                [BRANCO 0] Deixei em branco ou chutei
              </option>
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <select
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value as ErrorRootCause)}
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            >
              <option value="PEGADINHA_LITERALIDADE">
                Causa: Pegadinha / Literalidade
              </option>
              <option value="BASE">Causa: Falta de Base</option>
              <option value="ATENCAO">Causa: Atenção / Leitura</option>
            </select>
            <input
              type="text"
              required
              value={poisonAssertion}
              onChange={(e) => setPoisonAssertion(e.target.value)}
              placeholder="O Veneno da Assertiva (ex.: banca trocou 'reconhecimento' por 'isolamento')"
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900 md:col-span-2"
            />
          </div>

          <textarea
            rows={3}
            required
            value={goldenRule}
            onChange={(e) => setGoldenRule(e.target.value)}
            placeholder="Regra de Ouro (máx. 3 linhas): resposta direta, comando real ou artigo de lei corrigido."
            className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] p-3 text-xs text-stone-900"
          />

          {formError && (
            <p className="text-xs text-rose-800">{formError}</p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg px-3 py-1.5 text-xs text-stone-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Salvar no Ciclo 24H
            </button>
          </div>
        </form>
      )}

      {/* Abas de Estágio + Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "DUE_NOW", label: `Vencidos Hoje (${stats.dueNow})` },
              { id: "24H", label: "24h" },
              { id: "7D", label: "7 dias" },
              { id: "30D", label: "30 dias" },
              { id: "ARCHIVED", label: "Arquivados" },
              { id: "ALL", label: "Todos" },
            ] as { id: StageFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStageFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                stageFilter === tab.id
                  ? "bg-emerald-100/80 text-emerald-900 ring-1 ring-emerald-300"
                  : "bg-[#F5F3EE] text-stone-600 hover:text-stone-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar card..."
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] py-1.5 pl-8 pr-3 text-xs text-stone-900"
            />
          </div>
          <select
            value={outcomeFilter}
            onChange={(e) =>
              setOutcomeFilter(e.target.value as "ALL" | ErrorOutcomeType)
            }
            className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-800"
          >
            <option value="ALL">Todos os saldos</option>
            <option value="ERREI_COM_PENALIDADE">Só ERREI -1</option>
            <option value="BRANCO_OU_DUVIDA">Só BRANCO 0</option>
          </select>
        </div>
      </div>

      {/* Lista de Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-200 p-10 text-center text-sm text-stone-500">
          {stageFilter === "DUE_NOW"
            ? "Parabéns! Fila de revisão vencida zerada no momento."
            : "Nenhum card encontrado neste filtro."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((card) => {
            const revealed =
              revealedIds.has(card.id) || card.review_stage === "ARCHIVED";
            const nextDate = new Date(card.next_review_at).toLocaleDateString(
              "pt-BR"
            );

            return (
              <div
                key={card.id}
                className="flex flex-col justify-between space-y-3 rounded-xl border border-stone-200 bg-white shadow-xs p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          card.outcome_type === "ERREI_COM_PENALIDADE"
                            ? "bg-rose-100/80 text-rose-800"
                            : "bg-amber-100/80 text-amber-800"
                        }`}
                      >
                        {card.outcome_type === "ERREI_COM_PENALIDADE"
                          ? "ERREI -1"
                          : "BRANCO 0"}
                      </span>
                      <span className="rounded bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-800">
                        {card.review_stage}
                      </span>
                      <span className="text-[11px] text-stone-600">
                        {CAUSE_LABELS[card.root_cause]}
                      </span>
                    </div>

                    <button
                      type="button"
                      title="Excluir card"
                      disabled={isPending}
                      onClick={() => {
                        startTransition(async () => {
                          await deleteErrorEntryAction(card.id);
                          router.refresh();
                        });
                      }}
                      className="rounded p-1 text-stone-500 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                    {card.discipline}
                  </p>

                  <div className="rounded-lg bg-[#F5F3EE] p-3 text-xs text-stone-800 ring-1 ring-stone-200">
                    <span className="font-semibold text-rose-800">
                      Veneno / Gatilho:{" "}
                    </span>
                    {card.poison_assertion}
                  </div>

                  {revealed ? (
                    <div className="rounded-lg bg-emerald-50/60 p-3 text-xs text-emerald-950 ring-1 ring-emerald-200">
                      <span className="font-semibold text-emerald-700">
                        Regra de Ouro:{" "}
                      </span>
                      {card.golden_rule}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => {
                          const next = new Set(prev);
                          next.add(card.id);
                          return next;
                        })
                      }
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-stone-300 py-2.5 text-xs font-semibold text-sky-800 hover:border-sky-500/50 hover:bg-sky-50/60"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Tente responder em voz alta e clique para revelar</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-stone-500">
                    {card.review_stage === "ARCHIVED" ? (
                      <>
                        <Archive className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Consolidado ({card.consecutive_hits} acertos)</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        <span>Próxima revisão: {nextDate}</span>
                      </>
                    )}
                  </span>

                  {card.review_stage !== "ARCHIVED" && revealed && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleReview(card.id, false)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-100/80 px-2.5 py-1 font-semibold text-rose-900 ring-1 ring-rose-300 hover:bg-rose-500/30"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Errei (24h)</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleReview(card.id, true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-100/80 px-2.5 py-1 font-semibold text-emerald-900 ring-1 ring-emerald-300 hover:bg-emerald-500/30"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Acertei (Avançar)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
