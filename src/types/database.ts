export type SyllabusArea = "ESPECIFICO" | "BASICO_JURIDICO";
export type PriorityLevel = "ALTA" | "MEDIA" | "BAIXA";
export type ThermometerStatus = "NEUTRO" | "VERDE" | "AMARELO" | "VERMELHO";
export type TopicStatus = "NAO_INICIADO" | "EM_ANDAMENTO" | "REVISANDO" | "VALIDADO";
export type MaterialType = "PDF" | "VIDEO" | "PDF_E_VIDEO" | "QUESTOES";
export type QuestionFormat = "CERTO_ERRADO" | "MULTIPLA_ESCOLHA";
export type BlockCode =
  | "A_ESPECIFICO"
  | "B_BASICO_JURIDICO"
  | "C_REVISAO_ERROS"
  | "RESGATE";
export type DrillSourceType = "MICRO_BATERIA_IA" | "SIMULADO" | "PROVA_ANTERIOR";
export type ErrorOutcomeType = "ERREI_COM_PENALIDADE" | "BRANCO_OU_DUVIDA";
export type ErrorRootCause = "BASE" | "PEGADINHA_LITERALIDADE" | "ATENCAO";
export type ReviewStage = "24H" | "7D" | "30D" | "ARCHIVED";

export type StudyArtifactType = "MIND_MAP" | "STORY_CLIP" | "AUDIO_SUMMARY";

export type AITaskType =
  | "PARSE_SYLLABUS"
  | "MAP_COURSE"
  | "EXTRACT_BANCA_DNA"
  | "HACKER_BANCA"
  | "GENERATE_DRILL"
  | "GENERATE_MIND_MAP"
  | "GENERATE_STORY_CLIP"
  | "GENERATE_AUDIO_SUMMARY"
  | "EVALUATE_ORAL_ANSWER"
  | "EXTRACT_ERROR_RULE"
  | "EVALUATE_DISCURSIVE"
  | "GENERATE_CROSS_BRIDGE_CASE"
  | "SIMULADO_AUTOPSY"
  | "REBALANCE_WEEK";

export type ModelTier =
  | "TIER_1_FAST"
  | "TIER_2_REASONING"
  | "TIER_3_CRITICAL"
  | "MANUAL_GOOGLE_AI_PRO";

export interface WeeklyDayPlan {
  blockA_discipline: string;
  blockB_discipline: string;
  focus_note?: string;
  is_simulado_day?: boolean;
}

export type WeeklyCycleConfig = Record<string, WeeklyDayPlan>; // "0" (Dom) .. "6" (Sáb)

