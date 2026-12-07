import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  buildManualGoogleAiProPrompt,
  executeAiTask,
} from "@/lib/ai-router";
import type { HackerBancaOutputSchema } from "@/lib/ai-schemas";
import type { BancaHackerReport } from "@/types/database";

type HackerBancaOutput = z.infer<typeof HackerBancaOutputSchema>;

export const maxDuration = 60;

const PostSchema = z.object({
  planId: z.string().uuid(),
  examYearLabel: z.string().max(40).optional(),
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

    const body = PostSchema.parse(await request.json());

    const [{ data: plan }, { data: topics }, { data: dnaProfiles }] =
      await Promise.all([
        supabase
          .from("study_plans")
          .select("*")
          .eq("id", body.planId)
          .eq("user_id", user.id)
          .single(),
        supabase
          .from("syllabus_topics")
          .select("area, discipline, topic, priority, incidence_score, is_cross_domain_bridge")
          .eq("plan_id", body.planId)
          .eq("user_id", user.id)
          .order("discipline", { ascending: true }),
        supabase
          .from("banca_dna_profiles")
          .select("discipline, primary_sources, trap_patterns, question_style_summary")
          .eq("plan_id", body.planId)
          .eq("user_id", user.id),
      ]);

    if (!plan) {
      return NextResponse.json(
        { error: "Plano de estudos não encontrado." },
        { status: 404 }
      );
    }

    // Resume disciplinas e tópicos do plano para manter contexto enxuto e preciso
    const discMap = new Map<string, string[]>();
    for (const t of topics ?? []) {
      const list = discMap.get(t.discipline) ?? [];
      list.push(
        `${t.topic}${t.is_cross_domain_bridge ? " [PONTE]" : ""}${t.incidence_score > 0 ? ` (inc:${t.incidence_score})` : ""}`
      );
      discMap.set(t.discipline, list);
    }

    const syllabusSummary = Array.from(discMap.entries())
      .map(
        ([disc, list]) =>
          `- ${disc} (${list.length} tópicos): ${list.slice(0, 6).join("; ")}`
      )
      .join("\n");

    const dnaSummary = (dnaProfiles ?? [])
      .slice(0, 10)
      .map(
        (d) =>
          `- ${d.discipline}: ${d.question_style_summary} | Fontes: ${(d.primary_sources ?? []).join(", ")} | Pegadinhas: ${(d.trap_patterns ?? []).join("; ")}`
      )
      .join("\n");

    const penaltyDesc =
      Number(plan.penalty_factor) > 0
        ? `Certo ou Errado (fator de penalidade ${plan.penalty_factor}: 1 errada anula ${plan.penalty_factor} certa)`
        : "Múltipla Escolha ou Pré-Edital Misto (sem penalidade negativa)";

    const prompt = buildManualGoogleAiProPrompt(
      "HACKER_BANCA",
      [
        `Concurso / Cargo: ${plan.title}`,
        `Banca Organizadora: ${plan.banca_name}`,
        `Regra de Pontuação Configurada: ${penaltyDesc}`,
        body.examYearLabel ? `Referência do Edital: ${body.examYearLabel}` : "",
        "",
        "Gere um Dossiê Estratégico Completo 'Hacker da Banca' para orientar toda a preparação do aluno.",
        "REGRAS OBRIGATÓRIAS:",
        "- discipline_weights: liste TODAS as disciplinas do plano ordenadas da maior para a menor porcentagem de peso estimado/histórico na prova (somando ~100%).",
        "- banca_characteristics: parágrafo profundo e direto explicando o perfil geral da banca, formato objetivo e discursivo.",
        "- answer_patterns: contraste claro entre Respostas Corretas e Respostas Erradas, com 4 a 6 tags curtas em cada.",
        "- priority_topics: 5 tópicos de maior retorno (80/20) com title, why_it_falls e how_to_train prático.",
        "- study_sources: orientação realista em legislation, doctrine e jurisprudence.",
        "- common_traps: 5 pegadinhas clássicas com title, mistake e how_to_avoid.",
        "- smart_guess_strategies: 4 estratégias de chute inteligente coerentes com o penalty_factor do plano.",
        "- study_tips: 4 a 5 dicas de preparação direcionada.",
        "- practical_examples: 4 exemplos práticos realistas de enunciado com correct_label, correct_reason, trap_label e trap_reason.",
        "- banca_differentials: 4 a 5 diferenciais marcantes desta banca/concurso.",
        "",
        "PROGRAMA / DISCIPLINAS DO PLANO ATIVO:",
        syllabusSummary || "(Plano sem tópicos ainda — use o programa padrão-ouro desse cargo)",
        dnaSummary ? `\nDNA DA BANCA EXTRAÍDO DO CORPUS:\n${dnaSummary}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      {
        exam_year_label: body.examYearLabel || "Pré-Edital / Último Certame",
        exam_format_label:
          Number(plan.penalty_factor) > 0 ? "Certo ou Errado" : "Múltipla Escolha / Misto",
        notice_banner:
          "Análise calibrada com base no plano atual e histórico da carreira. Atualize quando o próximo edital for publicado.",
        discipline_weights: [
          { discipline: "Informática Forense / Específicos TI", weight_pct: 55.0 },
          { discipline: "Direito Processual Penal", weight_pct: 12.0 },
        ],
        banca_characteristics:
          "Descrição completa do estilo de cobrança da banca...",
        answer_patterns: {
          correct_summary: "Como reconhecer assertivas verdadeiras...",
          correct_tags: ["comando do item", "literalidade normativa"],
          wrong_summary: "Como a banca constrói assertivas falsas...",
          wrong_tags: ["inversão de etapas", "termos restritivos"],
        },
        priority_topics: [
          {
            title: "Cadeia de custódia digital e art. 158-B do CPP",
            why_it_falls: "Interseção clássica entre forense e processo penal.",
            how_to_train:
              "Treine a ordem exata das 10 etapas e a diferença entre isolamento e reconhecimento.",
          },
        ],
        study_sources: {
          legislation: "CPP arts. 158-A a 158-F, Marco Civil, LGPD...",
          doctrine: "RFC 3227, ISO/IEC 27037, NIST SP 800-86...",
          jurisprudence: "Julgados do STJ sobre quebra de cadeia de custódia digital...",
        },
        common_traps: [
          {
            title: "Reduzir cadeia de custódia apenas à coleta",
            mistake: "Tratar a cadeia como ato único isolado.",
            how_to_avoid: "Sempre verificar se a frase respeita a continuidade das 10 etapas.",
          },
        ],
        smart_guess_strategies: [
          {
            title: "Valide o comando antes de julgar o conteúdo",
            description: "Leia o comando integralmente e procure restrições absolutas.",
          },
        ],
        study_tips: [
          {
            title: "Priorize o núcleo de maior peso",
            description: "Concentre 50% do tempo líquido diário nas disciplinas de maior peso.",
          },
        ],
        practical_examples: [
          {
            statement: "Em relação à cadeia de custódia...",
            correct_label: "Certo",
            correct_reason: "Alinhado ao art. 158-A do CPP...",
            trap_label: "Errado",
            trap_reason: "A banca costuma trocar a ordem das etapas...",
          },
        ],
        banca_differentials: [
          "Forte cobrança de cenários práticos aplicados à perícia.",
        ],
      }
    );

    const result = await executeAiTask<
      HackerBancaOutput | { cachedReport: BancaHackerReport }
    >({
      taskType: "HACKER_BANCA",
      userId: user.id,
      planId: plan.id,
      prompt,
      manualJsonInput: body.manualJsonInput,
      cacheLookup: body.forceRefresh
        ? undefined
        : async () => {
            const { data: existing } = await supabase
              .from("banca_hacker_reports")
              .select("*")
              .eq("user_id", user.id)
              .eq("plan_id", plan.id)
              .maybeSingle();

            if (existing) {
              return { cachedReport: existing as BancaHackerReport };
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

    if (result.cacheHit && result.data && "cachedReport" in result.data) {
      return NextResponse.json({
        status: "OK",
        report: result.data.cachedReport,
        cacheHit: true,
        modelTier: result.modelTier,
        modelName: result.modelName,
      });
    }

    const reportData = result.data as HackerBancaOutput;
    // Ordena discipline_weights do maior para o menor
    reportData.discipline_weights = [...reportData.discipline_weights].sort(
      (a, b) => b.weight_pct - a.weight_pct
    );

    const { data: saved, error } = await supabase
      .from("banca_hacker_reports")
      .upsert(
        {
          user_id: user.id,
          plan_id: plan.id,
          exam_year_label:
            body.examYearLabel?.trim() || reportData.exam_year_label || "Atual",
          exam_format_label: reportData.exam_format_label,
          report_data: reportData,
        },
        { onConflict: "plan_id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        {
          error: error.message.includes("banca_hacker_reports")
            ? "Execute primeiro a migração SQL 003_banca_hacker_reports.sql no Supabase SQL Editor."
            : error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "OK",
      report: saved as BancaHackerReport,
      cacheHit: false,
      modelTier: result.modelTier,
      modelName: result.modelName,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `JSON inválido para HACKER_BANCA: ${err.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`
        : err instanceof Error
          ? err.message
          : "Erro interno ao gerar Hacker da Banca.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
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

    const { searchParams } = new URL(request.url);
    const planId = searchParams.get("planId");
    if (!planId) {
      return NextResponse.json(
        { error: "planId é obrigatório." },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("banca_hacker_reports")
      .delete()
      .eq("plan_id", planId)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ status: "OK" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao excluir análise." },
      { status: 500 }
    );
  }
}
