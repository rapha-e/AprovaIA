import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildManualGoogleAiProPrompt, executeAiTask } from "@/lib/ai-router";
import type { OralEvaluationOutputSchema } from "@/lib/ai-schemas";

type OralEvaluationOutput = z.infer<typeof OralEvaluationOutputSchema>;

export const maxDuration = 60;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  topicId: z.string().uuid(),
  oralQuestion: z.string().min(10),
  spokenTranscript: z
    .string()
    .min(15, "Fale ou digite pelo menos 15 caracteres para avaliar."),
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
        .select("id, title, banca_name")
        .eq("id", body.planId)
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("syllabus_topics")
        .select("discipline, topic, subtopic")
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

    const prompt = buildManualGoogleAiProPrompt(
      "EVALUATE_ORAL_ANSWER",
      [
        `Concurso: ${plan.title} | Banca: ${plan.banca_name}`,
        `Tópico: ${topic.discipline} — ${topic.topic}${topic.subtopic ? ` (${topic.subtopic})` : ""}`,
        `Pergunta de Arguição Oral: ${body.oralQuestion}`,
        `Resposta Falada pelo Candidato (transcrição do microfone): ${body.spokenTranscript}`,
        "Avalie a resposta oral do candidato como examinador de banca de concurso público.",
        "Considere que a transcrição de voz pode ter pequenos erros de pontuação; foque na precisão técnica, jurídica, uso dos termos corretos e completude da resposta.",
      ].join("\n"),
      {
        score_0_100: 78,
        verdict: "Boa base técnica, mas faltou citar a base normativa exata.",
        strengths: ["Explicou corretamente a ordem de volatilidade."],
        missing_points: [
          "Faltou mencionar a RFC 3227 e a verificação de integridade por hash SHA-256.",
        ],
        ideal_answer_summary:
          "Resposta-modelo objetiva em 3 a 4 linhas para o aluno repetir em voz alta.",
      }
    );

    const result = await executeAiTask<OralEvaluationOutput>({
      taskType: "EVALUATE_ORAL_ANSWER",
      userId: user.id,
      planId: plan.id,
      prompt,
    });

    if (result.status !== "OK" || !result.data) {
      return NextResponse.json(
        { error: "Não foi possível avaliar a resposta oral." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      status: "OK",
      evaluation: result.data,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro interno ao avaliar resposta oral.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
