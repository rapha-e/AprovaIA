"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  Filter,
  GitBranch,
  GraduationCap,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { buildGranQuestoesUrl } from "@/lib/gran-questoes";
import type {
  CourseMapping,
  MaterialType,
  PriorityLevel,
  StudyPlan,
  SyllabusArea,
  SyllabusTopic,
  ThermometerStatus,
  TopicStatus,
} from "@/types/database";
import {
  addCourseMappingAction,
  createManualTopicAction,
  deduplicatePlanTopicsAction,
  deleteTopicAction,
  toggleCourseMappingAction,
  updateTopicAction,
} from "./actions";

const THERMO_STYLES: Record<
  ThermometerStatus,
  { label: string; badge: string }
> = {
  VERDE: {
    label: "Verde (≥80%)",
    badge: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  },
  AMARELO: {
    label: "Amarelo (60–79%)",
    badge: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  VERMELHO: {
    label: "Vermelho (<60%)",
    badge: "bg-rose-50 text-rose-800 ring-rose-200",
  },
  NEUTRO: {
    label: "Sem Bateria",
    badge: "bg-stone-200/80 text-stone-600 ring-stone-300",
  },
};

const PRIORITY_STYLES: Record<PriorityLevel, string> = {
  ALTA: "bg-rose-50/90 text-rose-800 ring-rose-200",
  MEDIA: "bg-sky-50/90 text-sky-800 ring-sky-200",
  BAIXA: "bg-stone-200 text-stone-600 ring-stone-300",
};

function getReverseStudyHint(topic: SyllabusTopic): string {
  if (topic.thermometer === "NEUTRO") {
    return "Faça micro-bateria inicial para calibrar (80%/65%)";
  }
  if (topic.net_accuracy_pct >= 80) {
    return "Estudo Reverso: pular teoria longa, manter revisão 7d/30d";
  }
  if (topic.net_accuracy_pct >= 65) {
    return "Estudo Cirúrgico: revisar só subtópicos errados + lei seca";
  }
  return "Base Crítica: estudar PDF/aula completa vinculada";
}

export function EditalClient({
  activePlan,
  topics,
  mappings,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  mappings: CourseMapping[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Filtros
  const [query, setQuery] = useState("");
  const [areaFilter, setAreaFilter] = useState<"ALL" | SyllabusArea>("ALL");
  const [thermoFilter, setThermoFilter] = useState<"ALL" | ThermometerStatus>(
    "ALL"
  );
  const [bridgeOnly, setBridgeOnly] = useState(false);

  // Form Novo Tópico
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newArea, setNewArea] = useState<SyllabusArea>("ESPECIFICO");
  const [newDiscipline, setNewDiscipline] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newSubtopic, setNewSubtopic] = useState("");
  const [newPriority, setNewPriority] = useState<PriorityLevel>("ALTA");
  const [newBridge, setNewBridge] = useState(false);

  // Form Novo Vínculo de Aula em um tópico específico
  const [linkingTopicId, setLinkingTopicId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonProvider, setLessonProvider] = useState("Gran Cursos");
  const [lessonType, setLessonType] = useState<MaterialType>("PDF_E_VIDEO");
  const [lessonUrl, setLessonUrl] = useState("");

  const [feedback, setFeedback] = useState<string | null>(null);

  const mappingsByTopic = useMemo(() => {
    const map = new Map<string, CourseMapping[]>();
    for (const m of mappings) {
      if (!m.topic_id) continue;
      const arr = map.get(m.topic_id) ?? [];
      arr.push(m);
      map.set(m.topic_id, arr);
    }
    return map;
  }, [mappings]);

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((t) => {
      if (areaFilter !== "ALL" && t.area !== areaFilter) return false;
      if (thermoFilter !== "ALL" && t.thermometer !== thermoFilter)
        return false;
      if (bridgeOnly && !t.is_cross_domain_bridge) return false;
      if (q) {
        const hay =
          `${t.discipline} ${t.topic} ${t.subtopic ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [topics, query, areaFilter, thermoFilter, bridgeOnly]);

  const groupedByDiscipline = useMemo(() => {
    const groups = new Map<string, SyllabusTopic[]>();
    for (const t of filteredTopics) {
      const list = groups.get(t.discipline) ?? [];
      list.push(t);
      groups.set(t.discipline, list);
    }
    return Array.from(groups.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
  }, [filteredTopics]);

  const stats = useMemo(() => {
    const total = topics.length;
    const validated = topics.filter(
      (t) => t.status === "VALIDADO" || t.thermometer === "VERDE"
    ).length;
    const bridges = topics.filter((t) => t.is_cross_domain_bridge).length;
    const linked = mappings.length;
    const seenKeys = new Set<string>();
    let duplicates = 0;
    for (const t of topics) {
      const k = `${t.discipline}::${t.topic}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (seenKeys.has(k)) duplicates += 1;
      else seenKeys.add(k);
    }
    return { total, validated, bridges, linked, duplicates };
  }, [topics, mappings]);

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs p-8 text-center">
        <BookOpen className="mx-auto h-8 w-8 text-emerald-700" />
        <h1 className="mt-3 text-lg font-bold text-stone-900">
          Nenhum plano de concurso ativo
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Configure seu concurso, banca e importe seu edital no Onboarding para
          começar.
        </p>
        <Link
          href="/onboarding"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <Sparkles className="h-4 w-4" />
          <span>Ir para o Onboarding</span>
        </Link>
      </div>
    );
  }

  function handleAddTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await createManualTopicAction({
        planId: activePlan.id,
        area: newArea,
        discipline: newDiscipline,
        topic: newTopic,
        subtopic: newSubtopic,
        priority: newPriority,
        is_cross_domain_bridge: newBridge,
      });

      if (res.error) {
        setFeedback(res.error);
        return;
      }

      setNewTopic("");
      setNewSubtopic("");
      setNewBridge(false);
      setShowAddTopic(false);
      router.refresh();
    });
  }

  function handleAddMapping(e: React.FormEvent, topicId: string) {
    e.preventDefault();
    if (!activePlan || !lessonTitle.trim()) return;

    startTransition(async () => {
      const res = await addCourseMappingAction({
        planId: activePlan.id,
        topicId,
        providerName: lessonProvider,
        courseTitle: activePlan.title,
        lessonTitle,
        materialType: lessonType,
        courseUrl: lessonUrl,
      });

      if (res.error) {
        setFeedback(res.error);
        return;
      }

      setLessonTitle("");
      setLessonUrl("");
      setLinkingTopicId(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
            <BookOpen className="h-3.5 w-3.5" />
            {activePlan.title} · {activePlan.banca_name}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
            Edital Verticalizado & Aulas Vinculadas
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Controle de cobertura, termômetro semafórico, estudo reverso
            (80%/65%) e atalho direto para suas aulas do cursinho.
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-[#F1EEE7]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / PDF</span>
          </button>
          {stats.duplicates > 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                startTransition(async () => {
                  const res = await deduplicatePlanTopicsAction(activePlan.id);
                  if (res.error) setFeedback(res.error);
                  router.refresh();
                });
              }}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
              Limpar {stats.duplicates}{" "}
              {stats.duplicates === 1 ? "Duplicata" : "Duplicatas"}
            </button>
          )}
          <Link
            href="/onboarding"
            className="rounded-lg border border-stone-200 bg-[#F5F3EE] px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-stone-200"
          >
            Importar via IA / JSON
          </Link>
          <button
            type="button"
            onClick={() => setShowAddTopic((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Tópico</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-stone-600">
            Total de Tópicos
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-emerald-700">
            Validados / Verde
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-800">
            {stats.validated}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-amber-700">
            Ponte Interdisciplinar
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-800">
            {stats.bridges}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white shadow-xs p-4">
          <p className="text-[11px] uppercase tracking-wider text-sky-700">
            Aulas Vinculadas
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-800">{stats.linked}</p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-900">
          {feedback}
        </div>
      )}

      {/* Formulário de Novo Tópico */}
      {showAddTopic && (
        <form
          onSubmit={handleAddTopic}
          className="space-y-4 rounded-xl border border-emerald-200 bg-white shadow-xs p-5"
        >
          <h2 className="text-sm font-semibold text-stone-900">
            Adicionar Tópico Manualmente
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            <select
              value={newArea}
              onChange={(e) => setNewArea(e.target.value as SyllabusArea)}
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            >
              <option value="ESPECIFICO">Bloco A · Específico</option>
              <option value="BASICO_JURIDICO">Bloco B · Básico/Jurídico</option>
            </select>
            <input
              type="text"
              required
              value={newDiscipline}
              onChange={(e) => setNewDiscipline(e.target.value)}
              placeholder="Disciplina (ex.: Computação Forense)"
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            >
              <option value="ALTA">Prioridade Alta (80/20)</option>
              <option value="MEDIA">Prioridade Média</option>
              <option value="BAIXA">Prioridade Baixa</option>
            </select>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              type="text"
              required
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Tópico principal do edital"
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            />
            <input
              type="text"
              value={newSubtopic}
              onChange={(e) => setNewSubtopic(e.target.value)}
              placeholder="Subtópicos / Normas / Artigos (opcional)"
              className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs text-stone-900"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={newBridge}
                onChange={(e) => setNewBridge(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <span>Marcar como [PONTE INTERDISCIPLINAR]</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddTopic(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-stone-600 hover:text-stone-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Salvar Tópico
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Barra de Filtros */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white shadow-xs p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-stone-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar disciplina, tópico ou norma..."
            className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] py-2 pl-8 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-stone-500" />
          <select
            value={areaFilter}
            onChange={(e) =>
              setAreaFilter(e.target.value as "ALL" | SyllabusArea)
            }
            className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-2 text-xs text-stone-800"
          >
            <option value="ALL">Todas as Áreas</option>
            <option value="ESPECIFICO">Bloco A · Específico</option>
            <option value="BASICO_JURIDICO">Bloco B · Básico/Jurídico</option>
          </select>

          <select
            value={thermoFilter}
            onChange={(e) =>
              setThermoFilter(e.target.value as "ALL" | ThermometerStatus)
            }
            className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-2 text-xs text-stone-800"
          >
            <option value="ALL">Todos os Termômetros</option>
            <option value="VERMELHO">Vermelho (&lt;60%)</option>
            <option value="AMARELO">Amarelo (60–79%)</option>
            <option value="VERDE">Verde (≥80%)</option>
            <option value="NEUTRO">Sem Bateria</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setBridgeOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ring-1 transition-colors ${
            bridgeOnly
              ? "bg-amber-100/80 text-amber-900 ring-amber-300"
              : "bg-[#FAF9F6] text-stone-600 ring-stone-200 hover:text-stone-800"
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" />
          <span>Só Ponte Interdisciplinar</span>
        </button>
      </div>

      {/* Lista Verticalizada por Disciplina */}
      {groupedByDiscipline.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-200 p-10 text-center text-sm text-stone-500">
          Nenhum tópico encontrado. Importe seu edital no{" "}
          <Link href="/onboarding" className="text-emerald-700 hover:underline">
            Onboarding
          </Link>{" "}
          ou clique em <strong>+ Novo Tópico</strong>.
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDiscipline.map(([discipline, discTopics]) => (
            <section
              key={discipline}
              className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 bg-[#F5F3EE] px-4 py-3">
                <h2 className="text-sm font-semibold text-stone-900">
                  {discipline}
                </h2>
                <span className="text-xs text-stone-600">
                  {discTopics.length}{" "}
                  {discTopics.length === 1 ? "tópico" : "tópicos"}
                </span>
              </div>

              <div className="divide-y divide-stone-200">
                {discTopics.map((item) => {
                  const topicLessons = mappingsByTopic.get(item.id) ?? [];
                  const thermo = THERMO_STYLES[item.thermometer];

                  return (
                    <div key={item.id} className="space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${PRIORITY_STYLES[item.priority]}`}
                            >
                              {item.priority}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${thermo.badge}`}
                            >
                              {thermo.label}
                            </span>
                            {item.incidence_score > 0 && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 ring-1 ring-indigo-200">
                                Incidência: {item.incidence_score}
                              </span>
                            )}
                            {item.is_cross_domain_bridge && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                <GitBranch className="h-2.5 w-2.5" />
                                PONTE INTERDISCIPLINAR
                              </span>
                            )}
                          </div>

                          <p className="text-sm font-medium text-stone-900">
                            {item.topic}
                          </p>
                          {item.subtopic && (
                            <p className="text-xs text-stone-600">
                              {item.subtopic}
                            </p>
                          )}
                          <p className="text-[11px] text-stone-500">
                            {getReverseStudyHint(item)}
                          </p>
                        </div>

                        {/* Controles rápidos */}
                        <div className="flex items-center gap-2">
                          <select
                            value={item.status}
                            disabled={isPending}
                            onChange={(e) => {
                              const status = e.target.value as TopicStatus;
                              startTransition(async () => {
                                await updateTopicAction(item.id, { status });
                                router.refresh();
                              });
                            }}
                            className="rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-800"
                          >
                            <option value="NAO_INICIADO">Não iniciado</option>
                            <option value="EM_ANDAMENTO">Em andamento</option>
                            <option value="REVISANDO">Revisando</option>
                            <option value="VALIDADO">Validado</option>
                          </select>

                          <a
                            href={buildGranQuestoesUrl(
                              "questoes",
                              `${item.discipline} ${item.topic}`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Resolver questões reais deste tópico no Gran Questões"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/80 px-2 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
                          >
                            <span>Gran Q</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>

                          <button
                            type="button"
                            title="Vincular aula do cursinho"
                            onClick={() =>
                              setLinkingTopicId(
                                linkingTopicId === item.id ? null : item.id
                              )
                            }
                            className="rounded-lg border border-stone-200 bg-[#FAF9F6] p-1.5 text-stone-600 hover:text-sky-800"
                          >
                            <GraduationCap className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            title="Excluir tópico"
                            disabled={isPending}
                            onClick={() => {
                              startTransition(async () => {
                                await deleteTopicAction(item.id);
                                router.refresh();
                              });
                            }}
                            className="rounded-lg border border-stone-200 bg-[#FAF9F6] p-1.5 text-stone-500 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Aulas vinculadas do Cursinho */}
                      {topicLessons.length > 0 && (
                        <div className="space-y-1.5 rounded-lg bg-[#F5F3EE] p-2.5 ring-1 ring-stone-200">
                          {topicLessons.map((lesson) => (
                            <div
                              key={lesson.id}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <button
                                  type="button"
                                  title={
                                    lesson.completed
                                      ? "Marcar como pendente"
                                      : "Marcar aula como concluída"
                                  }
                                  onClick={() => {
                                    startTransition(async () => {
                                      await toggleCourseMappingAction(
                                        lesson.id,
                                        !lesson.completed
                                      );
                                      router.refresh();
                                    });
                                  }}
                                  className="shrink-0"
                                >
                                  {lesson.completed ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                                  ) : (
                                    <Circle className="h-4 w-4 text-stone-400 hover:text-emerald-700" />
                                  )}
                                </button>

                                {lesson.course_url ? (
                                  <a
                                    href={lesson.course_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`inline-flex min-w-0 items-center gap-1.5 font-medium hover:underline ${
                                      lesson.completed
                                        ? "text-stone-500 line-through"
                                        : "text-sky-900"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {lesson.lesson_title}
                                    </span>
                                    <ExternalLink className="h-3 w-3 shrink-0 text-sky-700" />
                                  </a>
                                ) : (
                                  <span
                                    className={
                                      lesson.completed
                                        ? "text-stone-500 line-through"
                                        : "text-stone-700"
                                    }
                                  >
                                    {lesson.lesson_title}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Mini form para vincular aula */}
                      {linkingTopicId === item.id && (
                        <form
                          onSubmit={(e) => handleAddMapping(e, item.id)}
                          className="grid gap-2 rounded-lg border border-sky-200 bg-sky-50/60 p-3 md:grid-cols-4"
                        >
                          <input
                            type="text"
                            value={lessonProvider}
                            onChange={(e) => setLessonProvider(e.target.value)}
                            placeholder="Cursinho"
                            className="rounded border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-900"
                          />
                          <input
                            type="text"
                            required
                            value={lessonTitle}
                            onChange={(e) => setLessonTitle(e.target.value)}
                            placeholder="Ex.: Aula 04 - Cadeia de Custódia (PDF)"
                            className="rounded border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-900 md:col-span-2"
                          />
                          <select
                            value={lessonType}
                            onChange={(e) =>
                              setLessonType(e.target.value as MaterialType)
                            }
                            className="rounded border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-900"
                          >
                            <option value="PDF_E_VIDEO">PDF + Vídeo</option>
                            <option value="PDF">PDF</option>
                            <option value="VIDEO">Vídeo</option>
                            <option value="QUESTOES">Questões</option>
                          </select>
                          <input
                            type="url"
                            value={lessonUrl}
                            onChange={(e) => setLessonUrl(e.target.value)}
                            placeholder="URL direta da aula (opcional)"
                            className="rounded border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-stone-900 md:col-span-3"
                          />
                          <button
                            type="submit"
                            disabled={isPending}
                            className="rounded bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            Vincular Aula
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
