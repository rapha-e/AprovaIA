import { z } from "zod";
import type { AITaskType } from "@/types/database";

function normalizeArea(val: unknown): "ESPECIFICO" | "BASICO_JURIDICO" {
  const s = String(val ?? "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (s.includes("ESPECIF") || s.includes("SPECIFIC")) return "ESPECIFICO";
  return "BASICO_JURIDICO";
}

function normalizePriority(val: unknown): "ALTA" | "MEDIA" | "BAIXA" {
  const s = String(val ?? "").toUpperCase();
  if (s.includes("ALT") || s.includes("HIGH")) return "ALTA";
  if (s.includes("BAIX") || s.includes("LOW")) return "BAIXA";
  return "MEDIA";
}

function normalizeTextField(val: unknown): string {
  if (Array.isArray(val)) {
    return val
      .map((v) => String(v ?? "").trim())
      .filter(Boolean)
      .join(", ");
  }
  return String(val ?? "").trim();
}

export const ParsedSyllabusTopicSchema = z.object({
  area: z.enum(["ESPECIFICO", "BASICO_JURIDICO"]),
  discipline: z.string().min(1),
  topic: z.string().min(1),
  subtopic: z.string().nullable().optional(),
  priority: z.enum(["ALTA", "MEDIA", "BAIXA"]).default("MEDIA"),
  is_cross_domain_bridge: z.boolean().default(false),
});

export const ParseSyllabusOutputSchema = z.preprocess(
  (raw) => {
    const rawList = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object"
        ? ((raw as Record<string, unknown>).topics ??
          (raw as Record<string, unknown>).topicos ??
          (raw as Record<string, unknown>).items ??
          [])
        : [];

    if (!Array.isArray(rawList)) return { topics: [] };

    const normalized = rawList
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => {
        const discipline =
          normalizeTextField(
            item.discipline ??
              item.disciplina ??
              item.materia ??
              item.subject
          ) || "Conhecimentos Gerais";

        const topic = normalizeTextField(
          item.topic ??
            item.topico ??
            item.title ??
            item.titulo ??
            item.name ??
            item.nome ??
            item.assunto ??
            item.conteudo ??
            item.subtopic ??
            item.subtopico
        );

        const subtopicRaw = normalizeTextField(
          item.subtopic ??
            item.subtopico ??
            item.detalhes ??
            item.details ??
            item.subtopics
        );

        return {
          area: normalizeArea(item.area ?? item.bloco ?? item.block),
          discipline,
          topic,
          subtopic:
            subtopicRaw && subtopicRaw !== topic ? subtopicRaw : null,
          priority: normalizePriority(item.priority ?? item.prioridade),
          is_cross_domain_bridge: Boolean(
            item.is_cross_domain_bridge ?? item.bridge ?? false
          ),
        };
      })
      .filter((t) => t.topic.length > 0);

    return { topics: normalized };
  },
  z.object({
    topics: z.array(ParsedSyllabusTopicSchema).min(1),
  })
);

export const MapCourseOutputSchema = z.object({
  mappings: z.array(
    z.object({
      discipline: z.string().min(1),
      topic_hint: z.string().min(1),
      lesson_index: z.number().int().positive().nullable().optional(),
      lesson_title: z.string().min(1),
      material_type: z
        .enum(["PDF", "VIDEO", "PDF_E_VIDEO", "QUESTOES"])
        .default("PDF_E_VIDEO"),
      course_url: z.string().url().nullable().optional(),
    })
  ),
});

export const ExtractBancaDnaOutputSchema = z.object({
  profiles: z.array(
    z.object({
      discipline: z.string().min(1),
      topic_hint: z.string().nullable().optional(),
      primary_sources: z.array(z.string()).default([]),
      trap_patterns: z.array(z.string()).default([]),
      question_style_summary: z.string().min(10),
    })
  ),
});

export const GeneratedQuestionItemSchema = z.object({
  discipline: z.string().min(1),
  is_cross_domain_bridge: z.boolean().default(false),
  question_format: z
    .enum(["CERTO_ERRADO", "MULTIPLA_ESCOLHA"])
    .default("CERTO_ERRADO"),
  statement: z.string().min(15),
  options: z.array(z.string()).nullable().optional(),
  expected_answer: z.string().min(1),
  poison_explanation: z.string().min(5),
  explanation: z.string().min(10),
});

export const GenerateDrillOutputSchema = z.object({
  questions: z.array(GeneratedQuestionItemSchema).min(1).max(15),
});

export const ExtractErrorRuleOutputSchema = z.object({
  root_cause: z.enum(["BASE", "PEGADINHA_LITERALIDADE", "ATENCAO"]),
  poison_assertion: z.string().min(5),
  golden_rule: z.string().min(5).max(400),
});

export const EvaluateDiscursiveOutputSchema = z.object({
  overall_score: z.number().min(0).max(100),
  criteria_breakdown: z.array(
    z.object({
      criterion: z.string(),
      score: z.number().min(0),
      max_score: z.number().positive(),
      feedback: z.string(),
    })
  ),
  grammar_deduction_notes: z.string(),
  improvement_actions: z.array(z.string()),
});

export const GenerateCrossBridgeCaseOutputSchema = z.object({
  prompt_title: z.string().min(5),
  case_prompt: z.string().min(30),
  mirror_criteria: z.string().min(20),
});

