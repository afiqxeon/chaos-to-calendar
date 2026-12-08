export type LlmProviderName = "gemini" | "openai" | "anthropic";
export type LlmProviderMode = "auto" | LlmProviderName;
export type AppMode = "demo" | "production";
export type SupportedImageMimeType = "image/png" | "image/jpeg" | "image/webp";
export type LlmFailureReason = "OVERLOADED" | "RATE_LIMIT" | "TIMEOUT" | "AUTH_ERROR" | "ERROR";

export function getAppMode(): AppMode {
  return (process.env.APP_MODE || "").toLowerCase() === "demo" ? "demo" : "production";
}

export class LlmProviderError extends Error {
  readonly status?: number;
  readonly reason: LlmFailureReason;
  readonly provider: LlmProviderName;
  readonly retryable: boolean;

  constructor(
    message: string,
    options: {
      provider: LlmProviderName;
      reason: LlmFailureReason;
      status?: number;
      retryable: boolean;
    }
  ) {
    super(message);
    this.name = "LlmProviderError";
    this.provider = options.provider;
    this.reason = options.reason;
    this.status = options.status;
    this.retryable = options.retryable;
  }
}

export interface LlmAdapterInput {
  systemPrompt: string;
  notes: string;
  imageBase64?: string;
  imageMimeType?: SupportedImageMimeType;
}

export interface LlmProviderAdapter {
  readonly provider: LlmProviderName;
  generateJson(input: LlmAdapterInput): Promise<string>;
}

const LLM_TIMEOUT_MS = 18000;

function classifyHttpStatus(status: number): { reason: LlmFailureReason; retryable: boolean } {
  if (status === 503) return { reason: "OVERLOADED", retryable: true };
  if (status === 429) return { reason: "RATE_LIMIT", retryable: true };
  if (status === 504) return { reason: "TIMEOUT", retryable: true };
  if (status === 401 || status === 403) return { reason: "AUTH_ERROR", retryable: false };
  return { reason: "ERROR", retryable: status >= 500 };
}

async function fetchProviderJson(
  provider: LlmProviderName,
  url: string,
  init: RequestInit
): Promise<any> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS)
    });
  } catch (err: any) {
    const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    throw new LlmProviderError(
      isTimeout ? `${provider} request timed out after ${LLM_TIMEOUT_MS / 1000}s` : String(err),
      {
        provider,
        reason: isTimeout ? "TIMEOUT" : "ERROR",
        status: isTimeout ? 504 : 502,
        retryable: true
      }
    );
  }

  if (!response.ok) {
    const { reason, retryable } = classifyHttpStatus(response.status);
    const errBody = await response.json().catch(() => null);
    const detail = errBody?.error?.message || errBody?.message || "";
    const providerLabel =
      provider === "gemini" ? "Gemini" : provider === "openai" ? "OpenAI" : "Anthropic";
    const message = detail
      ? `${providerLabel} (${response.status}): ${detail}`
      : `${providerLabel} API error (${response.status})`;

    throw new LlmProviderError(message, {
      provider,
      reason,
      status: response.status,
      retryable
    });
  }

  return response.json();
}

function isUsableKey(key: string | undefined): key is string {
  return Boolean(key && key.trim().length > 0 && !key.includes("inactive"));
}

function buildMultimodalTextPrompt(notes: string): string {
  return notes
    ? `Extract all action items, tasks, and calendar schedules/events from this whiteboard photo or chat screenshot, and combine them with the following notes:\n\n${notes}`
    : "Extract all action items, tasks, and calendar schedules/events visible in this whiteboard photo or chat screenshot.";
}

