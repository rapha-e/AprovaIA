import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
} from "@/lib/ai-router";
import type { MapCourseOutputSchema } from "@/lib/ai-schemas";

type MapCourseOutput = z.infer<typeof MapCourseOutputSchema>;

export const maxDuration = 60;

const CapturedLessonSchema = z.object({
  title: z.string().min(2),
  url: z.string().url(),
  disciplineHint: z.string().optional(),
  materialType: z
    .enum(["PDF", "VIDEO", "PDF_E_VIDEO", "QUESTOES"])
    .optional(),
});

const RequestSchema = z.object({
  planId: z.string().uuid(),
  providerName: z.string().min(1).default("Gran Cursos"),
  courseTitle: z.string().min(1),
  baseCourseUrl: z.string().optional(),
  rawLessonsText: z.string().optional(),
  capturedLessons: z.array(CapturedLessonSchema).optional(),
  manualJsonInput: z.string().optional(),
});

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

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

    const { data: existingTopics } = await supabase
      .from("syllabus_topics")
      .select("id, discipline, topic")
      .eq("plan_id", body.planId)
      .eq("user_id", user.id);

    const topicsList = (existingTopics ?? []) as {
      id: string;
      discipline: string;
      topic: string;
    }[];

    const topicsSummary = topicsList
      .slice(0, 100)
      .map((t) => `- [${t.discipline}] ${t.topic}`)
      .join("\n");

    const capturedList = body.capturedLessons ?? [];
    const capturedBlock =
      capturedList.length > 0
        ? capturedList
            .slice(0, 220)
            .map(
              (l, idx) =>
                `[${idx + 1}] ${l.disciplineHint ? `[${l.disciplineHint}] ` : ""}${l.materialType ? `(${l.materialType}) ` : ""}${l.title}`
            )
            .join("\n")
        : null;

    const prompt = buildManualGoogleAiProPrompt(
      "MAP_COURSE",
      [
        `Plataforma do cursinho: ${body.providerName}`,
        `Nome do curso: ${body.courseTitle}`,
        "Faça o De-Para cirúrgico entre as aulas/PDFs capturados abaixo e os tópicos do edital/grade ativa.",
        "REGRAS OBRIGATÓRIAS:",
        "- Use exatamente os nomes de `discipline` e `topic_hint` da lista de TÓPICOS DO EDITAL ATIVO.",
        capturedBlock
          ? "- Para cada correspondência, informe obrigatoriamente `lesson_index` com o número exato `[N]` da aula na lista AULAS CAPTURADAS (não invente URLs)."
          : "- Informe `course_url` apenas se houver link explícito.",
        "- Tente mapear TODOS os tópicos do edital que possuam aula correspondente na lista capturada (dê preferência a PDF ou vídeo mais aderente).",
        "",
        "TÓPICOS DO EDITAL ATIVO:",
        topicsSummary ||
          "(Nenhum tópico cadastrado ainda — use os nomes das disciplinas do curso)",
        "",
        capturedBlock
          ? `AULAS CAPTURADAS (USE O NÚMERO [N] EM lesson_index):\n${capturedBlock}`
          : `GRADE DE AULAS / PDFs COLADA PELO ALUNO:\n${(body.rawLessonsText ?? "").slice(0, 15000)}`,
      ]
        .filter(Boolean)
        .join("\n"),
      {
        mappings: [
          {
            discipline: "Computação Forense",
            topic_hint: "Cadeia de custódia digital",
            lesson_index: 1,
            lesson_title: "Aula 01 - Fundamentos e Cadeia de Custódia",
            material_type: "PDF",
          },
        ],
      }
    );

    const result = await executeAiTask<MapCourseOutput>({
      taskType: "MAP_COURSE",
      userId: user.id,
      planId: body.planId,
      prompt,
      manualJsonInput: body.manualJsonInput,
    });

    if (result.status === "AWAITING_MANUAL_JSON") {
      return NextResponse.json({
        status: "AWAITING_MANUAL_JSON",
        manualPrompt: result.manualPrompt,
        modelTier: result.modelTier,
      });
    }

    const mappings = result.data?.mappings ?? [];
    if (mappings.length === 0) {
      return NextResponse.json(
        { error: "Nenhum vínculo de aula encontrado na resposta." },
        { status: 400 }
      );
    }

    // Matching entre discipline + topic_hint e syllabus_topics do plano
    const rows = mappings.map((m) => {
      const targetDisc = normalizeText(m.discipline);
      const targetHint = normalizeText(m.topic_hint);

      const matchedTopic =
        topicsList.find((t) => {
          const d = normalizeText(t.discipline);
          const tp = normalizeText(t.topic);
          return (
            (d.includes(targetDisc) || targetDisc.includes(d)) &&
            (tp.includes(targetHint) || targetHint.includes(tp))
          );
        }) ??
        topicsList.find((t) => {
          const d = normalizeText(t.discipline);
          return d.includes(targetDisc) || targetDisc.includes(d);
        }) ??
        null;

      const capturedMatch =
        typeof m.lesson_index === "number" &&
        m.lesson_index >= 1 &&
        m.lesson_index <= capturedList.length
          ? capturedList[m.lesson_index - 1]
          : null;

      return {
        user_id: user.id,
        plan_id: body.planId,
        topic_id: matchedTopic?.id ?? null,
        provider_name: body.providerName.trim(),
        course_title: body.courseTitle.trim(),
        lesson_title: (capturedMatch?.title || m.lesson_title).trim(),
        material_type: capturedMatch?.materialType || m.material_type,
        course_url:
          capturedMatch?.url ??
          m.course_url ??
          (body.baseCourseUrl?.trim() || null),
        completed: false,
      };
    });

    // Se vieram links específicos capturados, substitui vínculos genéricos antigos dos tópicos atingidos
    const linkedTopicIds = Array.from(
      new Set(
        rows
          .map((r) => r.topic_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (capturedBlock && linkedTopicIds.length > 0) {
      await supabase
        .from("course_mappings")
        .delete()
        .eq("plan_id", body.planId)
        .eq("user_id", user.id)
        .in("topic_id", linkedTopicIds)
        .ilike("lesson_title", "%Abrir sala de aula%");
    }

    const { data: inserted, error } = await supabase
      .from("course_mappings")
      .insert(rows)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      status: "OK",
      insertedCount: inserted?.length ?? rows.length,
      linkedTopicsCount: rows.filter((r) => r.topic_id !== null).length,
      modelTier: result.modelTier,
      modelName: result.modelName,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `JSON inválido para o contrato MAP_COURSE: ${err.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        : err instanceof Error
          ? err.message
          : "Erro interno ao vincular aulas.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