export const SimuladoAutopsyOutputSchema = z.object({
  summary: z.string(),
  top_vulnerabilities: z.array(
    z.object({
      discipline: z.string(),
      root_cause: z.enum(["BASE", "PEGADINHA_LITERALIDADE", "ATENCAO"]),
      recommended_action: z.string(),
    })
  ),
});

export const RebalanceWeekOutputSchema = z.object({
  rationale: z.string(),
  adjustments: z.array(
    z.object({
      discipline: z.string(),
      delta_minutes: z.number().int(),
      reason: z.string(),
    })
  ),
});

export const HackerBancaOutputSchema = z.object({
  exam_year_label: z.string().default("Atual"),
  exam_format_label: z.string().min(3),
  notice_banner: z.string().optional(),
  discipline_weights: z
    .array(
      z.object({
        discipline: z.string().min(1),
        weight_pct: z.number().min(0).max(100),
      })
    )
    .min(1),
  banca_characteristics: z.string().min(20),
  answer_patterns: z.object({
    correct_summary: z.string().min(10),
    correct_tags: z.array(z.string()).default([]),
    wrong_summary: z.string().min(10),
    wrong_tags: z.array(z.string()).default([]),
  }),
  priority_topics: z
    .array(
      z.object({
        title: z.string().min(3),
        why_it_falls: z.string().min(10),
        how_to_train: z.string().min(10),
      })
    )
    .default([]),
  study_sources: z.object({
    legislation: z.string().min(10),
    doctrine: z.string().min(10),
    jurisprudence: z.string().min(10),
  }),
  common_traps: z
    .array(
      z.object({
        title: z.string().min(3),
        mistake: z.string().min(10),
        how_to_avoid: z.string().min(10),
      })
    )
    .default([]),
  smart_guess_strategies: z
    .array(
      z.object({
        title: z.string().min(3),
        description: z.string().min(10),
      })
    )
    .default([]),
  study_tips: z
    .array(
      z.object({
        title: z.string().min(3),
        description: z.string().min(10),
      })
    )
    .default([]),
  practical_examples: z
    .array(
      z.object({
        statement: z.string().min(15),
        correct_label: z.string().default("Certo"),
        correct_reason: z.string().min(10),
        trap_label: z.string().default("Errado"),
        trap_reason: z.string().min(10),
      })
    )
    .default([]),
  banca_differentials: z.array(z.string()).default([]),
});

export const MindMapOutputSchema = z.object({
  root_title: z.string().min(3),
  central_insight: z.string().min(10),
  branches: z
    .array(
      z.object({
        title: z.string().min(2),
        color_tag: z
          .enum(["emerald", "indigo", "amber", "rose", "sky"])
          .default("emerald"),
        nodes: z.array(z.string().min(2)).min(1),
        exam_trap: z.string().nullable().optional(),
      })
    )
    .min(2)
    .max(8),
});

export const StoryClipOutputSchema = z.object({
  clip_title: z.string().min(3),
  total_estimated_seconds: z.number().int().min(30).max(600).default(120),
  scenes: z
    .array(
      z.object({
        scene_number: z.number().int().positive(),
        tag: z.string().min(2),
        headline: z.string().min(4),
        bullets: z.array(z.string().min(2)).min(1).max(4),
        narration: z.string().min(15),
        quick_check: z.string().nullable().optional(),
      })
    )
    .min(4)
    .max(8),
});

export const AudioSummaryOutputSchema = z.object({
  title: z.string().min(3),
  estimated_minutes: z.number().min(1).max(15).default(3),
  chapters: z
    .array(
      z.object({
        title: z.string().min(2),
        script: z.string().min(30),
      })
    )
    .min(2)
    .max(6),
});

export const OralEvaluationOutputSchema = z.object({
  score_0_100: z.number().min(0).max(100),
  verdict: z.string().min(5),
  strengths: z.array(z.string()).default([]),
  missing_points: z.array(z.string()).default([]),
  ideal_answer_summary: z.string().min(15),
});

export const AI_TASK_SCHEMAS: Record<AITaskType, z.ZodTypeAny> = {
  PARSE_SYLLABUS: ParseSyllabusOutputSchema,
  MAP_COURSE: MapCourseOutputSchema,
  EXTRACT_BANCA_DNA: ExtractBancaDnaOutputSchema,
  HACKER_BANCA: HackerBancaOutputSchema,
  GENERATE_DRILL: GenerateDrillOutputSchema,
  GENERATE_MIND_MAP: MindMapOutputSchema,
  GENERATE_STORY_CLIP: StoryClipOutputSchema,
  GENERATE_AUDIO_SUMMARY: AudioSummaryOutputSchema,
  EVALUATE_ORAL_ANSWER: OralEvaluationOutputSchema,
  EXTRACT_ERROR_RULE: ExtractErrorRuleOutputSchema,
  EVALUATE_DISCURSIVE: EvaluateDiscursiveOutputSchema,
  GENERATE_CROSS_BRIDGE_CASE: GenerateCrossBridgeCaseOutputSchema,
  SIMULADO_AUTOPSY: SimuladoAutopsyOutputSchema,
  REBALANCE_WEEK: RebalanceWeekOutputSchema,
};
