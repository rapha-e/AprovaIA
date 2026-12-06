"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { StudyPlan } from "@/types/database";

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

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("study_plans")
      .update({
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
      })
      .eq("id", data.id)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (error) return { error: error.message };

    revalidatePath("/");
    revalidatePath("/onboarding");
    revalidatePath("/edital");
    return { plan: updated as StudyPlan };
  }

  const { data: created, error } = await supabase
    .from("study_plans")
    .insert({
      user_id: user.id,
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
    })
    .select("*")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/");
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
  revalidatePath("/onboarding");
  revalidatePath("/edital");
  return {};
}
