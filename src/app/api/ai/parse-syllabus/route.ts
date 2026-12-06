import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
} from "@/lib/ai-router";
import type { ParseSyllabusOutputSchema } from "@/lib/ai-schemas";

type ParseSyllabusOutput = z.infer<typeof ParseSyllabusOutputSchema>;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  examTitle: z.string().min(2),
  bancaName: z.string().min(2),
  rawSyllabusText: z.string().optional(),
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

    const prompt = buildManualGoogleAiProPrompt(
      "PARSE_SYLLABUS",
      [
        `Concurso / Cargo: ${body.examTitle}`,
        `Banca Organizadora: ${body.bancaName}`,
        "Verticalize o edital abaixo em tópicos objetivos.",
        "Regras:",
        "- Classifique cada tópico em area: 'ESPECIFICO' (conhecimentos específicos do cargo) ou 'BASICO_JURIDICO' (básicas, português, raciocínio lógico, estatística, direito, legislação).",
        "- Defina priority ('ALTA', 'MEDIA', 'BAIXA') conforme peso típico e incidência da banca.",
        "- Marque is_cross_domain_bridge: true nos tópicos híbridos que cruzam técnica da área + norma/legislação (ex.: cadeia de custódia digital + CPP, interceptação telemática, crimes cibernéticos).",
        "",
        "TEXTO DO EDITAL:",
        (body.rawSyllabusText ?? "").slice(0, 18000),
      ].join("\n"),
      {
        topics: [
          {
            area: "ESPECIFICO",
            discipline: "Computação Forense",
            topic: "Cadeia de custódia digital e coleta de evidências voláteis",
            subtopic: "RFC 3227, aquisição bit-stream e hashes SHA-256",
            priority: "ALTA",
            is_cross_domain_bridge: true,
          },
          {
            area: "BASICO_JURIDICO",
            discipline: "Direito Processual Penal",
            topic: "Cadeia de custódia (arts. 158-A a 158-F do CPP)",
            subtopic: "Etapas do art. 158-B e exame de corpo de delito",
            priority: "ALTA",
            is_cross_domain_bridge: true,
          },
        ],
      }
    );

    const result = await executeAiTask<ParseSyllabusOutput>({
      taskType: "PARSE_SYLLABUS",
      userId: user.id,
      planId: body.planId,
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

    const topics = result.data?.topics ?? [];
    if (topics.length === 0) {
      return NextResponse.json(
        { error: "Nenhum tópico encontrado no JSON." },
        { status: 400 }
      );
    }

    const rows = topics.map((t) => ({
      user_id: user.id,
      plan_id: body.planId,
      area: t.area,
      discipline: t.discipline.trim(),
      topic: t.topic.trim(),
      subtopic: t.subtopic?.trim() || null,
      priority: t.priority,
      is_cross_domain_bridge: Boolean(t.is_cross_domain_bridge),
      thermometer: "NEUTRO" as const,
      status: "NAO_INICIADO" as const,
    }));

    const { data: inserted, error } = await supabase
      .from("syllabus_topics")
      .insert(rows)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      status: "OK",
      insertedCount: inserted?.length ?? rows.length,
      modelTier: result.modelTier,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `JSON inválido para o contrato PARSE_SYLLABUS: ${err.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        : err instanceof Error
          ? err.message
          : "Erro interno ao processar edital.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
