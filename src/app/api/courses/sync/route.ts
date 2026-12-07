import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const SyncLessonSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  disciplineName: z.string().optional(),
  moduleTitle: z.string().optional(),
  materialType: z.enum(["PDF", "VIDEO", "PDF_E_VIDEO", "QUESTOES"]).default("VIDEO"),
  durationSeconds: z.coerce.number().int().min(0).default(0),
  sortOrder: z.coerce.number().int().min(0).default(0),
  completed: z.boolean().default(false),
});

const RequestSchema = z.object({
  planId: z.string().uuid(),
  providerName: z.string().min(1).default("Gran Cursos"),
  courseTitle: z.string().min(1).default("Curso Completo"),
  replaceExisting: z.boolean().default(true),
  lessons: z.array(SyncLessonSchema).min(1).max(2500),
});

function normalizeTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function findBestTopicId(
  lesson: z.infer<typeof SyncLessonSchema>,
  topics: { id: string; discipline: string; topic: string; tokens: Set<string>; discTokens: Set<string> }[]
): string | null {
  if (topics.length === 0) return null;

  const lessonText = `${lesson.disciplineName ?? ""} ${lesson.moduleTitle ?? ""} ${lesson.title}`;
  const lessonTokens = normalizeTokens(lessonText);
  const lessonDiscTokens = normalizeTokens(lesson.disciplineName ?? "");

  let bestId: string | null = null;
  let bestScore = 0;

  for (const t of topics) {
    let score = 0;
    for (const w of t.tokens) {
      if (lessonTokens.has(w)) score += 2;
    }
    for (const w of t.discTokens) {
      if (lessonDiscTokens.has(w)) score += 3;
      else if (lessonTokens.has(w)) score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = t.id;
    }
  }

  return bestScore >= 2 ? bestId : null;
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

    // Busca tópicos do edital ativo para matching determinístico (0 tokens de IA)
    const { data: topicsData } = await supabase
      .from("syllabus_topics")
      .select("id, discipline, topic, subtopic")
      .eq("plan_id", body.planId)
      .eq("user_id", user.id);

    const indexedTopics = ((topicsData ?? []) as {
      id: string;
      discipline: string;
      topic: string;
      subtopic: string | null;
    }[]).map((t) => ({
      id: t.id,
      discipline: t.discipline,
      topic: t.topic,
      tokens: normalizeTokens(`${t.topic} ${t.subtopic ?? ""}`),
      discTokens: normalizeTokens(t.discipline),
    }));

    // Preserva concluídas anteriormente marcadas pelo usuário no AprovaIA
    const { data: prevCompleted } = await supabase
      .from("course_mappings")
      .select("course_url")
      .eq("plan_id", body.planId)
      .eq("user_id", user.id)
      .eq("completed", true);

    const completedUrls = new Set(
      ((prevCompleted ?? []) as { course_url: string | null }[])
        .map((r) => r.course_url)
        .filter((u): u is string => Boolean(u))
    );

    if (body.replaceExisting) {
      await supabase
        .from("course_mappings")
        .delete()
        .eq("plan_id", body.planId)
        .eq("user_id", user.id)
        .eq("provider_name", body.providerName.trim());
    }

    const rows = body.lessons.map((l, idx) => {
      // Para PDFs sem duração explícita, usa estimativa conservadora de 30 min (1800s) se vier 0
      const durationSec =
        l.durationSeconds > 0
          ? l.durationSeconds
          : l.materialType === "PDF"
            ? 1800
            : 1200;

      return {
        user_id: user.id,
        plan_id: body.planId,
        topic_id: findBestTopicId(l, indexedTopics),
        provider_name: body.providerName.trim(),
        course_title: body.courseTitle.trim(),
        discipline_name: l.disciplineName?.trim() || "Geral",
        module_title: l.moduleTitle?.trim() || null,
        lesson_title: l.title.trim(),
        material_type: l.materialType,
        duration_seconds: durationSec,
        sort_order: l.sortOrder || idx + 1,
        course_url: l.url.trim(),
        completed: l.completed || completedUrls.has(l.url.trim()),
      };
    });

    // Insere em lotes de 150 linhas
    let insertedTotal = 0;
    const chunkSize = 150;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const { error } = await supabase.from("course_mappings").insert(chunk);
      if (error) {
        return NextResponse.json(
          {
            error: error.message.includes("duration_seconds")
              ? "Execute primeiro a migração SQL 002_course_playlist_fields.sql no Supabase SQL Editor."
              : error.message,
          },
          { status: 500 }
        );
      }
      insertedTotal += chunk.length;
    }

    const videosCount = rows.filter((r) => r.material_type === "VIDEO").length;
    const pdfsCount = rows.filter((r) => r.material_type === "PDF").length;
    const totalHours = Number(
      (
        rows.reduce((acc, r) => acc + r.duration_seconds, 0) / 3600
      ).toFixed(1)
    );

    return NextResponse.json({
      status: "OK",
      insertedTotal,
      videosCount,
      pdfsCount,
      totalHours,
      linkedTopicsCount: rows.filter((r) => r.topic_id !== null).length,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `Dados inválidos: ${err.issues[0]?.message ?? "verifique o JSON"}`
        : err instanceof Error
          ? err.message
          : "Erro interno ao sincronizar aulas.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
