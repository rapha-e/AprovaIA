"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  GitFork,
  Headphones,
  Mic,
  MicOff,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { createErrorEntryAction } from "@/app/(app)/erros/actions";
import type {
  AudioSummaryContent,
  MindMapContent,
  StoryClipContent,
  StudyArtifact,
  StudyArtifactType,
  StudyPlan,
  SyllabusTopic,
} from "@/types/database";

type StudioTab = "MIND_MAP" | "STORY_CLIP" | "AUDIO_SUMMARY" | "ORAL";

interface OralEval {
  score_0_100: number;
  verdict: string;
  strengths: string[];
  missing_points: string[];
  ideal_answer_summary: string;
}

const BRANCH_COLORS: Record<
  MindMapContent["branches"][number]["color_tag"],
  { border: string; header: string; dot: string }
> = {
  emerald: {
    border: "border-emerald-200 bg-emerald-50/40",
    header: "text-emerald-900",
    dot: "bg-emerald-600",
  },
  indigo: {
    border: "border-indigo-200 bg-indigo-50/40",
    header: "text-indigo-900",
    dot: "bg-indigo-600",
  },
  amber: {
    border: "border-amber-200 bg-amber-50/40",
    header: "text-amber-900",
    dot: "bg-amber-600",
  },
  rose: {
    border: "border-rose-200 bg-rose-50/40",
    header: "text-rose-900",
    dot: "bg-rose-600",
  },
  sky: {
    border: "border-sky-200 bg-sky-50/40",
    header: "text-sky-900",
    dot: "bg-sky-600",
  },
};

function pickPtBrVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => /pt[-_]BR/i.test(v.lang) && /natural|google|microsoft/i.test(v.name)) ??
    voices.find((v) => /pt[-_]BR/i.test(v.lang)) ??
    voices.find((v) => /^pt/i.test(v.lang)) ??
    null
  );
}

