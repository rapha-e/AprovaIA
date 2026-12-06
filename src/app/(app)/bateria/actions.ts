"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { evaluateDrillMetrics, type DrillMetrics } from "@/lib/mentor-engine";
import { createClient } from "@/lib/supabase/server";
import type { DrillSourceType, ErrorOutcomeType, ErrorRootCause } from "@/types/database";

const FailedItemSchema = z.object({
  outcomeType: z.enum(["ERREI_COM_PENALIDADE", "BRANCO_OU_DUVIDA"]),
  rootCause: z.enum(["BASE", "PEGADINHA_LITERALIDADE", "ATENCAO"]).default("BASE"),
  poisonAssertion: z.string().min(3),
  goldenRule: z.string().min(3),
});

const SubmitDrillSchema = z.object({
  planId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  banca: z.string().min(2),
  discipline: z.string().min(2),
  sourceType: z.enum(["MICRO_BATERIA_IA", "SIMULADO", "PROVA_ANTERIOR"]),
  correctCount: z.coerce.number().int().min(0),
  wrongCount: z.coerce.number().int().min(0),
  blankCount: z.coerce.number().int().min(0),
  penaltyFactor: z.coerce.number().min(0).max(2),
  failedItems: z.array(FailedItemSchema).default([]),
});

export async function submitDrillResultsAction(input: {
  planId: string;
  topicId?: string | null;
  banca: string;
  discipline: string;
  sourceType: DrillSourceType;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  penaltyFactor: number;
  failedItems?: {
    outcomeType: ErrorOutcomeType;
    rootCause?: ErrorRootCause;
    poisonAssertion: string;
    goldenRule: string;
  }[];
}): Promise<{
  metrics?: DrillMetrics;
  errorsLoggedCount?: number;
  error?: string;
}> {
  const parsed = SubmitDrillSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Dados da bateria inválidos." };
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const d = parsed.data;
  const metrics = evaluateDrillMetrics({
    correct: d.correctCount,
    wrong: d.wrongCount,
    blank: d.blankCount,
    penaltyFactor: d.penaltyFactor,
  });

  if (metrics.totalItems === 0) {
    return { error: "Informe pelo menos 1 questão na bateria." };
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  // 1. Salva a bateria em question_drills
  const { error: drillError } = await supabase.from("question_drills").insert({
    user_id: user.id,
    plan_id: d.planId,
    topic_id: d.topicId || null,
    drill_date: todayStr,
    banca: d.banca.trim(),
    discipline: d.discipline.trim(),
    source_type: d.sourceType,
    correct_count: d.correctCount,
    wrong_count: d.wrongCount,
    blank_count: d.blankCount,
    net_score: metrics.netScore,
  });

  if (drillError) return { error: drillError.message };

  // 2. Atualiza Termômetro Semafórico + Estudo Reverso no tópico do edital
  if (d.topicId) {
    await supabase
      .from("syllabus_topics")
      .update({
        thermometer: metrics.thermometer,
        net_accuracy_pct: Math.max(0, metrics.netAccuracyPct),
        status: metrics.recommendedStatus,
      })
      .eq("id", d.topicId)
      .eq("user_id", user.id);
  }

  // 3. Envia erros e brancos direto para o Caderno de Erros (24H)
  let errorsLoggedCount = 0;
  if (d.failedItems.length > 0) {
    const next24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const errorRows = d.failedItems.map((item) => ({
      user_id: user.id,
      plan_id: d.planId,
      topic_id: d.topicId || null,
      discipline: d.discipline.trim(),
      outcome_type: item.outcomeType,
      root_cause: item.rootCause,
      poison_assertion: item.poisonAssertion.trim(),
      golden_rule: item.goldenRule.trim(),
      review_stage: "24H" as const,
      next_review_at: next24h,
      consecutive_hits: 0,
    }));

    const { data: insertedErrors } = await supabase
      .from("error_notebook")
      .insert(errorRows)
      .select("id");

    errorsLoggedCount = insertedErrors?.length ?? errorRows.length;
  }

  revalidatePath("/");
  revalidatePath("/edital");
  revalidatePath("/bateria");
  revalidatePath("/erros");
  revalidatePath("/desempenho");

  return { metrics, errorsLoggedCount };
}
