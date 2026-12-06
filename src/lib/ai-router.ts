import { createClient } from "@/lib/supabase/server";
import { AI_TASK_SCHEMAS } from "@/lib/ai-schemas";
import type { AITaskType, ModelTier } from "@/types/database";

export interface RoutePolicy {
  tier: Exclude<ModelTier, "MANUAL_GOOGLE_AI_PRO">;
  model: string;
  maxOutputTokens: number;
  temperature: number;
  inputCostPer1MUsd: number;
  outputCostPer1MUsd: number;
  description: string;
}

function getTierModels() {
  return {
    TIER_1_FAST: process.env.GEMINI_MODEL_TIER_1 ?? "gemini-2.5-flash-lite",
    TIER_2_REASONING: process.env.GEMINI_MODEL_TIER_2 ?? "gemini-2.5-pro",
    TIER_3_CRITICAL: process.env.GEMINI_MODEL_TIER_3 ?? "gemini-2.5-pro",
  };
}

export function getRoutePolicy(taskType: AITaskType): RoutePolicy {
  const models = getTierModels();

  switch (taskType) {
    case "PARSE_SYLLABUS":
    case "MAP_COURSE":
    case "GENERATE_DRILL":
    case "EXTRACT_ERROR_RULE":
      return {
        tier: "TIER_1_FAST",
        model: models.TIER_1_FAST,
        maxOutputTokens: taskType === "PARSE_SYLLABUS" ? 4096 : 2048,
        temperature: 0.2,
        inputCostPer1MUsd: 0.1,
        outputCostPer1MUsd: 0.4,
        description: "Alta velocidade e custo mínimo com JSON estrito.",
      };

    case "EXTRACT_BANCA_DNA":
    case "SIMULADO_AUTOPSY":
    case "REBALANCE_WEEK":
      return {
        tier: "TIER_2_REASONING",
        model: models.TIER_2_REASONING,
        maxOutputTokens: 3072,
        temperature: 0.3,
        inputCostPer1MUsd: 1.25,
        outputCostPer1MUsd: 5.0,
        description: "Raciocínio analítico sob demanda / em lote.",
      };

    case "EVALUATE_DISCURSIVE":
    case "GENERATE_CROSS_BRIDGE_CASE":
      return {
        tier: "TIER_3_CRITICAL",
        model: models.TIER_3_CRITICAL,
        maxOutputTokens: 3072,
        temperature: 0.25,
        inputCostPer1MUsd: 1.25,
        outputCostPer1MUsd: 5.0,
        description: "Avaliação crítica com espelho e casos interdisciplinares.",
      };
  }
}

export function getExecutionMode(): "manual_google_ai_pro" | "gemini_api" {
  const mode = process.env.AI_EXECUTION_MODE;
  if (mode === "gemini_api" && process.env.GEMINI_API_KEY) {
    return "gemini_api";
  }
  return "manual_google_ai_pro";
}

/**
 * Regra 3 — Context Pruning (Poda de Janela):
 * Mantém no máximo N exemplos reais (padrão 3) truncados para economizar tokens.
 */
export function pruneFewShotExamples<T extends { statement: string }>(
  examples: T[],
  maxItems = 3,
  maxCharsPerStatement = 600
): T[] {
  return examples.slice(0, maxItems).map((item) => ({
    ...item,
    statement:
      item.statement.length > maxCharsPerStatement
        ? `${item.statement.slice(0, maxCharsPerStatement)}...`
        : item.statement,
  }));
}

export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function validateTaskJson<T>(taskType: AITaskType, rawJson: string): T {
  const cleaned = stripMarkdownJsonFences(rawJson);
  const parsed = JSON.parse(cleaned);
  const schema = AI_TASK_SCHEMAS[taskType];
  return schema.parse(parsed) as T;
}

export function buildManualGoogleAiProPrompt(
  taskType: AITaskType,
  instructionBody: string,
  expectedJsonExample: Record<string, unknown>
): string {
  return [
    `[TAREFA APROVAIA: ${taskType}]`,
    "Atue como consultor sênior de concursos públicos (25+ anos de experiência).",
    "Responda EXCLUSIVAMENTE com um objeto JSON válido, sem texto antes ou depois.",
    "",
    "--- CONTEXTO E INSTRUÇÕES ---",
    instructionBody.trim(),
    "",
    "--- CONTRATO JSON OBRIGATÓRIO ---",
    JSON.stringify(expectedJsonExample, null, 2),
  ].join("\n");
}