export function EstudioClient({
  activePlan,
  topics,
  initialArtifacts,
}: {
  activePlan: StudyPlan | null;
  topics: SyllabusTopic[];
  initialArtifacts: StudyArtifact[];
}) {
  const [selectedTopicId, setSelectedTopicId] = useState(topics[0]?.id ?? "");
  const [activeTab, setActiveTab] = useState<StudioTab>("MIND_MAP");
  const [artifacts, setArtifacts] = useState<StudyArtifact[]>(initialArtifacts);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Player Stories (Aula Clipe)
  const [sceneIdx, setSceneIdx] = useState(0);
  const [clipPlaying, setClipPlaying] = useState(false);

  // Player Áudio-Resumo
  const [chapterIdx, setChapterIdx] = useState(0);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.15);

  // Treino Oral (Microfone pt-BR)
  const [oralQuestion, setOralQuestion] = useState("");
  const [transcript, setTranscript] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [evaluatingOral, setEvaluatingOral] = useState(false);
  const [oralEval, setOralEval] = useState<OralEval | null>(null);
  const [sendingGaps, setSendingGaps] = useState(false);
  const [gapsSentMsg, setGapsSentMsg] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId]
  );

  // Atualiza pergunta padrão de arguição oral quando muda o tópico
  useEffect(() => {
    if (!selectedTopic) return;
    setOralQuestion(
      `Explique em voz alta, como se estivesse respondendo à banca ${activePlan?.banca_name ?? ""}, os conceitos centrais, o procedimento técnico/legal e a principal pegadinha sobre: ${selectedTopic.discipline} — ${selectedTopic.topic}.`
    );
    setOralEval(null);
    setSceneIdx(0);
    setChapterIdx(0);
    stopSpeech();
  }, [selectedTopic, activePlan?.banca_name]);

  // Limpa áudio ao desmontar
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
  }, []);

  function stopSpeech() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setClipPlaying(false);
    setAudioPlaying(false);
  }

  function findArtifact(type: StudyArtifactType): StudyArtifact | null {
    return (
      artifacts.find(
        (a) => a.topic_id === selectedTopicId && a.artifact_type === type
      ) ?? null
    );
  }

  const mindMap = findArtifact("MIND_MAP")?.content as MindMapContent | undefined;
  const storyClip = findArtifact("STORY_CLIP")?.content as
    | StoryClipContent
    | undefined;
  const audioSummary = findArtifact("AUDIO_SUMMARY")?.content as
    | AudioSummaryContent
    | undefined;

  if (!activePlan) {
    return (
      <div className="rounded-2xl border border-[#E7E3DA] bg-white p-10 text-center">
        <Headphones className="mx-auto h-9 w-9 text-emerald-700" />
        <h1 className="mt-3 text-xl font-bold text-[#1F1D1A]">
          Nenhum plano ativo configurado
        </h1>
        <p className="mt-1 text-sm text-[#6B655C]">
          Configure seu concurso no Onboarding para gerar Mapas Mentais, Aulas
          Clipe, Áudio-Resumos e treinar oralmente.
        </p>
        <Link
          href="/onboarding"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white"
        >
          <Sparkles className="h-4 w-4" />
          <span>Ir para Onboarding</span>
        </Link>
      </div>
    );
  }

  async function handleGenerateArtifact(
    type: StudyArtifactType,
    forceRefresh: boolean
  ) {
    if (!activePlan || !selectedTopicId) return;
    stopSpeech();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/study-artifact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: activePlan.id,
          topicId: selectedTopicId,
          artifactType: type,
          forceRefresh,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao gerar material.");

      if (data.artifact) {
        const saved = data.artifact as StudyArtifact;
        setArtifacts((prev) => [
          saved,
          ...prev.filter(
            (a) =>
              !(
                a.topic_id === saved.topic_id &&
                a.artifact_type === saved.artifact_type
              )
          ),
        ]);
        setSceneIdx(0);
        setChapterIdx(0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na geração.");
    } finally {
      setLoading(false);
    }
  }

  // Narração da Aula Clipe (avança automaticamente de cena em cena)
  function speakClipScene(index: number) {
    if (!storyClip || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const scene = storyClip.scenes[index];
    if (!scene) {
      setClipPlaying(false);
      return;
    }

    setSceneIdx(index);
    setClipPlaying(true);

    const utter = new SpeechSynthesisUtterance(
      `${scene.headline}. ${scene.narration}`
    );
    utter.lang = "pt-BR";
    utter.rate = speechRate;
    const voice = pickPtBrVoice();
    if (voice) utter.voice = voice;

    utter.onend = () => {
      if (index + 1 < storyClip.scenes.length) {
        speakClipScene(index + 1);
      } else {
        setClipPlaying(false);
      }
    };
    utter.onerror = () => setClipPlaying(false);

    window.speechSynthesis.speak(utter);
  }

  // Narração do Áudio-Resumo (capítulo a capítulo)
  function speakAudioChapter(index: number) {
    if (!audioSummary || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const chap = audioSummary.chapters[index];
    if (!chap) {
      setAudioPlaying(false);
      return;
    }

    setChapterIdx(index);
    setAudioPlaying(true);

    const utter = new SpeechSynthesisUtterance(`${chap.title}. ${chap.script}`);
    utter.lang = "pt-BR";
    utter.rate = speechRate;
    const voice = pickPtBrVoice();
    if (voice) utter.voice = voice;

    utter.onend = () => {
      if (index + 1 < audioSummary.chapters.length) {
        speakAudioChapter(index + 1);
      } else {
        setAudioPlaying(false);
      }
    };
    utter.onerror = () => setAudioPlaying(false);

    window.speechSynthesis.speak(utter);
  }

  // Reconhecimento de Voz (Microfone pt-BR)
  function toggleMicrophone() {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        "Seu navegador não suporta captura de microfone (use Chrome/Edge) — você pode digitar sua resposta abaixo."
      );
      return;
    }

    setError(null);
    const rec = new SpeechRec();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;

    const baseText = transcript ? `${transcript} ` : "";
    rec.onresult = (event) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
      }
      setTranscript((baseText + combined).trim());
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);

    recognitionRef.current = rec;
    rec.start();
    setIsRecording(true);
  }

  async function handleEvaluateOral() {
    if (!activePlan || !selectedTopicId) return;
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }

    setEvaluatingOral(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/evaluate-oral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: activePlan.id,
          topicId: selectedTopicId,
          oralQuestion,
          spokenTranscript: transcript,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao avaliar resposta.");
      setOralEval(data.evaluation as OralEval);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na avaliação oral.");
    } finally {
      setEvaluatingOral(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7E3DA] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
            <Headphones className="h-3.5 w-3.5" />
            Estúdio Multimídia · Cache-First + Áudio pt-BR
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#1F1D1A] md:text-3xl">
            Estúdio de Revisão Ativa
          </h1>
          <p className="mt-1 text-sm text-[#6B655C]">
            Revise de olho com <strong>Mapa Mental</strong>, no ritmo dos
            stories com <strong>Aula Clipe</strong>, longe da tela com{" "}
            <strong>Áudio-Resumo</strong> ou falando no{" "}
            <strong>Treino Oral</strong>.
          </p>
        </div>

        <Link
          href={
            selectedTopicId
              ? `/discursiva?topicId=${selectedTopicId}`
              : "/discursiva"
          }
          className="inline-flex items-center gap-2 rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1D1A] hover:bg-[#F1EEE7]"
        >
          <PenTool className="h-3.5 w-3.5 text-amber-700" />
          <span>Ir para Treino Discursivo (30 linhas)</span>
        </Link>
      </div>

      {/* Seletor de Tópico + Velocidade do Áudio */}
      <div className="grid gap-3 rounded-2xl border border-[#E7E3DA] bg-white p-4 md:grid-cols-12">
        <div className="space-y-1 md:col-span-9">
          <label className="text-xs font-semibold text-[#57524A]">
            Tópico do Edital para Revisar
          </label>
          <select
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1F1D1A]"
          >
            {topics.length === 0 ? (
              <option value="">Cadastre tópicos no Onboarding primeiro</option>
            ) : (
              topics.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.discipline}] {t.topic}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1 md:col-span-3">
          <label className="text-xs font-semibold text-[#57524A]">
            Velocidade da Voz
          </label>
          <select
            value={speechRate}
            onChange={(e) => setSpeechRate(Number(e.target.value))}
            className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#1F1D1A]"
          >
            <option value={1}>1.0x (Normal)</option>
            <option value={1.15}>1.15x (Fluido)</option>
            <option value={1.3}>1.3x (Rápido)</option>
            <option value={1.5}>1.5x (Turbo)</option>
            <option value={1.75}>1.75x (Revisão)</option>
          </select>
        </div>
      </div>

      {/* Abas das 4 Modalidades */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {(
          [
            {
              id: "MIND_MAP" as const,
              label: "Mapa Mental",
              sub: "Revisar de olho",
              icon: GitFork,
            },
            {
              id: "STORY_CLIP" as const,
              label: "Aula Clipe",
              sub: "Cenas estilo Stories",
              icon: Film,
            },
            {
              id: "AUDIO_SUMMARY" as const,
              label: "Áudio-Resumo",
              sub: "Ouvir sem tela",
              icon: Volume2,
            },
            {
              id: "ORAL" as const,
              label: "Treino Oral",
              sub: "Arguição por voz",
              icon: Mic,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                stopSpeech();
                setActiveTab(tab.id);
                setError(null);
              }}
              className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left transition-all ${
                active
                  ? "border-emerald-300 bg-white text-emerald-900 shadow-xs ring-1 ring-emerald-200"
                  : "border-[#E7E3DA] bg-[#F1EEE7]/60 text-[#57524A] hover:bg-white"
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  active
                    ? "bg-emerald-800 text-white"
                    : "bg-white text-[#6B655C] ring-1 ring-[#E7E3DA]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">{tab.label}</p>
                <p className="truncate text-[10px] opacity-75">{tab.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
          {error}
        </div>
      )}

      {/* ABA 1: MAPA MENTAL */}
      {activeTab === "MIND_MAP" && (
        <div className="space-y-5">
          {!mindMap ? (
            <div className="rounded-2xl border border-[#E7E3DA] bg-white p-8 text-center">
              <GitFork className="mx-auto h-8 w-8 text-emerald-700" />
              <h2 className="mt-3 text-lg font-bold text-[#1F1D1A]">
                Gerar Mapa Mental Visual
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#6B655C]">
                Organiza o tópico em ramos limpos com nós curtos e alertas de
                pegadinha da banca — salvo em cache para revisão instantânea.
              </p>
              <button
                type="button"
                disabled={loading || !selectedTopicId}
                onClick={() => handleGenerateArtifact("MIND_MAP", false)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {loading ? "Gerando Mapa Mental..." : "Gerar Mapa Mental"}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Nó Central */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-300 bg-emerald-800 p-6 text-white shadow-sm">
                <div className="max-w-2xl">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-emerald-200">
                    Núcleo do Mapa Mental
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    {mindMap.root_title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-100">
                    {mindMap.central_insight}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleGenerateArtifact("MIND_MAP", true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  <span>Regenerar</span>
                </button>
              </div>

              {/* Ramos */}
              <div className="grid gap-4 md:grid-cols-2">
                {mindMap.branches.map((branch, idx) => {
                  const palette =
                    BRANCH_COLORS[branch.color_tag] ?? BRANCH_COLORS.emerald;
                  return (
                    <div
                      key={`${branch.title}-${idx}`}
                      className={`space-y-3 rounded-2xl border p-5 ${palette.border}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${palette.dot}`}
                        />
                        <h3 className={`text-sm font-bold ${palette.header}`}>
                          {branch.title}
                        </h3>
                      </div>

                      <ul className="space-y-2 pl-2 text-xs text-[#1F1D1A]">
                        {branch.nodes.map((node) => (
                          <li
                            key={node}
                            className="flex items-start gap-2 rounded-lg bg-white/85 px-3 py-2 ring-1 ring-black/5"
                          >
                            <span
                              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${palette.dot}`}
                            />
                            <span className="leading-relaxed">{node}</span>
                          </li>
                        ))}
                      </ul>

                      {branch.exam_trap && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
                          <span>
                            <strong>Pegadinha:</strong> {branch.exam_trap}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 2: AULA CLIPE (STORIES) */}
      {activeTab === "STORY_CLIP" && (
        <div className="space-y-5">
          {!storyClip ? (
            <div className="rounded-2xl border border-[#E7E3DA] bg-white p-8 text-center">
              <Film className="mx-auto h-8 w-8 text-indigo-700" />
              <h2 className="mt-3 text-lg font-bold text-[#1F1D1A]">
                Gerar Aula Clipe (Ritmo Stories)
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#6B655C]">
                Transforma o tópico em 5 a 6 cenas curtas e narradas em voz alta
                com avanço automático, ideal para revisão de 2 minutos.
              </p>
              <button
                type="button"
                disabled={loading || !selectedTopicId}
                onClick={() => handleGenerateArtifact("STORY_CLIP", false)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {loading ? "Produzindo Aula Clipe..." : "Gerar Aula Clipe"}
                </span>
              </button>
            </div>
          ) : (
            <div className="mx-auto max-w-2xl space-y-4 rounded-3xl border border-[#E7E3DA] bg-white p-6 shadow-sm">
              {/* Barras de progresso estilo Stories */}
              <div className="flex gap-1.5">
                {storyClip.scenes.map((sc, i) => (
                  <button
                    key={sc.scene_number}
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setSceneIdx(i);
                    }}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      i < sceneIdx
                        ? "bg-emerald-700"
                        : i === sceneIdx
                          ? "bg-emerald-500"
                          : "bg-[#E7E3DA]"
                    }`}
                  />
                ))}
              </div>

              {(() => {
                const current = storyClip.scenes[sceneIdx] ?? storyClip.scenes[0];
                return (
                  <div className="space-y-4 pt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="rounded-full bg-indigo-50 px-3 py-1 font-semibold text-indigo-800 ring-1 ring-indigo-200">
                        Cena {sceneIdx + 1}/{storyClip.scenes.length} ·{" "}
                        {current.tag}
                      </span>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleGenerateArtifact("STORY_CLIP", true)}
                        className="text-[11px] font-medium text-[#6B655C] hover:text-[#1F1D1A]"
                      >
                        Regenerar Clipe
                      </button>
                    </div>

                    <div className="space-y-4 rounded-2xl border border-[#E7E3DA] bg-[#FAF8F4] p-6">
                      <h2 className="text-xl font-bold text-[#1F1D1A]">
                        {current.headline}
                      </h2>

                      <ul className="space-y-2.5 text-sm text-[#1F1D1A]">
                        {current.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2.5">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="rounded-xl bg-white p-3.5 text-xs italic leading-relaxed text-[#57524A] ring-1 ring-[#E7E3DA]">
                        “{current.narration}”
                      </div>

                      {current.quick_check && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                          <strong>Check Relâmpago:</strong> {current.quick_check}
                        </div>
                      )}
                    </div>

                    {/* Controles do Player */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={sceneIdx === 0}
                        onClick={() => {
                          stopSpeech();
                          setSceneIdx((i) => Math.max(0, i - 1));
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1D1A] hover:bg-[#F1EEE7] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>Anterior</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          clipPlaying ? stopSpeech() : speakClipScene(sceneIdx)
                        }
                        className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-xs ${
                          clipPlaying
                            ? "bg-amber-600 hover:bg-amber-700"
                            : "bg-emerald-800 hover:bg-emerald-900"
                        }`}
                      >
                        {clipPlaying ? (
                          <>
                            <Pause className="h-4 w-4" />
                            <span>Pausar Narração</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" />
                            <span>Reproduzir Stories</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={sceneIdx >= storyClip.scenes.length - 1}
                        onClick={() => {
                          stopSpeech();
                          setSceneIdx((i) =>
                            Math.min(storyClip.scenes.length - 1, i + 1)
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F1D1A] hover:bg-[#F1EEE7] disabled:opacity-40"
                      >
                        <span>Próxima</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: ÁUDIO-RESUMO */}
      {activeTab === "AUDIO_SUMMARY" && (
        <div className="space-y-5">
          {!audioSummary ? (
            <div className="rounded-2xl border border-[#E7E3DA] bg-white p-8 text-center">
              <Volume2 className="mx-auto h-8 w-8 text-emerald-700" />
              <h2 className="mt-3 text-lg font-bold text-[#1F1D1A]">
                Gerar Áudio-Resumo (Podcast de Revisão)
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#6B655C]">
                Roteiro fluido em capítulos para ouvir descansando a vista ou em
                deslocamento, com voz `pt-BR` nativa e controle de velocidade.
              </p>
              <button
                type="button"
                disabled={loading || !selectedTopicId}
                onClick={() => handleGenerateArtifact("AUDIO_SUMMARY", false)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {loading
                    ? "Escrevendo Áudio-Resumo..."
                    : "Gerar Áudio-Resumo"}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-[#E7E3DA] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E3DA] pb-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                    Áudio-Resumo · ~{audioSummary.estimated_minutes} min
                  </span>
                  <h2 className="text-lg font-bold text-[#1F1D1A]">
                    {audioSummary.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      audioPlaying
                        ? stopSpeech()
                        : speakAudioChapter(chapterIdx)
                    }
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                      audioPlaying
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-emerald-800 hover:bg-emerald-900"
                    }`}
                  >
                    {audioPlaying ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        <span>Parar Áudio</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>Ouvir Agora</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleGenerateArtifact("AUDIO_SUMMARY", true)}
                    className="rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] p-2 text-[#57524A] hover:bg-[#F1EEE7]"
                    title="Regenerar roteiro"
                  >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {audioSummary.chapters.map((chap, idx) => {
                  const isCurrent = audioPlaying && chapterIdx === idx;
                  return (
                    <div
                      key={chap.title}
                      onClick={() => speakAudioChapter(idx)}
                      className={`cursor-pointer space-y-1.5 rounded-xl border p-4 transition-all ${
                        isCurrent
                          ? "border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-200"
                          : "border-[#E7E3DA] bg-[#FAF9F6] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#1F1D1A]">
                          {chap.title}
                        </p>
                        <span className="text-[11px] font-semibold text-emerald-800">
                          {isCurrent ? "🔊 Reproduzindo..." : "▶ Ouvir capítulo"}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#57524A]">
                        {chap.script}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 4: TREINO ORAL (ARGUIÇÃO POR VOZ) */}
      {activeTab === "ORAL" && (
        <div className="space-y-5 rounded-2xl border border-[#E7E3DA] bg-white p-6">
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-800">
              Arguição Oral (Feynman + Banca)
            </span>
            <h2 className="text-lg font-bold text-[#1F1D1A]">
              Responda falando em voz alta
            </h2>
            <p className="rounded-xl border border-[#E7E3DA] bg-[#FAF8F4] p-4 text-sm leading-relaxed text-[#1F1D1A]">
              {oralQuestion}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleMicrophone}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold text-white shadow-xs transition-all ${
                isRecording
                  ? "animate-pulse bg-rose-700 hover:bg-rose-800"
                  : "bg-indigo-700 hover:bg-indigo-800"
              }`}
            >
              {isRecording ? (
                <>
                  <MicOff className="h-4 w-4" />
                  <span>Parar Gravação (Ouvindo pt-BR...)</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Falar Resposta no Microfone</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setTranscript("");
                setOralEval(null);
              }}
              className="rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-[#57524A] hover:bg-[#F1EEE7]"
            >
              Limpar Transcrição
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#57524A]">
              Transcrição ao vivo (você pode ajustar ou digitar se estiver sem
              microfone):
            </label>
            <textarea
              rows={5}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Clique em 'Falar Resposta no Microfone' e explique o tema com suas palavras..."
              className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] p-3.5 text-sm leading-relaxed text-[#1F1D1A]"
            />
          </div>

          <button
            type="button"
            disabled={evaluatingOral || transcript.trim().length < 15}
            onClick={handleEvaluateOral}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            <Award className="h-4 w-4" />
            <span>
              {evaluatingOral
                ? "Avaliando Precisão Técnica..."
                : "Avaliar Minha Resposta Oral"}
            </span>
          </button>

          {oralEval && (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Diagnóstico da Arguição Oral
                  </p>
                  <p className="text-sm font-semibold text-[#1F1D1A]">
                    {oralEval.verdict}
                  </p>
                </div>
                <span className="rounded-xl bg-white px-3.5 py-1.5 font-mono text-lg font-bold text-emerald-800 ring-1 ring-emerald-200">
                  {oralEval.score_0_100}/100
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl bg-white p-3.5 text-xs ring-1 ring-emerald-200">
                  <p className="font-bold text-emerald-800">Pontos Fortes</p>
                  <ul className="mt-1.5 space-y-1 text-[#44403C]">
                    {oralEval.strengths.map((s) => (
                      <li key={s}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-white p-3.5 text-xs ring-1 ring-rose-200">
                  <p className="font-bold text-rose-800">
                    Lacunas / O que faltou citar
                  </p>
                  <ul className="mt-1.5 space-y-1 text-[#44403C]">
                    {oralEval.missing_points.map((m) => (
                      <li key={m}>• {m}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl bg-white p-3.5 text-xs leading-relaxed text-[#1F1D1A] ring-1 ring-[#E7E3DA]">
                <strong className="text-emerald-800">
                  Resposta-Modelo para Repetir em Voz Alta:
                </strong>{" "}
                {oralEval.ideal_answer_summary}
              </div>

              {oralEval.missing_points.length > 0 && selectedTopic && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={sendingGaps}
                    onClick={async () => {
                      if (!activePlan || !selectedTopic || !oralEval) return;
                      setSendingGaps(true);
                      setGapsSentMsg(null);
                      try {
                        for (const gap of oralEval.missing_points.slice(0, 3)) {
                          await createErrorEntryAction({
                            planId: activePlan.id,
                            topicId: selectedTopic.id,
                            discipline: selectedTopic.discipline,
                            outcomeType: "BRANCO_OU_DUVIDA",
                            rootCause: "BASE",
                            poisonAssertion: `[Arguição Oral] Lacuna: ${gap}`,
                            goldenRule: oralEval.ideal_answer_summary.slice(0, 380),
                          });
                        }
                        setGapsSentMsg(
                          "Lacunas enviadas para o Caderno de Erros (revisão em 24h)!"
                        );
                      } finally {
                        setSendingGaps(false);
                      }
                    }}
                    className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    {sendingGaps
                      ? "Enviando..."
                      : "Enviar lacunas para o Caderno de Erros (24h)"}
                  </button>
                  {gapsSentMsg && (
                    <span className="text-xs font-semibold text-emerald-800">
                      {gapsSentMsg}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
