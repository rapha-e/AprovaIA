"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { StudyPlan, WeeklyCycleConfig } from "@/types/database";

const PlanInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    title: z.string().min(3, "Informe o cargo/concurso (mín. 3 caracteres)."),
    banca_name: z.string().min(2, "Informe a banca organizadora."),
    penalty_factor: z.coerce.number().min(0).max(2),
    daily_target_minutes: z.coerce.number().int().min(30).max(720),
    ratio_specific: z.coerce.number().int().min(10).max(80),
    ratio_basic: z.coerce.number().int().min(10).max(80),
    ratio_review: z.coerce.number().int().min(10).max(60),
    rescue_mode_minutes: z.coerce.number().int().min(20).max(180),
    lock_schedule_until_sunday: z.boolean(),
    exam_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional()
      .or(z.literal("")),
  })
  .refine(
    (d) => d.ratio_specific + d.ratio_basic + d.ratio_review === 100,
    "A soma dos percentuais (Bloco A + Bloco B + Bloco C) deve ser exatamente 100%."
  );

export async function saveStudyPlanAction(
  input: z.infer<typeof PlanInputSchema>
): Promise<{ plan?: StudyPlan; error?: string }> {
  const parsed = PlanInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "Supabase não configurado." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sessão expirada. Faça login novamente." };
  }

  const data = parsed.data;

  // Desativa planos anteriores para manter apenas 1 plano ativo por vez
  await supabase
    .from("study_plans")
    .update({ is_active: false })
    .eq("user_id", user.id);

  const payloadBase = {
    title: data.title.trim(),
    banca_name: data.banca_name.trim(),
    penalty_factor: data.penalty_factor,
    daily_target_minutes: data.daily_target_minutes,
    ratio_specific: data.ratio_specific,
    ratio_basic: data.ratio_basic,
    ratio_review: data.ratio_review,
    rescue_mode_minutes: data.rescue_mode_minutes,
    lock_schedule_until_sunday: data.lock_schedule_until_sunday,
    is_active: true,
  };
  const cleanExamDate = data.exam_date ? data.exam_date : null;

  if (data.id) {
    let { data: updated, error } = await supabase
      .from("study_plans")
      .update({ ...payloadBase, exam_date: cleanExamDate })
      .eq("id", data.id)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (error && error.message.includes("exam_date")) {
      const retry = await supabase
        .from("study_plans")
        .update(payloadBase)
        .eq("id", data.id)
        .eq("user_id", user.id)
        .select("*")
        .single();
      updated = retry.data;
      error = retry.error;
    }

    if (error) return { error: error.message };

    revalidatePath("/");
    revalidatePath("/hoje");
    revalidatePath("/onboarding");
    revalidatePath("/edital");
    return { plan: updated as StudyPlan };
  }

  let { data: created, error } = await supabase
    .from("study_plans")
    .insert({ user_id: user.id, ...payloadBase, exam_date: cleanExamDate })
    .select("*")
    .single();

  if (error && error.message.includes("exam_date")) {
    const retry = await supabase
      .from("study_plans")
      .insert({ user_id: user.id, ...payloadBase })
      .select("*")
      .single();
    created = retry.data;
    error = retry.error;
  }

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/onboarding");
  revalidatePath("/edital");
  return { plan: created as StudyPlan };
}

export async function activateStudyPlanAction(
  planId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  await supabase
    .from("study_plans")
    .update({ is_active: false })
    .eq("user_id", user.id);

  const { error } = await supabase
    .from("study_plans")
    .update({ is_active: true })
    .eq("id", planId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/onboarding");
  revalidatePath("/edital");
  return {};
}

export async function deleteStudyPlanAction(
  planId: string
): Promise<{ nextActivePlan?: StudyPlan | null; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error: delError } = await supabase
    .from("study_plans")
    .delete()
    .eq("id", planId)
    .eq("user_id", user.id);

  if (delError) return { error: delError.message };

  // Verifica os planos restantes e garante que 1 fique ativo se houver algum
  const { data: remaining } = await supabase
    .from("study_plans")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const list = (remaining ?? []) as StudyPlan[];
  let nextActive: StudyPlan | null = list.find((p) => p.is_active) ?? null;

  if (!nextActive && list.length > 0) {
    const first = list[0];
    const { data: activated } = await supabase
      .from("study_plans")
      .update({ is_active: true })
      .eq("id", first.id)
      .eq("user_id", user.id)
      .select("*")
      .single();
    nextActive = (activated as StudyPlan) ?? first;
  }

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/onboarding");
  revalidatePath("/edital");
  revalidatePath("/desempenho");
  revalidatePath("/erros");
  revalidatePath("/bateria");

  return { nextActivePlan: nextActive };
}

export async function quickLinkCourseToPlanAction(input: {
  planId: string;
  providerName: string;
  courseTitle: string;
  courseUrl: string;
}): Promise<{ linkedCount?: number; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const cleanUrl = input.courseUrl.trim();
  if (!cleanUrl) {
    return { error: "Cole a URL da sua sala de aula no cursinho." };
  }

  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { error: "A URL precisa começar com https:// ou http://." };
    }
  } catch {
    return { error: "URL inválida. Copie o endereço completo da barra do navegador." };
  }

  const { data: topics, error: topicsErr } = await supabase
    .from("syllabus_topics")
    .select("id, discipline, topic")
    .eq("plan_id", input.planId)
    .eq("user_id", user.id);

  if (topicsErr) return { error: topicsErr.message };

  const topicList = (topics ?? []) as {
    id: string;
    discipline: string;
    topic: string;
  }[];

  if (topicList.length === 0) {
    return {
      error:
        "Nenhum tópico encontrado no edital ativo. Conclua primeiro a Etapa 2 (Verticalizar Edital).",
    };
  }

  const provider = input.providerName.trim() || "Gran Cursos";
  const courseTitle = input.courseTitle.trim() || "Pacote Completo";

  // Evita duplicação caso o usuário atualize a URL do curso
  await supabase
    .from("course_mappings")
    .delete()
    .eq("plan_id", input.planId)
    .eq("user_id", user.id)
    .eq("provider_name", provider)
    .eq("course_title", courseTitle);

  const rows = topicList.map((t) => ({
    user_id: user.id,
    plan_id: input.planId,
    topic_id: t.id,
    provider_name: provider,
    course_title: courseTitle,
    lesson_title: `${t.discipline} — Abrir sala de aula`,
    material_type: "PDF_E_VIDEO" as const,
    course_url: cleanUrl,
    completed: false,
  }));

  const { data: inserted, error: insertErr } = await supabase
    .from("course_mappings")
    .insert(rows)
    .select("id");

  if (insertErr) return { error: insertErr.message };

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/onboarding");
  revalidatePath("/edital");

  return { linkedCount: inserted?.length ?? rows.length };
}

export async function saveWeeklyCycleAction(
  planId: string,
  weeklyCycle: WeeklyCycleConfig
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("study_plans")
    .update({ weekly_cycle: weeklyCycle })
    .eq("id", planId)
    .eq("user_id", user.id);

  if (error) {
    return {
      error: error.message.includes("weekly_cycle")
        ? "Execute primeiro a migração SQL 005_weekly_cycle.sql no Supabase SQL Editor."
        : error.message,
    };
  }

  revalidatePath("/");
  revalidatePath("/hoje");
  revalidatePath("/onboarding");
  return {};
}