async function logAiUsage(params: {
  userId: string;
  planId?: string | null;
  taskType: AITaskType;
  modelTier: ModelTier;
  modelName: string;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  estimatedCostUsd: number;
}) {
  try {
    const supabase = await createClient();
    if (!supabase) return;

    await supabase.from("ai_usage_logs").insert({
      user_id: params.userId,
      plan_id: params.planId ?? null,
      task_type: params.taskType,
      model_tier: params.modelTier,
      model_name: params.modelName,
      input_tokens: params.inputTokens,
      output_tokens: params.outputTokens,
      cache_hit: params.cacheHit,
      estimated_cost_usd: params.estimatedCostUsd,
    });
  } catch {
    // Telemetria nunca deve bloquear a execução principal do usuário.
  }
}

export interface ExecuteAiTaskParams<T> {
  taskType: AITaskType;
  userId: string;
  planId?: string | null;
  prompt: string;
  cacheLookup?: () => Promise<T | null>;
  manualJsonInput?: string;
}

export interface ExecuteAiTaskResult<T> {
  status: "OK" | "AWAITING_MANUAL_JSON";
  data?: T;
  manualPrompt?: string;
  cacheHit: boolean;
  modelTier: ModelTier;
  modelName: string;
  estimatedCostUsd: number;
}

/**
 * Orquestrador Central de IA do AprovaIA:
 * 1) Cache-First no Supabase
 * 2) Importação Manual (Google AI Pro — custo zero de API)
 * 3) Chamada programática Gemini API com Roteamento Inteligente por Tier
 */
export async function executeAiTask<T>(
  params: ExecuteAiTaskParams<T>
): Promise<ExecuteAiTaskResult<T>> {
  const policy = getRoutePolicy(params.taskType);

  // 1. Cache-First obrigatório
  if (params.cacheLookup) {
    const cached = await params.cacheLookup();
    if (cached !== null) {
      await logAiUsage({
        userId: params.userId,
        planId: params.planId,
        taskType: params.taskType,
        modelTier: policy.tier,
        modelName: "supabase-cache",
        inputTokens: 0,
        outputTokens: 0,
        cacheHit: true,
        estimatedCostUsd: 0,
      });

      return {
        status: "OK",
        data: cached,
        cacheHit: true,
        modelTier: policy.tier,
        modelName: "supabase-cache",
        estimatedCostUsd: 0,
      };
    }
  }

  // 2. Importação manual de JSON gerado no Google AI Pro
  if (params.manualJsonInput) {
    const validated = validateTaskJson<T>(
      params.taskType,
      params.manualJsonInput
    );

    await logAiUsage({
      userId: params.userId,
      planId: params.planId,
      taskType: params.taskType,
      modelTier: "MANUAL_GOOGLE_AI_PRO",
      modelName: "google-ai-pro-manual",
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
      estimatedCostUsd: 0,
    });

    return {
      status: "OK",
      data: validated,
      cacheHit: false,
      modelTier: "MANUAL_GOOGLE_AI_PRO",
      modelName: "google-ai-pro-manual",
      estimatedCostUsd: 0,
    };
  }

  // 3. Se estiver no modo manual e não recebeu JSON, devolve o prompt pronto
  if (getExecutionMode() === "manual_google_ai_pro") {
    return {
      status: "AWAITING_MANUAL_JSON",
      manualPrompt: params.prompt,
      cacheHit: false,
      modelTier: "MANUAL_GOOGLE_AI_PRO",
      modelName: "google-ai-pro-manual",
      estimatedCostUsd: 0,
    };
  }

  // 4. Chamada programática via Gemini Developer API
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY não configurada para o modo gemini_api.");
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${policy.model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: params.prompt }] }],
      generationConfig: {
        temperature: policy.temperature,
        maxOutputTokens: policy.maxOutputTokens,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Erro na Gemini API (${response.status}): ${errText}`);
  }

  const payload = await response.json();
  const rawText: string =
    payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const inputTokens: number = payload?.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens: number =
    payload?.usageMetadata?.candidatesTokenCount ?? 0;

  const estimatedCostUsd =
    (inputTokens / 1_000_000) * policy.inputCostPer1MUsd +
    (outputTokens / 1_000_000) * policy.outputCostPer1MUsd;

  const validated = validateTaskJson<T>(params.taskType, rawText);

  await logAiUsage({
    userId: params.userId,
    planId: params.planId,
    taskType: params.taskType,
    modelTier: policy.tier,
    modelName: policy.model,
    inputTokens,
    outputTokens,
    cacheHit: false,
    estimatedCostUsd,
  });

  return {
    status: "OK",
    data: validated,
    cacheHit: false,
    modelTier: policy.tier,
    modelName: policy.model,
    estimatedCostUsd,
  };
}