export function createGeminiAdapter(apiKey: string, model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"): LlmProviderAdapter {
  const cleanModel = (model || "gemini-3.5-flash-lite").replace(/^models\//, "").trim();
  return {
    provider: "gemini",
    async generateJson({ systemPrompt, notes, imageBase64, imageMimeType }) {
      const hasImage = Boolean(imageBase64 && imageMimeType);
      const parts: Array<Record<string, unknown>> = [];

      if (hasImage) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64
          }
        });
      }

      parts.push({
        text: hasImage ? buildMultimodalTextPrompt(notes) : notes
      });

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const data = await fetchProviderJson("gemini", endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }]
          },
          contents: [
            {
              role: "user",
              parts
            }
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 2048,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                tasks: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      id: { type: "STRING" },
                      title: { type: "STRING" },
                      priority: { type: "STRING", enum: ["High", "Medium", "Low"] },
                      reasoning: {
                        type: "STRING",
                        nullable: true,
                        description:
                          "Ultra-short 6 to 12 word summary of why this task matters. Never exceed 80 characters."
                      },
                      dueAt: {
                        type: "STRING",
                        nullable: true,
                        description:
                          "ISO 8601 UTC timestamp if the task has an explicit deadline, otherwise null"
                      }
                    },
                    required: ["id", "title", "priority"]
                  }
                },
                events: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      id: { type: "STRING" },
                      title: { type: "STRING" },
                      startIso: { type: "STRING" },
                      endIso: { type: "STRING" },
                      isAllDay: { type: "BOOLEAN" },
                      durationMinutes: { type: "NUMBER" },
                      type: { type: "STRING", enum: ["meeting", "deadline", "event"] },
                      description: { type: "STRING", nullable: true },
                      location: { type: "STRING", nullable: true }
                    },
                    required: ["id", "title", "startIso", "endIso", "isAllDay", "durationMinutes", "type"]
                  }
                }
              },
              required: ["tasks", "events"]
            }
          }
        })
      });

      const candidateParts = data.candidates?.[0]?.content?.parts;
      if (Array.isArray(candidateParts)) {
        return candidateParts
          .filter((p: any) => !p?.thought && typeof p?.text === "string")
          .map((p: any) => p.text)
          .join("");
      }
      return "";
    }
  };
}

export function createOpenAiAdapter(
  apiKey: string,
  baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
  model = process.env.OPENAI_MODEL || "gpt-4o-mini"
): LlmProviderAdapter {
  return {
    provider: "openai",
    async generateJson({ systemPrompt, notes, imageBase64, imageMimeType }) {
      const hasImage = Boolean(imageBase64 && imageMimeType);
      const userContent = hasImage
        ? [
            {
              type: "image_url",
              image_url: {
                url: `data:${imageMimeType};base64,${imageBase64}`
              }
            },
            {
              type: "text",
              text: buildMultimodalTextPrompt(notes)
            }
          ]
        : notes;

      const normalizedBase = baseUrl.replace(/\/+$/, "");
      const data = await fetchProviderJson("openai", `${normalizedBase}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 2048,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent }
          ]
        })
      });

      return data.choices?.[0]?.message?.content || "";
    }
  };
}

export function createAnthropicAdapter(
  apiKey: string,
  baseUrl = process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com",
  model = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022"
): LlmProviderAdapter {
  return {
    provider: "anthropic",
    async generateJson({ systemPrompt, notes, imageBase64, imageMimeType }) {
      const hasImage = Boolean(imageBase64 && imageMimeType);
      const userContent = hasImage
        ? [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: imageMimeType,
                data: imageBase64
              }
            },
            {
              type: "text",
              text: buildMultimodalTextPrompt(notes)
            }
          ]
        : notes;

      const normalizedBase = baseUrl.replace(/\/+$/, "");
      const data = await fetchProviderJson("anthropic", `${normalizedBase}/v1/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          Authorization: `Bearer ${apiKey}`,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 2048,
          system: systemPrompt,
          messages: [{ role: "user", content: userContent }]
        })
      });

      return data.content?.[0]?.text || "";
    }
  };
}

export function getDefaultModelForProvider(provider: LlmProviderName): string {
  if (provider === "gemini") return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (provider === "openai") return process.env.OPENAI_MODEL || "gpt-4o-mini";
  return process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022";
}

