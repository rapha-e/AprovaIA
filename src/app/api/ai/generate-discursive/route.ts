import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
} from "@/lib/ai-router";
import type {
  EvaluateDiscursiveOutputSchema,
  GenerateCrossBridgeCaseOutputSchema,
} from "@/lib/ai-schemas";
import type { DiscursiveDrill } from "@/types/database";

type GeneratedCaseOutput = z.infer<typeof GenerateCrossBridgeCaseOutputSchema>;
type EvaluatedDiscursiveOutput = z.infer<typeof EvaluateDiscursiveOutputSchema>;

export const maxDuration = 60;

const GenerateCaseRequestSchema = z.object({
  action: z.literal("generate_case"),
  planId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  customTheme: z.string().optional(),
  manualJsonInput: z.string().optional(),
});

const EvaluateRequestSchema = z.object({
  action: z.literal("evaluate_response"),
  planId: z.string().uuid(),
  drillId: z.string().uuid(),
  userResponse: z.string().min(30, "Escreva pelo menos 30 caracteres para avaliar."),
  lineCount: z.coerce.number().int().min(1).max(100),
  durationSeconds: z.coerce.number().int().min(0),
  manualJsonInput: z.string().optional(),
});

const RequestSchema = z.discriminatedUnion("action", [
  GenerateCaseRequestSchema,
  EvaluateRequestSchema,
]);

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

    const { data: plan } = await supabase
      .from("study_plans")
      .select("id, title, banca_name")
      .eq("id", body.planId)
      .eq("user_id", user.id)
      .single();

    if (!plan) {
      return NextResponse.json(
        { error: "Plano de estudos não encontrado." },
        { status: 404 }
      );
    }

    // AÇÃO 1: GERAR ESTUDO DE CASO / PARECER TÉCNICO (30 LINHAS / 45 MIN)
    if (body.action === "generate_case") {
      let topicLabel = body.customTheme?.trim() || "Estudo de caso interdisciplinar";
      if (body.topicId) {
        const { data: topic } = await supabase
          .from("syllabus_topics")
          .select("discipline, topic, subtopic, is_cross_domain_bridge")
          .eq("id", body.topicId)
          .eq("user_id", user.id)
          .single();

        if (topic) {
          topicLabel = `${topic.discipline} — ${topic.topic}${topic.subtopic ? ` (${topic.subtopic})` : ""}${topic.is_cross_domain_bridge ? " [PONTE INTERDISCIPLINAR]" : ""}`;
        }
      }

      const prompt = buildManualGoogleAiProPrompt(
        "GENERATE_CROSS_BRIDGE_CASE",
        [
          `Concurso: ${plan.title}`,
          `Banca: ${plan.banca_name}`,
          `Tema / Tópico alvo: ${topicLabel}`,
          "Elabore uma proposta de prova discursiva / estudo de caso técnico de até 30 linhas (tempo alvo: 45 minutos) no estilo exato da banca.",
          "Regras:",
          "- Crie um cenário hipotético realista com 3 quesitos objetivos: (a), (b) e (c).",
          "- Em mirror_criteria, entregue o espelho objetivo de pontuação somando 100 pontos, detalhando o que o candidato precisa mencionar em cada quesito (a), (b) e (c).",
        ].join("\n"),
        {
          prompt_title: "Preservação de Evidência Volátil e Cadeia de Custódia",
          case_prompt:
            "Considere que um servidor Linux em produção foi comprometido... Redija parecer técnico em até 30 linhas abordando: (a) ordem de volatilidade; (b) etapas da cadeia de custódia (art. 158-B do CPP); (c) garantia de integridade por hash.",
          mirror_criteria:
            "Quesito (a) [35 pts]: Citar RFC 3227 (registradores/cache -> RAM -> conexões/processos -> disco). Quesito (b) [35 pts]: Citar etapas do art. 158-B do CPP (reconhecimento, isolamento, fixação, coleta...). Quesito (c) [30 pts]: Explicar aquisição bit-stream e verificação SHA-256.",
        }
      );

      const result = await executeAiTask<GeneratedCaseOutput>({
        taskType: "GENERATE_CROSS_BRIDGE_CASE",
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

      const data = result.data!;
      const { data: inserted, error } = await supabase
        .from("discursive_drills")
        .insert({
          user_id: user.id,
          plan_id: plan.id,
          topic_id: body.topicId || null,
          prompt_title: data.prompt_title.trim(),
          case_prompt: data.case_prompt.trim(),
          mirror_criteria: data.mirror_criteria.trim(),
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        status: "OK",
        drill: inserted as DiscursiveDrill,
        modelTier: result.modelTier,
      });
    }

    // AÇÃO 2: AVALIAR RESPOSTA DO ALUNO CONTRA O ESPELHO (TIER 3 CRITICAL)
    const { data: drill } = await supabase
      .from("discursive_drills")
      .select("*")
      .eq("id", body.drillId)
      .eq("user_id", user.id)
      .single();

    if (!drill) {
      return NextResponse.json(
        { error: "Proposta discursiva não encontrada." },
        { status: 404 }
      );
    }

    const prompt = buildManualGoogleAiProPrompt(
      "EVALUATE_DISCURSIVE",
      [
        `Concurso: ${plan.title} | Banca: ${plan.banca_name}`,
        `Linhas usadas pelo candidato: ${body.lineCount} (limite oficial: 30 linhas).`,
        "Avalie rigorosamente o texto do candidato contra o espelho de correção abaixo.",
        "Se a banca for Cebraspe, considere a fórmula de desconto gramatical proporcional ao total de linhas (NC = NE - 2 * NE_gram / TL).",
        "",
        `ENUNCIADO:\n${drill.case_prompt}`,
        "",
        `ESPELHO DE CORREÇÃO:\n${drill.mirror_criteria}`,
        "",
        `RESPOSTA DO CANDIDATO:\n${body.userResponse}`,
      ].join("\n"),
      {
        overall_score: 82.5,
        criteria_breakdown: [
          {
            criterion: "Quesito (a) — Ordem de volatilidade",
            score: 30,
            max_score: 35,
            feedback:
              "Citou corretamente RAM e conexões ativas antes do disco, mas omitiu registradores/cache.",
          },
        ],
        grammar_deduction_notes:
          "2 pequenos desvios de pontuação em 26 linhas (-0.15 proporcional).",
        improvement_actions: [
          "Usar terminologia técnica exata ('aquisição bit-stream', 'SHA-256').",
          "Responder na ordem exata dos quesitos (a), (b) e (c) sem introdução genérica.",
        ],
      }
    );

    const result = await executeAiTask<EvaluatedDiscursiveOutput>({
      taskType: "EVALUATE_DISCURSIVE",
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

    const evaluation = result.data!;
    await supabase
      .from("discursive_drills")
      .update({
        user_response: body.userResponse,
        line_count: body.lineCount,
        duration_seconds: body.durationSeconds,
        self_score: evaluation.overall_score,
      })
      .eq("id", body.drillId)
      .eq("user_id", user.id);

    return NextResponse.json({
      status: "OK",
      evaluation,
      modelTier: result.modelTier,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `Dados inválidos: ${err.issues.map((i) => i.message).join("; ")}`
        : err instanceof Error
          ? err.message
          : "Erro interno na Arena Discursiva.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
