import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
  pruneFewShotExamples,
} from "@/lib/ai-router";
import type { GenerateDrillOutputSchema } from "@/lib/ai-schemas";
import type { GeneratedQuestion } from "@/types/database";

type GenerateDrillOutput = z.infer<typeof GenerateDrillOutputSchema>;

export const maxDuration = 60;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  topicId: z.string().uuid(),
  count: z.coerce.number().int().min(3).max(10).default(5),
  questionFormat: z.enum(["CERTO_ERRADO", "MULTIPLA_ESCOLHA"]).optional(),
  forceRefresh: z.boolean().default(false),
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

    const [{ data: plan }, { data: topic }] = await Promise.all([
      supabase
        .from("study_plans")
        .select("id, title, banca_name, penalty_factor")
        .eq("id", body.planId)
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("id", body.topicId)
        .eq("user_id", user.id)
        .single(),
    ]);

    if (!plan || !topic) {
      return NextResponse.json(
        { error: "Plano ou tópico não encontrado." },
        { status: 404 }
      );
    }

    const questionFormat =
      body.questionFormat ??
      (Number(plan.penalty_factor) > 0 ? "CERTO_ERRADO" : "MULTIPLA_ESCOLHA");

    // Busca DNA da Banca + até 3 exemplos reais (Context Pruning)
    const [{ data: dnaProfile }, { data: pastExamples }] = await Promise.all([
      supabase
        .from("banca_dna_profiles")
        .select("primary_sources, trap_patterns, question_style_summary")
        .eq("plan_id", plan.id)
        .eq("user_id", user.id)
        .eq("discipline", topic.discipline)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("past_exam_questions")
        .select("statement, official_answer, exam_title")
        .eq("plan_id", plan.id)
        .eq("user_id", user.id)
        .eq("discipline", topic.discipline)
        .limit(6),
    ]);

    const prunedExamples = pruneFewShotExamples(
      (pastExamples ?? []) as {
        statement: string;
        official_answer: string;
        exam_title: string;
      }[],
      3,
      450
    );

    const dnaBlock = dnaProfile
      ? [
          `DNA DA BANCA (${plan.banca_name} — ${topic.discipline}):`,
          `- Resumo de estilo: ${dnaProfile.question_style_summary}`,
          `- Fontes primárias: ${(dnaProfile.primary_sources ?? []).join(", ") || "N/A"}`,
          `- Padrões de pegadinha: ${(dnaProfile.trap_patterns ?? []).join("; ") || "N/A"}`,
        ].join("\n")
      : `Banca alvo: ${plan.banca_name}. Replique fielmente o rigor técnico, literalidade normativa e armadilhas típicas desta banca.`;

    const fewShotBlock =
      prunedExamples.length > 0
        ? [
            "EXEMPLOS REAIS DA BANCA (REFERÊNCIA DE ESTILO — NÃO COPIE, CRIE ITENS INÉDITOS):",
            ...prunedExamples.map(
              (ex, idx) =>
                `${idx + 1}. [${ex.exam_title}] (Gab: ${ex.official_answer}) ${ex.statement}`
            ),
          ].join("\n")
        : "";

    const bridgeInstruction = topic.is_cross_domain_bridge
      ? "OBRIGATÓRIO [PONTE INTERDISCIPLINAR]: Inclua pelo menos 2 questões híbridas (is_cross_domain_bridge: true) cruzando procedimento técnico da área com requisito legal/normativo."
      : "";

    const prompt = buildManualGoogleAiProPrompt(
      "GENERATE_DRILL",
      [
        `Concurso: ${plan.title}`,
        `Banca: ${plan.banca_name} | Formato: ${questionFormat}`,
        `Disciplina: ${topic.discipline}`,
        `Tópico: ${topic.topic}${topic.subtopic ? ` (${topic.subtopic})` : ""}`,
        `Quantidade exata de questões inéditas: ${body.count}`,
        questionFormat === "CERTO_ERRADO"
          ? "Para CERTO_ERRADO: expected_answer deve ser 'C' ou 'E' e options deve ser null. Balanceie itens Certos e Errados com cenários práticos e pegadinhas reais."
          : "Para MULTIPLA_ESCOLHA: forneça 4 ou 5 alternativas em options e expected_answer sendo 'A', 'B', 'C', 'D' ou 'E'.",
        bridgeInstruction,
        "",
        dnaBlock,
        fewShotBlock,
      ]
        .filter(Boolean)
        .join("\n"),
      {
        questions: [
          {
            discipline: topic.discipline,
            is_cross_domain_bridge: Boolean(topic.is_cross_domain_bridge),
            question_format: questionFormat,
            statement:
              "Considere cenário prático compatível com o tópico e a banca...",
            options: questionFormat === "CERTO_ERRADO" ? null : ["A) ...", "B) ...", "C) ...", "D) ..."],
            expected_answer: questionFormat === "CERTO_ERRADO" ? "E" : "A",
            poison_explanation:
              "Explicação cirúrgica da palavra restritiva ou inversão de etapa usada como armadilha.",
            explanation:
              "Regra de ouro objetiva (máximo 3 linhas) com fundamento técnico ou artigo de lei.",
          },
        ],
      }
    );

    const result = await executeAiTask<
      GenerateDrillOutput | { cachedQuestions: GeneratedQuestion[] }
    >({
      taskType: "GENERATE_DRILL",
      userId: user.id,
      planId: plan.id,
      prompt,
      manualJsonInput: body.manualJsonInput,
      cacheLookup: body.forceRefresh
        ? undefined
        : async () => {
            const { data: cached } = await supabase
              .from("generated_questions")
              .select("*")
              .eq("user_id", user.id)
              .eq("plan_id", plan.id)
              .eq("topic_id", topic.id)
              .eq("question_format", questionFormat)
              .order("created_at", { ascending: false })
              .limit(body.count);

            const list = (cached ?? []) as GeneratedQuestion[];
            if (list.length >= body.count) {
              return { cachedQuestions: list };
            }
            return null;
          },
    });

    if (result.status === "AWAITING_MANUAL_JSON") {
      return NextResponse.json({
        status: "AWAITING_MANUAL_JSON",
        manualPrompt: result.manualPrompt,
        modelTier: result.modelTier,
      });
    }

    // Se veio do cache do Supabase, retorna direto (custo zero!)
    if (
      result.cacheHit &&
      result.data &&
      "cachedQuestions" in result.data
    ) {
      return NextResponse.json({
        status: "OK",
        questions: result.data.cachedQuestions,
        cacheHit: true,
        modelTier: result.modelTier,
        modelName: result.modelName,
        estimatedCostUsd: 0,
      });
    }

    const generated =
      result.data && "questions" in result.data ? result.data.questions : [];

    if (generated.length === 0) {
      return NextResponse.json(
        { error: "Nenhuma questão foi gerada." },
        { status: 400 }
      );
    }

    const rows = generated.map((q) => ({
      user_id: user.id,
      plan_id: plan.id,
      topic_id: topic.id,
      banca: plan.banca_name,
      discipline: q.discipline.trim() || topic.discipline,
      is_cross_domain_bridge: Boolean(q.is_cross_domain_bridge),
      question_format: q.question_format,
      statement: q.statement.trim(),
      options: q.options ?? null,
      expected_answer: q.expected_answer.trim().toUpperCase(),
      poison_explanation: q.poison_explanation.trim(),
      explanation: q.explanation.trim(),
    }));

    const { data: inserted, error } = await supabase
      .from("generated_questions")
      .insert(rows)
      .select("*");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      status: "OK",
      questions: (inserted ?? []) as GeneratedQuestion[],
      cacheHit: false,
      modelTier: result.modelTier,
      modelName: result.modelName,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `JSON inválido para GENERATE_DRILL: ${err.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        : err instanceof Error
          ? err.message
          : "Erro interno ao gerar micro-bateria.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
