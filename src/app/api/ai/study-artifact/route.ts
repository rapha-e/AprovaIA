import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildManualGoogleAiProPrompt, executeAiTask } from "@/lib/ai-router";
import type {
  AITaskType,
  AudioSummaryContent,
  MindMapContent,
  StoryClipContent,
  StudyArtifact,
  StudyArtifactType,
} from "@/types/database";

export const maxDuration = 60;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  topicId: z.string().uuid(),
  artifactType: z.enum(["MIND_MAP", "STORY_CLIP", "AUDIO_SUMMARY"]),
  forceRefresh: z.boolean().default(false),
});

const TASK_BY_TYPE: Record<StudyArtifactType, AITaskType> = {
  MIND_MAP: "GENERATE_MIND_MAP",
  STORY_CLIP: "GENERATE_STORY_CLIP",
  AUDIO_SUMMARY: "GENERATE_AUDIO_SUMMARY",
};

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase não configurado." },
        { status: 503 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = RequestSchema.parse(await request.json());

    const [{ data: plan }, { data: topic }] = await Promise.all([
      supabase
        .from("study_plans")
        .select("id, title, banca_name")
        .eq("id", body.planId)
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("syllabus_topics")
        .select("id, discipline, topic, subtopic, is_cross_domain_bridge")
        .eq("id", body.topicId)
        .eq("user_id", user.id)
        .single(),
    ]);

    if (!plan || !topic) {
      return NextResponse.json(
        { error: "Plano ou tópico não encontrado." },
        { status: 404 }
      );
    }

    const taskType = TASK_BY_TYPE[body.artifactType];
    const topicFull = `${topic.discipline} — ${topic.topic}${topic.subtopic ? ` (${topic.subtopic})` : ""}`;

    let prompt = "";
    if (body.artifactType === "MIND_MAP") {
      prompt = buildManualGoogleAiProPrompt(
        "GENERATE_MIND_MAP",
        [
          `Concurso: ${plan.title} | Banca: ${plan.banca_name}`,
          `Tópico: ${topicFull}`,
          "Crie um Mapa Mental cirúrgico organizado em 4 a 6 ramos principais para revisão visual rápida ('revisar de olho').",
          "Cada ramo deve ter título curto, 3 a 5 nós objetivos (máx. 12 palavras por nó) e opcionalmente 1 pegadinha clássica da banca em exam_trap.",
          "Alterne color_tag entre 'emerald', 'indigo', 'amber', 'rose' e 'sky'.",
        ].join("\n"),
        {
          root_title: topic.topic,
          central_insight:
            "Síntese de 1 frase com a ideia central cobrada em prova.",
          branches: [
            {
              title: "Conceito e Base Legal",
              color_tag: "emerald",
              nodes: ["Definição objetiva", "Artigo / norma central"],
              exam_trap: "Banca troca 'deverá' por 'poderá'.",
            },
          ],
        }
      );
    } else if (body.artifactType === "STORY_CLIP") {
      prompt = buildManualGoogleAiProPrompt(
        "GENERATE_STORY_CLIP",
        [
          `Concurso: ${plan.title} | Banca: ${plan.banca_name}`,
          `Tópico: ${topicFull}`,
          "Crie uma 'Aula Clipe' no ritmo dinâmico de Stories: 5 a 6 cenas curtas e memoráveis para revisão rápida.",
          "Cada cena deve ter: tag curta (ex.: 'Conceito', 'Fluxo', 'Pegadinha', 'Lei Seca', 'Resumo'), headline impactante, 2 a 3 bullets curtíssimos para leitura visual e narration (texto natural em português falado, 2 a 3 frases, pronto para narração em voz alta).",
          "Na última cena, inclua um quick_check (pergunta relâmpago com resposta curta).",
        ].join("\n"),
        {
          clip_title: `Clipe Rápido: ${topic.topic}`,
          total_estimated_seconds: 120,
          scenes: [
            {
              scene_number: 1,
              tag: "Essência",
              headline: "O que você não pode errar",
              bullets: ["Ponto 1 direto", "Ponto 2 direto"],
              narration:
                "Vamos revisar em dois minutos o que mais cai sobre este tema na prova...",
              quick_check: null,
            },
          ],
        }
      );
    } else {
      prompt = buildManualGoogleAiProPrompt(
        "GENERATE_AUDIO_SUMMARY",
        [
          `Concurso: ${plan.title} | Banca: ${plan.banca_name}`,
          `Tópico: ${topicFull}`,
          "Crie um roteiro de Áudio-Resumo (podcast de revisão de 3 a 4 minutos) para o aluno ouvir descansando os olhos ou no trânsito.",
          "Divida em 3 a 5 capítulos curtos e fluidos (Introdução e Conceito, Regras e Fluxo Técnico/Jurídico, Pegadinhas da Banca, Revisão Relâmpago Final).",
          "Escreva em linguagem falada natural em português do Brasil (sem markdown, sem asteriscos, sem tabelas), com frases claras que soem muito bem em voz sintetizada.",
        ].join("\n"),
        {
          title: `Áudio-Resumo: ${topic.topic}`,
          estimated_minutes: 3,
          chapters: [
            {
              title: "1. Essência do Tema",
              script:
                "Neste resumo em áudio, vamos consolidar os pontos decisivos...",
            },
          ],
        }
      );
    }

    const result = await executeAiTask<
      | MindMapContent
      | StoryClipContent
      | AudioSummaryContent
      | { cachedArtifact: StudyArtifact }
    >({
      taskType,
      userId: user.id,
      planId: plan.id,
      prompt,
      cacheLookup: body.forceRefresh
        ? undefined
        : async () => {
            const { data: existing } = await supabase
              .from("study_artifacts")
              .select("*")
              .eq("user_id", user.id)
              .eq("topic_id", topic.id)
              .eq("artifact_type", body.artifactType)
              .maybeSingle();

            if (existing) {
              return { cachedArtifact: existing as StudyArtifact };
            }
            return null;
          },
    });

    if (result.status === "AWAITING_MANUAL_JSON") {
      return NextResponse.json({
        status: "AWAITING_MANUAL_JSON",
        manualPrompt: result.manualPrompt,
      });
    }

    if (result.cacheHit && result.data && "cachedArtifact" in result.data) {
      return NextResponse.json({
        status: "OK",
        artifact: result.data.cachedArtifact,
        cacheHit: true,
      });
    }

    const { data: saved, error } = await supabase
      .from("study_artifacts")
      .upsert(
        {
          user_id: user.id,
          plan_id: plan.id,
          topic_id: topic.id,
          artifact_type: body.artifactType,
          content: result.data,
        },
        { onConflict: "topic_id,artifact_type" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        {
          error: error.message.includes("study_artifacts")
            ? "Execute primeiro a migração SQL 004_study_artifacts.sql no Supabase SQL Editor."
            : error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "OK",
      artifact: saved as StudyArtifact,
      cacheHit: false,
      modelName: result.modelName,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro interno ao gerar material de revisão.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
