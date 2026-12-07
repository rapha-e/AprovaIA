import { createClient } from "@/lib/supabase/server";
import { AI_TASK_SCHEMAS } from "@/lib/ai-schemas";
import type { AITaskType, ModelTier } from "@/types/database";

export interface RoutePolicy {
  tier: Exclude<ModelTier, "MANUAL_GOOGLE_AI_PRO">;
  model: string;
  fallbackModels: string[];
  maxOutputTokens: number;
  temperature: number;
  inputCostPer1MUsd: number;
  outputCostPer1MUsd: number;
  description: string;
}

export interface InlineFilePart {
  mimeType: string;
  dataBase64: string;
}

function getTierModels() {
  return {
    TIER_1_FAST:
      process.env.GEMINI_MODEL_TIER_1?.trim() || "gemini-3.5-flash-lite",
    TIER_2_REASONING:
      process.env.GEMINI_MODEL_TIER_2?.trim() || "gemini-2.5-pro",
    TIER_3_CRITICAL:
      process.env.GEMINI_MODEL_TIER_3?.trim() || "gemini-2.5-pro",
  };
}

export function getRoutePolicy(taskType: AITaskType): RoutePolicy {
  const models = getTierModels();

  switch (taskType) {
    case "PARSE_SYLLABUS":
    case "MAP_COURSE":
    case "GENERATE_DRILL":
    case "GENERATE_MIND_MAP":
    case "GENERATE_STORY_CLIP":
    case "GENERATE_AUDIO_SUMMARY":
    case "EVALUATE_ORAL_ANSWER":
    case "EXTRACT_ERROR_RULE":
      return {
        tier: "TIER_1_FAST",
        model: models.TIER_1_FAST,
        fallbackModels: ["gemini-3.5-flash-lite", "gemini-2.5-flash"],
        maxOutputTokens:
          taskType === "PARSE_SYLLABUS" || taskType === "MAP_COURSE"
            ? 8192
            : 4096,
        temperature: 0.25,
        inputCostPer1MUsd: 0.1,
        outputCostPer1MUsd: 0.4,
        description: "Alta velocidade e custo mínimo com JSON estrito.",
      };

    case "EXTRACT_BANCA_DNA":
    case "HACKER_BANCA":
    case "SIMULADO_AUTOPSY":
    case "REBALANCE_WEEK":
      return {
        tier: "TIER_2_REASONING",
        model: models.TIER_2_REASONING,
        fallbackModels: ["gemini-2.5-flash", "gemini-3.5-flash-lite"],
        maxOutputTokens: taskType === "HACKER_BANCA" ? 8192 : 4096,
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
        fallbackModels: ["gemini-2.5-flash", "gemini-3.5-flash-lite"],
        maxOutputTokens: 4096,
        temperature: 0.25,
        inputCostPer1MUsd: 1.25,
        outputCostPer1MUsd: 5.0,
        description: "Avaliação crítica com espelho e casos interdisciplinares.",
      };
  }
}

export function getExecutionMode(): "manual_google_ai_pro" | "gemini_api" {
  const mode = process.env.AI_EXECUTION_MODE?.trim();
  if (mode === "gemini_api" && process.env.GEMINI_API_KEY?.trim()) {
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

async function enforceAiRateLimit(userId: string) {
  const maxPerMinute = Number(process.env.AI_RATE_LIMIT_PER_MINUTE ?? 12);
  const maxPerDay = Number(process.env.AI_RATE_LIMIT_PER_DAY ?? 80);

  try {
    const supabase = await createClient();
    if (!supabase) return;

    const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [{ count: minuteCount }, { count: dayCount }] = await Promise.all([
      supabase
        .from("ai_usage_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("cache_hit", false)
        .neq("model_tier", "MANUAL_GOOGLE_AI_PRO")
        .gte("created_at", oneMinuteAgo),
      supabase
        .from("ai_usage_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("cache_hit", false)
        .neq("model_tier", "MANUAL_GOOGLE_AI_PRO")
        .gte("created_at", startOfDay.toISOString()),
    ]);

    if ((minuteCount ?? 0) >= maxPerMinute) {
      throw new Error(
        `Limite temporário de segurança atingido (${maxPerMinute} chamadas de IA/minuto). Aguarde alguns segundos.`
      );
    }

    if ((dayCount ?? 0) >= maxPerDay) {
      throw new Error(
        `Cota diária de segurança atingida (${maxPerDay} gerações de IA hoje). Os itens já salvos em cache continuam disponíveis com custo zero.`
      );
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes("Limite temporário") ||
        err.message.includes("Cota diária"))
    ) {
      throw err;
    }
    // Falha de rede/telemetria não deve derrubar o app
  }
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

async function callGeminiWithFallback(params: {
  apiKey: string;
  candidateModels: string[];
  prompt: string;
  inlineFile?: InlineFilePart;
  temperature: number;
  maxOutputTokens: number;
}) {
  const uniqueModels = Array.from(new Set(params.candidateModels));
  let lastErrorText = "";
  let lastStatus = 500;

  const parts: Record<string, unknown>[] = [{ text: params.prompt }];
  if (params.inlineFile) {
    parts.push({
      inlineData: {
        mimeType: params.inlineFile.mimeType,
        data: params.inlineFile.dataBase64,
      },
    });
  }

  for (const model of uniqueModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: params.temperature,
          maxOutputTokens: params.maxOutputTokens,
          responseMimeType: "application/json",
        },
      }),
    });

    if (response.ok) {
      const payload = await response.json();
      return { payload, usedModel: model };
    }

    lastStatus = response.status;
    lastErrorText = await response.text();

    // Se o modelo foi descontinuado/404, tenta o próximo da fila de fallback
    if (response.status === 404) {
      continue;
    }

    throw new Error(`Erro na Gemini API (${response.status}): ${lastErrorText}`);
  }

  throw new Error(
    `Erro na Gemini API (${lastStatus}) em todos os modelos candidatos (${uniqueModels.join(", ")}): ${lastErrorText}`
  );
}

export interface ExecuteAiTaskParams<T> {
  taskType: AITaskType;
  userId: string;
  planId?: string | null;
  prompt: string;
  inlineFile?: InlineFilePart;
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
 * 3) Chamada programática Gemini API com Roteamento Inteligente + Fallback Anti-404 + PDF nativo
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

  // 4. Chamada programática via Gemini Developer API com Rate Limit + fallback automático
  await enforceAiRateLimit(params.userId);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY não configurada para o modo gemini_api.");
  }

  const { payload, usedModel } = await callGeminiWithFallback({
    apiKey,
    candidateModels: [policy.model, ...policy.fallbackModels],
    prompt: params.prompt,
    inlineFile: params.inlineFile,
    temperature: policy.temperature,
    maxOutputTokens: policy.maxOutputTokens,
  });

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
    modelName: usedModel,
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
    modelName: usedModel,
    estimatedCostUsd,
  };
}
