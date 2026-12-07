"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const SingleQuestionSchema = z.object({
  planId: z.string().uuid(),
  banca: z.string().min(2),
  examTitle: z.string().min(2),
  examYear: z.coerce.number().int().min(1990).max(2035).nullable().optional(),
  questionNumber: z.string().optional(),
  discipline: z.string().min(2),
  topicId: z.string().uuid().nullable().optional(),
  statement: z.string().min(15, "Enunciado muito curto (mín. 15 caracteres)."),
  officialAnswer: z.string().min(1),
});

export async function addPastQuestionAction(
  input: z.infer<typeof SingleQuestionSchema>
): Promise<{ error?: string }> {
  const parsed = SingleQuestionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const d = parsed.data;
  const { error } = await supabase.from("past_exam_questions").insert({
    user_id: user.id,
    plan_id: d.planId,
    topic_id: d.topicId || null,
    banca: d.banca.trim(),
    exam_title: d.examTitle.trim(),
    exam_year: d.examYear ?? null,
    question_number: d.questionNumber?.trim() || null,
    discipline: d.discipline.trim(),
    statement: d.statement.trim(),
    official_answer: d.officialAnswer.trim().toUpperCase(),
  });

  if (error) return { error: error.message };

  await recalculateIncidenceAction(d.planId);
  revalidatePath("/corpus");
  revalidatePath("/edital");
  return {};
}

export async function importBatchQuestionsAction(input: {
  planId: string;
  banca: string;
  examTitle: string;
  examYear?: number | null;
  discipline: string;
  topicId?: string | null;
  rawText: string;
}): Promise<{ insertedCount?: number; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const lines = input.rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 15);

  if (lines.length === 0) {
    return {
      error:
        "Cole pelo menos uma questão (uma por linha, terminando com [C], [E] ou [A..E]).",
    };
  }

  const rows = lines.map((line, index) => {
    // Suporta formatos como: "01. Enunciado... [C]" ou "Enunciado... (E)" ou "Enunciado... | C"
    const answerMatch = line.match(/(?:\[|\(|\|\s*)([A-Ea-eCcEe])(?:\]|\))?\s*$/);
    const officialAnswer = answerMatch ? answerMatch[1].toUpperCase() : "C";
    const cleanedStatement = answerMatch
      ? line.slice(0, answerMatch.index).trim()
      : line;

    const numMatch = cleanedStatement.match(/^(\d{1,3})[.)\-\s]+([\s\S]+)$/);
    const questionNumber = numMatch ? numMatch[1] : String(index + 1);
    const statement = numMatch ? numMatch[2].trim() : cleanedStatement;

    return {
      user_id: user.id,
      plan_id: input.planId,
      topic_id: input.topicId || null,
      banca: input.banca.trim(),
      exam_title: input.examTitle.trim(),
      exam_year: input.examYear ?? null,
      question_number: questionNumber,
      discipline: input.discipline.trim(),
      statement,
      official_answer: officialAnswer,
    };
  });

  const { data, error } = await supabase
    .from("past_exam_questions")
    .insert(rows)
    .select("id");

  if (error) return { error: error.message };

  await recalculateIncidenceAction(input.planId);
  revalidatePath("/corpus");
  revalidatePath("/edital");

  return { insertedCount: data?.length ?? rows.length };
}

export async function recalculateIncidenceAction(
  planId: string
): Promise<{ updatedTopics?: number; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const [{ data: questions }, { data: topics }] = await Promise.all([
    supabase
      .from("past_exam_questions")
      .select("topic_id, discipline")
      .eq("plan_id", planId)
      .eq("user_id", user.id),
    supabase
      .from("syllabus_topics")
      .select("id, discipline")
      .eq("plan_id", planId)
      .eq("user_id", user.id),
  ]);

  const qList = (questions ?? []) as {
    topic_id: string | null;
    discipline: string;
  }[];
  const tList = (topics ?? []) as { id: string; discipline: string }[];

  if (tList.length === 0) return { updatedTopics: 0 };

  const countByTopic = new Map<string, number>();
  const countByDiscipline = new Map<string, number>();

  for (const q of qList) {
    if (q.topic_id) {
      countByTopic.set(q.topic_id, (countByTopic.get(q.topic_id) ?? 0) + 1);
    }
    const dKey = q.discipline.trim().toLowerCase();
    countByDiscipline.set(dKey, (countByDiscipline.get(dKey) ?? 0) + 1);
  }

  // Atualiza incidence_score em paralelo (em lotes de 20) evitando N+1 sequencial
  const updates = tList.map((t) => {
    const direct = countByTopic.get(t.id) ?? 0;
    const score =
      direct > 0
        ? direct
        : countByDiscipline.get(t.discipline.trim().toLowerCase()) ?? 0;
    return { id: t.id, score };
  });

  const batchSize = 20;
  for (let i = 0; i < updates.length; i += batchSize) {
    const chunk = updates.slice(i, i + batchSize);
    await Promise.all(
      chunk.map((u) =>
        supabase
          .from("syllabus_topics")
          .update({ incidence_score: u.score })
          .eq("id", u.id)
          .eq("user_id", user.id)
      )
    );
  }

  revalidatePath("/edital");
  revalidatePath("/corpus");
  return { updatedTopics: updates.length };
}

export async function linkQuestionTopicAction(
  questionId: string,
  topicId: string | null,
  planId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("past_exam_questions")
    .update({ topic_id: topicId })
    .eq("id", questionId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  await recalculateIncidenceAction(planId);
  revalidatePath("/corpus");
  return {};
}

export async function deletePastQuestionAction(
  questionId: string,
  planId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("past_exam_questions")
    .delete()
    .eq("id", questionId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  await recalculateIncidenceAction(planId);
  revalidatePath("/corpus");
  return {};
}

export async function deleteDnaProfileAction(
  profileId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("banca_dna_profiles")
    .delete()
    .eq("id", profileId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/corpus");
  return {};
}
