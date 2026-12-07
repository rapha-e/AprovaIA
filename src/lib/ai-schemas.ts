import { z } from "zod";
import type { AITaskType } from "@/types/database";

export const ParsedSyllabusTopicSchema = z.object({
  area: z.enum(["ESPECIFICO", "BASICO_JURIDICO"]),
  discipline: z.string().min(1),
  topic: z.string().min(1),
  subtopic: z.string().nullable().optional(),
  priority: z.enum(["ALTA", "MEDIA", "BAIXA"]).default("MEDIA"),
  is_cross_domain_bridge: z.boolean().default(false),
});

export const ParseSyllabusOutputSchema = z.object({
  topics: z.array(ParsedSyllabusTopicSchema).min(1),
});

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

export const AI_TASK_SCHEMAS: Record<AITaskType, z.ZodTypeAny> = {
  PARSE_SYLLABUS: ParseSyllabusOutputSchema,
  MAP_COURSE: MapCourseOutputSchema,
  EXTRACT_BANCA_DNA: ExtractBancaDnaOutputSchema,
  GENERATE_DRILL: GenerateDrillOutputSchema,
  EXTRACT_ERROR_RULE: ExtractErrorRuleOutputSchema,
  EVALUATE_DISCURSIVE: EvaluateDiscursiveOutputSchema,
  GENERATE_CROSS_BRIDGE_CASE: GenerateCrossBridgeCaseOutputSchema,
  SIMULADO_AUTOPSY: SimuladoAutopsyOutputSchema,
  REBALANCE_WEEK: RebalanceWeekOutputSchema,
};
