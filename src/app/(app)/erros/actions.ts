"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ErrorOutcomeType, ErrorRootCause } from "@/types/database";

const CreateErrorSchema = z.object({
  planId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  discipline: z.string().min(2),
  outcomeType: z.enum(["ERREI_COM_PENALIDADE", "BRANCO_OU_DUVIDA"]),
  rootCause: z.enum(["BASE", "PEGADINHA_LITERALIDADE", "ATENCAO"]),
  poisonAssertion: z.string().min(5, "Descreva o veneno da assertiva."),
  goldenRule: z.string().min(5, "Descreva a Regra de Ouro (máx. 3 linhas)."),
});

export async function createErrorEntryAction(input: {
  planId: string;
  topicId?: string | null;
  discipline: string;
  outcomeType: ErrorOutcomeType;
  rootCause: ErrorRootCause;
  poisonAssertion: string;
  goldenRule: string;
}): Promise<{ error?: string }> {
  const parsed = CreateErrorSchema.safeParse(input);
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
  const next24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase.from("error_notebook").insert({
    user_id: user.id,
    plan_id: d.planId,
    topic_id: d.topicId || null,
    discipline: d.discipline.trim(),
    outcome_type: d.outcomeType,
    root_cause: d.rootCause,
    poison_assertion: d.poisonAssertion.trim(),
    golden_rule: d.goldenRule.trim(),
    review_stage: "24H",
    next_review_at: next24h,
    consecutive_hits: 0,
  });

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/erros");
  revalidatePath("/desempenho");
  return {};
}

export async function advanceErrorReviewAction(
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
  revalidatePath("/erros");
  revalidatePath("/desempenho");
  return {};
}

export async function deleteErrorEntryAction(
  errorId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("error_notebook")
    .delete()
    .eq("id", errorId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/erros");
  return {};
}
