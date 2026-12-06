import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
} from "@/lib/ai-router";
import type { MapCourseOutputSchema } from "@/lib/ai-schemas";

type MapCourseOutput = z.infer<typeof MapCourseOutputSchema>;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  providerName: z.string().min(1).default("Gran Cursos"),
  courseTitle: z.string().min(1),
  baseCourseUrl: z.string().optional(),
  rawLessonsText: z.string().optional(),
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
      .slice(0, 80)
      .map((t) => `- [${t.discipline}] ${t.topic}`)
      .join("\n");

    const prompt = buildManualGoogleAiProPrompt(
      "MAP_COURSE",
      [
        `Plataforma do cursinho: ${body.providerName}`,
        `Nome do curso: ${body.courseTitle}`,
        body.baseCourseUrl ? `URL base da sala de aula: ${body.baseCourseUrl}` : "",
        "Faça o De-Para entre as aulas/PDFs colados abaixo e os tópicos do edital verticalizado.",
        "Use exatamente os nomes de disciplina e topic_hint mais próximos da lista de tópicos do edital.",
        "",
        "TÓPICOS DO EDITAL ATIVO:",
        topicsSummary || "(Nenhum tópico cadastrado ainda — use os nomes das disciplinas do curso)",
        "",
        "GRADE DE AULAS / PDFs COLADA PELO ALUNO:",
        (body.rawLessonsText ?? "").slice(0, 15000),
      ]
        .filter(Boolean)
        .join("\n"),
      {
        mappings: [
          {
            discipline: "Computação Forense",
            topic_hint: "Cadeia de custódia digital",
            lesson_title: "Aula 04 - Cadeia de Custódia e Coleta de Voláteis (PDF)",
            material_type: "PDF_E_VIDEO",
            course_url: body.baseCourseUrl || "https://app.grancursosonline.com.br/",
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
        { error: "Nenhum vínculo de aula encontrado no JSON." },
        { status: 400 }
      );
    }

    // Matching leve entre discipline + topic_hint e syllabus_topics do plano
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

      return {
        user_id: user.id,
        plan_id: body.planId,
        topic_id: matchedTopic?.id ?? null,
        provider_name: body.providerName.trim(),
        course_title: body.courseTitle.trim(),
        lesson_title: m.lesson_title.trim(),
        material_type: m.material_type,
        course_url: m.course_url ?? (body.baseCourseUrl?.trim() || null),
        completed: false,
      };
    });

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