export interface StudyPlan {
  id: string;
  user_id: string;
  title: string;
  banca_name: string;
  penalty_factor: number;
  daily_target_minutes: number;
  ratio_specific: number;
  ratio_basic: number;
  ratio_review: number;
  rescue_mode_minutes: number;
  lock_schedule_until_sunday: boolean;
  weekly_cycle?: WeeklyCycleConfig | null;
  exam_date?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SyllabusTopic {
  id: string;
  user_id: string;
  plan_id: string;
  area: SyllabusArea;
  discipline: string;
  topic: string;
  subtopic: string | null;
  priority: PriorityLevel;
  incidence_score: number;
  is_cross_domain_bridge: boolean;
  thermometer: ThermometerStatus;
  net_accuracy_pct: number;
  status: TopicStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CourseMapping {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  provider_name: string;
  course_title: string;
  lesson_title: string;
  discipline_name: string | null;
  module_title: string | null;
  duration_seconds: number;
  sort_order: number;
  material_type: MaterialType;
  course_url: string | null;
  completed: boolean;
  created_at: string;
}

export interface PastExamQuestion {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  banca: string;
  exam_title: string;
  exam_year: number | null;
  question_number: string | null;
  statement: string;
  official_answer: string;
  discipline: string;
  created_at: string;
}

export interface BancaDnaProfile {
  id: string;
  user_id: string;
  plan_id: string;
  banca: string;
  discipline: string;
  topic_id: string | null;
  primary_sources: string[];
  trap_patterns: string[];
  question_style_summary: string;
  updated_at: string;
}

export interface GeneratedQuestion {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  banca: string;
  discipline: string;
  is_cross_domain_bridge: boolean;
  question_format: QuestionFormat;
  statement: string;
  options: string[] | null;
  expected_answer: string;
  poison_explanation: string;
  explanation: string;
  created_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  study_date: string;
  block_code: BlockCode;
  planned_minutes: number;
  actual_minutes: number;
  notes: string | null;
  created_at: string;
}

export interface QuestionDrill {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  drill_date: string;
  banca: string;
  discipline: string;
  source_type: DrillSourceType;
  correct_count: number;
  wrong_count: number;
  blank_count: number;
  net_score: number;
  created_at: string;
}

export interface ErrorNotebookEntry {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  discipline: string;
  outcome_type: ErrorOutcomeType;
  root_cause: ErrorRootCause;
  poison_assertion: string;
  golden_rule: string;
  review_stage: ReviewStage;
  next_review_at: string;
  consecutive_hits: number;
  created_at: string;
  updated_at: string;
}

export interface DiscursiveDrill {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string | null;
  prompt_title: string;
  case_prompt: string;
  mirror_criteria: string;
  user_response: string | null;
  line_count: number;
  duration_seconds: number;
  self_score: number | null;
  created_at: string;
}

export interface HackerBancaReportData {
  exam_year_label: string;
  exam_format_label: string;
  notice_banner?: string;
  discipline_weights: {
    discipline: string;
    weight_pct: number;
  }[];
  banca_characteristics: string;
  answer_patterns: {
    correct_summary: string;
    correct_tags: string[];
    wrong_summary: string;
    wrong_tags: string[];
  };
  priority_topics: {
    title: string;
    why_it_falls: string;
    how_to_train: string;
  }[];
  study_sources: {
    legislation: string;
    doctrine: string;
    jurisprudence: string;
  };
  common_traps: {
    title: string;
    mistake: string;
    how_to_avoid: string;
  }[];
  smart_guess_strategies: {
    title: string;
    description: string;
  }[];
  study_tips: {
    title: string;
    description: string;
  }[];
  practical_examples: {
    statement: string;
    correct_label: string;
    correct_reason: string;
    trap_label: string;
    trap_reason: string;
  }[];
  banca_differentials: string[];
}

export interface BancaHackerReport {
  id: string;
  user_id: string;
  plan_id: string;
  exam_year_label: string;
  exam_format_label: string;
  report_data: HackerBancaReportData;
  created_at: string;
  updated_at: string;
}

export interface MindMapContent {
  root_title: string;
  central_insight: string;
  branches: {
    title: string;
    color_tag: "emerald" | "indigo" | "amber" | "rose" | "sky";
    nodes: string[];
    exam_trap?: string | null;
  }[];
}

export interface StoryClipContent {
  clip_title: string;
  total_estimated_seconds: number;
  scenes: {
    scene_number: number;
    tag: string;
    headline: string;
    bullets: string[];
    narration: string;
    quick_check?: string | null;
  }[];
}

export interface AudioSummaryContent {
  title: string;
  estimated_minutes: number;
  chapters: {
    title: string;
    script: string;
  }[];
}

export interface StudyArtifact {
  id: string;
  user_id: string;
  plan_id: string;
  topic_id: string;
  artifact_type: StudyArtifactType;
  content: MindMapContent | StoryClipContent | AudioSummaryContent;
  created_at: string;
  updated_at: string;
}

export interface AiUsageLog {
  id: string;
  user_id: string;
  plan_id: string | null;
  task_type: AITaskType;
  model_tier: ModelTier;
  model_name: string;
  input_tokens: number;
  output_tokens: number;
  cache_hit: boolean;
  estimated_cost_usd: number;
  created_at: string;
}