export function createAdapterForProvider(
  provider: LlmProviderName,
  apiKey: string,
  model?: string
): LlmProviderAdapter {
  const cleanKey = apiKey.trim();
  const cleanModel = model?.replace(/^models\//, "").trim() || undefined;
  if (provider === "gemini") {
    return createGeminiAdapter(cleanKey, cleanModel);
  }
  if (provider === "openai") {
    return createOpenAiAdapter(cleanKey, undefined, cleanModel);
  }
  return createAnthropicAdapter(cleanKey, undefined, cleanModel);
}

function pickRecommendedModel(provider: LlmProviderName, models: string[]): string {
  if (models.length === 0) {
    return getDefaultModelForProvider(provider);
  }
  if (provider === "gemini") {
    return (
      models.find(m => m === "gemini-3.5-flash-lite") ||
      models.find(m => m.includes("flash-lite")) ||
      models.find(m => m.includes("flash")) ||
      models[0]
    );
  }
  if (provider === "openai") {
    return (
      models.find(m => m === "gpt-4o-mini") ||
      models.find(m => m === "gpt-4.1-mini") ||
      models.find(m => m === "gpt-4o") ||
      models[0]
    );
  }
  return (
    models.find(m => m.includes("sonnet")) ||
    models[0]
  );
}

/**
 * Validates BYOK provider API key via the provider's /models endpoint
 * and returns filtered available models + an automatically selected recommended model.
 */
export async function testProviderConnection(
  provider: LlmProviderName,
  apiKey: string
): Promise<{ provider: LlmProviderName; models: string[]; recommendedModel: string }> {
  const models = await listAvailableModels(provider, apiKey.trim());
  const recommendedModel = pickRecommendedModel(provider, models);
  return { provider, models, recommendedModel };
}

/**
 * Resolves the active LLM provider adapter based on APP_MODE ("demo" | "production"):
 * - Always prioritizes BYOK header (x-llm-api-key) when provided.
 * - In "production" mode: ignores all .env server keys; returns null if no BYOK key is provided.
 * - In "demo" mode: falls back to .env server keys using LLM_PROVIDER ("auto" | "gemini" | "openai" | "anthropic").
 */
export function resolveLlmAdapter(
  overrideAnthropicKey?: string,
  byok?: { provider?: string; apiKey?: string; model?: string }
): LlmProviderAdapter | null {
  if (isUsableKey(byok?.apiKey)) {
    const rawProvider = byok?.provider?.toLowerCase();
    const provider: LlmProviderName =
      rawProvider === "gemini" || rawProvider === "openai" || rawProvider === "anthropic"
        ? rawProvider
        : "gemini";
    return createAdapterForProvider(provider, byok.apiKey, byok?.model);
  }

  if (getAppMode() === "production") {
    return null;
  }

  const mode = (process.env.LLM_PROVIDER || "auto").toLowerCase() as LlmProviderMode;
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  const anthropicKey = overrideAnthropicKey || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_API_KEY;

  if (mode === "gemini") {
    return isUsableKey(geminiKey) ? createGeminiAdapter(geminiKey.trim()) : null;
  }
  if (mode === "openai") {
    return isUsableKey(openaiKey) ? createOpenAiAdapter(openaiKey.trim()) : null;
  }
  if (mode === "anthropic") {
    return isUsableKey(anthropicKey) ? createAnthropicAdapter(anthropicKey.trim()) : null;
  }

  // Default: "auto" priority order
  if (isUsableKey(geminiKey)) {
    return createGeminiAdapter(geminiKey.trim());
  }
  if (isUsableKey(openaiKey)) {
    return createOpenAiAdapter(openaiKey.trim());
  }
  if (isUsableKey(anthropicKey)) {
    return createAnthropicAdapter(anthropicKey.trim());
  }

  return null;
}

const NON_CHAT_EXCLUDED_RE =
  /(gemma|learnlm|robotics|computer-use|deep-research|image-generation|image|audio|realtime|tts|whisper|embedding|aqa|imagen|veo|bison|gecko|dall-e|moderation|instruct|transcribe|search|thinking|codex)/i;
const EXPERIMENTAL_EXCLUDED_RE = /(preview|exp|nano|alpha|beta)/i;
const GEMINI_LEGACY_PREFIX_RE = /^gemini-(1\.0|1\.5|2\.0|2\.5)/i;
const OPENAI_LEGACY_PREFIX_RE = /^(gpt-3\.5|gpt-4-0|gpt-4-turbo|gpt-4-vision|gpt-4-32k|chatgpt-4o-latest)/i;
const ANTHROPIC_LEGACY_PREFIX_RE = /^(claude-2|claude-instant|claude-3-opus|claude-3-sonnet|claude-3-haiku)/i;
const OPENAI_INCLUDED_RE = /^(gpt-|o3|o4)/i;

function isLegacyModel(provider: LlmProviderName, id: string): boolean {
  if (provider === "gemini") return GEMINI_LEGACY_PREFIX_RE.test(id);
  if (provider === "openai") return OPENAI_LEGACY_PREFIX_RE.test(id);
  return ANTHROPIC_LEGACY_PREFIX_RE.test(id);
}

function dedupeSnapshotModels(models: string[]): string[] {
  const unique = Array.from(new Set(models));
  const set = new Set(unique);
  return unique.filter(id => {
    const baseAlias = id.replace(/-(00\d|\d{4}-\d{2}-\d{2}|\d{8}|latest)$/, "");
    return baseAlias === id || !set.has(baseAlias);
  });
}

function getModelSortWeight(provider: LlmProviderName, id: string): number {
  const lower = id.toLowerCase();
  if (provider === "gemini") {
    if (lower === "gemini-3.5-flash-lite") return 0;
    if (lower.startsWith("gemini-3") && lower.includes("flash-lite")) return 1;
    if (lower.includes("flash-lite")) return 2;
    if (lower.startsWith("gemini-3") && lower.includes("flash")) return 3;
    if (lower.includes("flash")) return 4;
    if (lower.includes("pro")) return 5;
    return 6;
  }
  if (provider === "openai") {
    if (lower === "gpt-4.1-mini") return 0;
    if (lower === "gpt-4o-mini") return 1;
    if (lower === "gpt-4.1") return 2;
    if (lower === "gpt-4o") return 3;
    return 4;
  }
  // Anthropic: prioritize newest generation (4 -> 3.7 -> 3.5) and sonnet/haiku
  let genRank = 3;
  if (/claude-(4|sonnet-4|haiku-4|opus-4)/i.test(lower)) genRank = 0;
  else if (lower.includes("3-7")) genRank = 1;
  else if (lower.includes("3-5")) genRank = 2;

  let familyRank = 3;
  if (lower.includes("sonnet")) familyRank = 0;
  else if (lower.includes("haiku")) familyRank = 1;
  else if (lower.includes("opus")) familyRank = 2;

  return genRank * 10 + familyRank;
}

function finalizeModelList(provider: LlmProviderName, candidates: string[]): string[] {
  const chatOnly = candidates.filter(id => id.length > 0 && !NON_CHAT_EXCLUDED_RE.test(id));
  const strict = chatOnly.filter(
    id => !EXPERIMENTAL_EXCLUDED_RE.test(id) && !isLegacyModel(provider, id)
  );
  // Safe fallback: if strict filter leaves nothing, keep chat models without legacy/preview filter
  const selected = strict.length > 0 ? strict : chatOnly;
  const deduped = dedupeSnapshotModels(selected);
  return deduped.sort((a, b) => {
    const diff = getModelSortWeight(provider, a) - getModelSortWeight(provider, b);
    return diff !== 0 ? diff : a.localeCompare(b);
  });
}

/**
 * Fetches and filters stable chat/multimodal models for a given provider.
 * Never logs the API key.
 */
export async function listAvailableModels(
  provider: LlmProviderName,
  apiKey: string
): Promise<string[]> {
  const cleanKey = apiKey.trim();

  if (provider === "gemini") {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`;
    const data = await fetchProviderJson("gemini", endpoint, { method: "GET" });
    const rawModels = Array.isArray(data?.models) ? data.models : [];
    const candidates = rawModels
      .filter(
        (m: any) =>
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          typeof m?.name === "string"
      )
      .map((m: any) => m.name.replace(/^models\//, ""))
      .filter((id: string) => id.startsWith("gemini-"));
    return finalizeModelList("gemini", candidates);
  }

  if (provider === "openai") {
    const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const data = await fetchProviderJson("openai", `${baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${cleanKey}`
      }
    });
    const rawModels = Array.isArray(data?.data) ? data.data : [];
    const candidates = rawModels
      .map((m: any) => (typeof m?.id === "string" ? m.id : ""))
      .filter((id: string) => OPENAI_INCLUDED_RE.test(id));
    return finalizeModelList("openai", candidates);
  }

  // Anthropic
  const baseUrl = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/+$/, "");
  const data = await fetchProviderJson("anthropic", `${baseUrl}/v1/models`, {
    method: "GET",
    headers: {
      "x-api-key": cleanKey,
      "anthropic-version": "2023-06-01"
    }
  });
  const rawModels = Array.isArray(data?.data) ? data.data : [];
  const candidates = rawModels
    .map((m: any) => (typeof m?.id === "string" ? m.id : ""))
    .filter((id: string) => id.startsWith("claude-"));
  return finalizeModelList("anthropic", candidates);
}
