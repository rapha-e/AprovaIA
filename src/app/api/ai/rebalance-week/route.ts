import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
} from "@/lib/ai-router";
import type { RebalanceWeekOutputSchema } from "@/lib/ai-schemas";

type RebalanceWeekOutput = z.infer<typeof RebalanceWeekOutputSchema>;

export const maxDuration = 60;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  manualJsonInput: z.string().optional(),
});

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

    const sevenDaysAgo = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000
    ).toISOString();

    const [
      { data: plan },
      { data: topics },
      { data: drills },
      { data: errors },
    ] = await Promise.all([
      supabase
        .from("study_plans")
        .select("*")
        .eq("id", body.planId)
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("syllabus_topics")
        .select("discipline, thermometer, net_accuracy_pct, priority")
        .eq("plan_id", body.planId)
        .eq("user_id", user.id),
      supabase
        .from("question_drills")
        .select("discipline, correct_count, wrong_count, blank_count, net_score")
        .eq("plan_id", body.planId)
        .eq("user_id", user.id)
        .gte("created_at", sevenDaysAgo),
      supabase
        .from("error_notebook")
        .select("discipline, outcome_type, root_cause")
        .eq("plan_id", body.planId)
        .eq("user_id", user.id)
        .neq("review_stage", "ARCHIVED"),
    ]);

    if (!plan) {
      return NextResponse.json(
        { error: "Plano não encontrado." },
        { status: 404 }
      );
    }

    // Context Pruning: resume estatísticas por disciplina antes de enviar ao Tier 2
    const discStats = new Map<
      string,
      {
        red: number;
        yellow: number;
        green: number;
        correct: number;
        wrong: number;
        blank: number;
        penaltyErrors: number;
      }
    >();

    const ensure = (d: string) => {
      const existing = discStats.get(d);
      if (existing) return existing;
      const fresh = {
        red: 0,
        yellow: 0,
        green: 0,
        correct: 0,
        wrong: 0,
        blank: 0,
        penaltyErrors: 0,
      };
      discStats.set(d, fresh);
      return fresh;
    };

    for (const t of topics ?? []) {
      const s = ensure(t.discipline);
      if (t.thermometer === "VERMELHO") s.red += 1;
      else if (t.thermometer === "AMARELO") s.yellow += 1;
      else if (t.thermometer === "VERDE") s.green += 1;
    }

    for (const d of drills ?? []) {
      const s = ensure(d.discipline);
      s.correct += d.correct_count;
      s.wrong += d.wrong_count;
      s.blank += d.blank_count;
    }

    for (const e of errors ?? []) {
      const s = ensure(e.discipline);
      if (e.outcome_type === "ERREI_COM_PENALIDADE") s.penaltyErrors += 1;
    }

    const summaryLines = Array.from(discStats.entries())
      .map(([disc, s]) => {
        const total = s.correct + s.wrong + s.blank;
        const net = s.correct - s.wrong * Number(plan.penalty_factor);
        const netPct = total > 0 ? Math.round((net / total) * 100) : 0;
        return `- ${disc}: Termômetros [V:${s.red} A:${s.yellow} G:${s.green}] | Baterias 7d: C=${s.correct} E=${s.wrong} B=${s.blank} (Líq: ${netPct}%) | Cards ERREI -1 ativos: ${s.penaltyErrors}`;
      })
      .join("\n");

    const prompt = buildManualGoogleAiProPrompt(
      "REBALANCE_WEEK",
      [
        `Concurso: ${plan.title} | Banca: ${plan.banca_name}`,
        `Meta diária: ${plan.daily_target_minutes} min/dia (${plan.ratio_specific}/${plan.ratio_basic}/${plan.ratio_review}).`,
        "Analise o resumo estatístico dos últimos 7 dias abaixo e recomende o rebalanceamento semanal (tirando minutos de leitura das disciplinas já no VERDE para reforçar as disciplinas no VERMELHO ou com alta contaminação por ERREI -1).",
        "A soma dos delta_minutes deve tender a 0 (realocação dentro da mesma carga horária líquida).",
        "",
        "RESUMO POR DISCIPLINA:",
        summaryLines || "(Sem dados de baterias ainda — sugira distribuição inicial equilibrada)",
      ].join("\n"),
      {
        rationale:
          "Resumo executivo de 2 a 3 linhas explicando o ajuste de rota da semana.",
        adjustments: [
          {
            discipline: "Direito Processual Penal",
            delta_minutes: 30,
            reason:
              "2 tópicos no Vermelho e alta contaminação por literalidade no art. 158-B.",
          },
          {
            discipline: "Redes de Computadores",
            delta_minutes: -30,
            reason:
              "Desempenho acima de 85% líquido (Verde); manter apenas questões e revisão espaçada.",
          },
        ],
      }
    );

    const result = await executeAiTask<RebalanceWeekOutput>({
      taskType: "REBALANCE_WEEK",
      userId: user.id,
      planId: plan.id,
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

    return NextResponse.json({
      status: "OK",
      rebalance: result.data,
      modelTier: result.modelTier,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro interno ao calcular rebalanceamento.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
