import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
  type InlineFilePart,
} from "@/lib/ai-router";
import type { ParseSyllabusOutputSchema } from "@/lib/ai-schemas";

type ParseSyllabusOutput = z.infer<typeof ParseSyllabusOutputSchema>;

export const maxDuration = 60;

const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB (seguro para Vercel Serverless)

const RequestSchema = z.object({
  planId: z.string().uuid(),
  examTitle: z.string().min(2),
  bancaName: z.string().min(2),
  sourceMode: z.enum(["edital", "pre_edital_curso"]).default("edital"),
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

    const contentType = request.headers.get("content-type") ?? "";
    let body: z.infer<typeof RequestSchema>;
    let inlineFile: InlineFilePart | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      body = RequestSchema.parse({
        planId: String(formData.get("planId") ?? ""),
        examTitle: String(formData.get("examTitle") ?? ""),
        bancaName: String(formData.get("bancaName") ?? ""),
        sourceMode: String(formData.get("sourceMode") ?? "edital"),
        rawSyllabusText: String(formData.get("rawSyllabusText") ?? ""),
        manualJsonInput:
          formData.get("manualJsonInput") !== null
            ? String(formData.get("manualJsonInput"))
            : undefined,
      });

      const file = formData.get("pdfFile");
      if (file instanceof File && file.size > 0) {
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
          return NextResponse.json(
            { error: "Envie um arquivo no formato PDF (.pdf)." },
            { status: 400 }
          );
        }
        if (file.size > MAX_PDF_BYTES) {
          return NextResponse.json(
            {
              error:
                "O PDF excede 4 MB (limite de upload da Vercel). Extraia apenas as páginas do Conteúdo Programático ou cole o texto abaixo.",
            },
            { status: 400 }
          );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        inlineFile = {
          mimeType: "application/pdf",
          dataBase64: buffer.toString("base64"),
        };
      }
    } else {
      body = RequestSchema.parse(await request.json());
    }

    if (
      body.sourceMode === "edital" &&
      !inlineFile &&
      !body.rawSyllabusText?.trim() &&
      !body.manualJsonInput?.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Envie o PDF do edital, cole o texto do conteúdo programático ou mude para o modo Pré-Edital.",
        },
        { status: 400 }
      );
    }

    const modeInstruction =
      body.sourceMode === "pre_edital_curso"
        ? [
            "MODO PRÉ-EDITAL (ESTUDO PELA GRADE DO CURSO — SEM EDITAL PUBLICADO / BANCA INDEFINIDA):",
            "Monte uma grade verticalizada completa, estratégica e agnóstica de banca para preparação pré-edital do cargo informado.",
            body.rawSyllabusText?.trim()
              ? "Use obrigatoriamente as disciplinas/módulos do curso informados abaixo como espinha dorsal, expandindo cada disciplina em tópicos objetivos de maior recorrência histórica para esse cargo."
              : "Como o aluno não colou a lista de matérias, gere a grade pré-edital padrão-ouro para esse cargo (cobrindo o núcleo específico + núcleo básico/jurídico mais cobrado historicamente no Brasil).",
          ].join("\n")
        : inlineFile
          ? "Extraia e verticalize TODOS os tópicos do CONTEÚDO PROGRAMÁTICO presentes no PDF do edital anexado para o cargo informado acima (ignore normas administrativas de inscrição, cronograma ou outros cargos)."
          : "Verticalize o conteúdo programático do edital colado abaixo em tópicos objetivos.";

    const prompt = buildManualGoogleAiProPrompt(
      "PARSE_SYLLABUS",
      [
        `Concurso / Cargo: ${body.examTitle}`,
        `Banca Organizadora: ${body.bancaName}`,
        modeInstruction,
        "Regras:",
        "- Classifique cada tópico em area: 'ESPECIFICO' (conhecimentos específicos do cargo) ou 'BASICO_JURIDICO' (básicas, português, raciocínio lógico, estatística, direito, legislação).",
        "- Defina priority ('ALTA', 'MEDIA', 'BAIXA') conforme peso típico e recorrência na carreira.",
        "- Marque is_cross_domain_bridge: true nos tópicos híbridos que cruzam técnica da área + norma/legislação (ex.: cadeia de custódia digital + CPP, interceptação telemática, crimes cibernéticos, Marco Civil/LGPD).",
        "- Agrupe de forma limpa (entre 20 e 50 tópicos bem estruturados, colocando detalhes em subtopic).",
        body.rawSyllabusText?.trim()
          ? `\n${body.sourceMode === "pre_edital_curso" ? "DISCIPLINAS / GRADE DO CURSO PRÉ-EDITAL:" : "TEXTO ADICIONAL DO EDITAL:"}\n${body.rawSyllabusText.slice(0, 20000)}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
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
      inlineFile,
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
        { error: "Nenhum tópico encontrado na resposta." },
        { status: 400 }
      );
    }

    // Deduplicação contra tópicos já cadastrados no plano
    const { data: existingTopics } = await supabase
      .from("syllabus_topics")
      .select("discipline, topic")
      .eq("plan_id", body.planId)
      .eq("user_id", user.id);

    const normalizeKey = (d: string, t: string) =>
      `${d}::${t}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const existingKeys = new Set(
      ((existingTopics ?? []) as { discipline: string; topic: string }[]).map(
        (et) => normalizeKey(et.discipline, et.topic)
      )
    );

    const uniqueRows: {
      user_id: string;
      plan_id: string;
      area: "ESPECIFICO" | "BASICO_JURIDICO";
      discipline: string;
      topic: string;
      subtopic: string | null;
      priority: "ALTA" | "MEDIA" | "BAIXA";
      is_cross_domain_bridge: boolean;
      thermometer: "NEUTRO";
      status: "NAO_INICIADO";
    }[] = [];

    for (const t of topics) {
      const key = normalizeKey(t.discipline, t.topic);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      uniqueRows.push({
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
      });
    }

    if (uniqueRows.length === 0) {
      return NextResponse.json({
        status: "OK",
        insertedCount: 0,
        skippedDuplicates: topics.length,
        modelTier: result.modelTier,
        modelName: result.modelName,
        estimatedCostUsd: result.estimatedCostUsd,
      });
    }

    const { data: inserted, error } = await supabase
      .from("syllabus_topics")
      .insert(uniqueRows)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      status: "OK",
      insertedCount: inserted?.length ?? uniqueRows.length,
      skippedDuplicates: topics.length - uniqueRows.length,
      modelTier: result.modelTier,
      modelName: result.modelName,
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
