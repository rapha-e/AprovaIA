import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
  pruneFewShotExamples,
} from "@/lib/ai-router";
import type { ExtractBancaDnaOutputSchema } from "@/lib/ai-schemas";

type ExtractBancaDnaOutput = z.infer<typeof ExtractBancaDnaOutputSchema>;

export const maxDuration = 60;

const RequestSchema = z.object({
  planId: z.string().uuid(),
  disciplineFilter: z.string().optional(),
  manualJsonInput: z.string().optional(),
});

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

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

    let query = supabase
      .from("past_exam_questions")
      .select("id, discipline, exam_title, exam_year, statement, official_answer, topic_id")
      .eq("plan_id", body.planId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(45);

    if (body.disciplineFilter && body.disciplineFilter !== "ALL") {
      query = query.eq("discipline", body.disciplineFilter);
    }

    const { data: questions } = await query;
    const corpus = (questions ?? []) as {
      id: string;
      discipline: string;
      exam_title: string;
      exam_year: number | null;
      statement: string;
      official_answer: string;
      topic_id: string | null;
    }[];

    if (corpus.length === 0 && !body.manualJsonInput) {
      return NextResponse.json(
        {
          error:
            "Cadastre ao menos algumas questões no Corpus antes de extrair o DNA da Banca (ou importe um JSON manual).",
        },
        { status: 400 }
      );
    }

    // Context Pruning: agrupa por disciplina e limita amostras para economizar tokens
    const byDiscipline = new Map<string, typeof corpus>();
    for (const q of corpus) {
      const list = byDiscipline.get(q.discipline) ?? [];
      list.push(q);
      byDiscipline.set(q.discipline, list);
    }

    const prunedBlocks: string[] = [];
    for (const [disc, items] of byDiscipline.entries()) {
      const sample = pruneFewShotExamples(items, 6, 450);
      const formatted = sample
        .map(
          (item, idx) =>
            `  ${idx + 1}. [${item.exam_title}${item.exam_year ? `/${item.exam_year}` : ""}] (Gab: ${item.official_answer}) ${item.statement}`
        )
        .join("\n");
      prunedBlocks.push(`DISCIPLINA: ${disc} (${items.length} itens no corpus)\n${formatted}`);
    }

    const prompt = buildManualGoogleAiProPrompt(
      "EXTRACT_BANCA_DNA",
      [
        `Concurso: ${plan.title}`,
        `Banca: ${plan.banca_name}`,
        "Faça engenharia reversa nas questões reais abaixo e extraia o DNA de cobrança da banca por disciplina.",
        "Para cada disciplina, identifique:",
        "- primary_sources: leis, artigos, RFCs, NIST, normas ISO ou doutrinas preferidas pela banca.",
        "- trap_patterns: padrões exatos de pegadinha (ex.: inversão de etapas, conectivos restritivos, meia-verdade técnica, troca de 'deverá' por 'poderá').",
        "- question_style_summary: resumo objetivo (3 a 5 linhas) de como a banca formula cenários e cobra esse assunto.",
        "",
        "AMOSTRA PODADA DO CORPUS:",
        prunedBlocks.join("\n\n") || "(Sem questões no corpus)",
      ].join("\n"),
      {
        profiles: [
          {
            discipline: "Direito Processual Penal",
            topic_hint: "Cadeia de custódia (arts. 158-A a 158-F)",
            primary_sources: [
              "CPP arts. 158-A a 158-F",
              "Jurisprudência STJ sobre quebra de cadeia de custódia",
            ],
            trap_patterns: [
              "Inversão da ordem das 10 etapas do art. 158-B",
              "Troca de 'deverá' por 'poderá' na coleta de vestígios",
              "Uso de restritivos como 'exclusivamente' ou 'dispensa'",
            ],
            question_style_summary:
              "O Cebraspe constrói cenários práticos curtos envolvendo local de crime ou apreensão digital e testa a literalidade das etapas da cadeia de custódia e suas exceções.",
          },
        ],
      }
    );

    const result = await executeAiTask<ExtractBancaDnaOutput>({
      taskType: "EXTRACT_BANCA_DNA",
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

    const profiles = result.data?.profiles ?? [];
    if (profiles.length === 0) {
      return NextResponse.json(
        { error: "Nenhum perfil de DNA encontrado no JSON." },
        { status: 400 }
      );
    }

    const { data: topicsData } = await supabase
      .from("syllabus_topics")
      .select("id, discipline, topic")
      .eq("plan_id", body.planId)
      .eq("user_id", user.id);

    const topicsList = (topicsData ?? []) as {
      id: string;
      discipline: string;
      topic: string;
    }[];

    let savedCount = 0;

    for (const p of profiles) {
      let matchedTopicId: string | null = null;
      if (p.topic_hint) {
        const dNorm = normalizeText(p.discipline);
        const tNorm = normalizeText(p.topic_hint);
        const found = topicsList.find(
          (t) =>
            normalizeText(t.discipline).includes(dNorm) &&
            (normalizeText(t.topic).includes(tNorm) ||
              tNorm.includes(normalizeText(t.topic)))
        );
        matchedTopicId = found?.id ?? null;
      }

      // Como unique(plan_id, banca, discipline, topic_id) trata NULL como distinto no Postgres,
      // checamos se já existe perfil para mesma disciplina/tópico antes de inserir/atualizar.
      let existingQuery = supabase
        .from("banca_dna_profiles")
        .select("id")
        .eq("plan_id", body.planId)
        .eq("user_id", user.id)
        .eq("banca", plan.banca_name)
        .eq("discipline", p.discipline.trim());

      if (matchedTopicId) {
        existingQuery = existingQuery.eq("topic_id", matchedTopicId);
      } else {
        existingQuery = existingQuery.is("topic_id", null);
      }

      const { data: existing } = await existingQuery.maybeSingle();

      if (existing) {
        await supabase
          .from("banca_dna_profiles")
          .update({
            primary_sources: p.primary_sources,
            trap_patterns: p.trap_patterns,
            question_style_summary: p.question_style_summary.trim(),
          })
          .eq("id", existing.id)
          .eq("user_id", user.id);
      } else {
        await supabase.from("banca_dna_profiles").insert({
          user_id: user.id,
          plan_id: body.planId,
          banca: plan.banca_name,
          discipline: p.discipline.trim(),
          topic_id: matchedTopicId,
          primary_sources: p.primary_sources,
          trap_patterns: p.trap_patterns,
          question_style_summary: p.question_style_summary.trim(),
        });
      }

      savedCount += 1;
    }

    return NextResponse.json({
      status: "OK",
      savedCount,
      modelTier: result.modelTier,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `JSON inválido para EXTRACT_BANCA_DNA: ${err.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        : err instanceof Error
          ? err.message
          : "Erro interno ao extrair DNA da Banca.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
