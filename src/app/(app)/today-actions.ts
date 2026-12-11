"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getBrazilDateString } from "@/lib/mentor-engine";
import { createClient } from "@/lib/supabase/server";
import { sanitizeHttpUrl } from "@/lib/url-utils";
import type { BlockCode } from "@/types/database";

const SessionSchema = z.object({
  planId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  blockCode: z.enum([
    "A_ESPECIFICO",
    "B_BASICO_JURIDICO",
    "C_REVISAO_ERROS",
    "RESGATE",
  ]),
  plannedMinutes: z.coerce.number().int().min(1).max(600),
  actualMinutes: z.coerce.number().int().min(1).max(600),
  notes: z.string().max(500).optional(),
});

export async function logStudySessionAction(input: {
  planId: string;
  topicId?: string | null;
  blockCode: BlockCode;
  plannedMinutes: number;
  actualMinutes: number;
  notes?: string;
}): Promise<{ error?: string }> {
  const parsed = SessionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Dados de sessão inválidos (mínimo 1 minuto)." };
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const d = parsed.data;
  const todayStr = getBrazilDateString();

  const { error } = await supabase.from("study_sessions").insert({
    user_id: user.id,
    plan_id: d.planId,
    topic_id: d.topicId || null,
    study_date: todayStr,
    block_code: d.blockCode,
    planned_minutes: d.plannedMinutes,
    actual_minutes: d.actualMinutes,
    notes: d.notes?.trim() || null,
  });

  if (error) return { error: error.message };

  // Se o tópico ainda estava NAO_INICIADO, move para EM_ANDAMENTO
  if (d.topicId) {
    await supabase
      .from("syllabus_topics")
      .update({ status: "EM_ANDAMENTO" })
      .eq("id", d.topicId)
      .eq("user_id", user.id)
      .eq("status", "NAO_INICIADO");
  }

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/edital");
  revalidatePath("/desempenho");
  return {};
}

export async function quickAdvanceReviewAction(
  errorId: string,
  wasCorrect: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase.rpc("advance_error_review", {
    p_error_id: errorId,
    p_was_correct: wasCorrect,
  });

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/erros");
  return {};
}

export async function updateCourseMappingLinkAction(input: {
  mappingId: string;
  lessonTitle: string;
  courseUrl: string;
}): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { url: safeUrl, error: urlError } = sanitizeHttpUrl(input.courseUrl);
  if (urlError) return { error: urlError };

  const { error } = await supabase
    .from("course_mappings")
    .update({
      lesson_title: input.lessonTitle.trim() || "Aula vinculada",
      course_url: safeUrl,
    })
    .eq("id", input.mappingId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/edital");
  return {};
}

export async function toggleLessonCompletedAction(
  mappingId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("course_mappings")
    .update({ completed })
    .eq("id", mappingId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/edital");
  return {};
}
