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
    throw new LlmProviderError(`${provider} API error (${response.status})`, {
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

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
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
            responseMimeType: "application/json"
          }
        })
      });

      return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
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
          max_tokens: 1500,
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
  const cleanModel = model?.trim() || undefined;
  if (provider === "gemini") {
    return createGeminiAdapter(cleanKey, cleanModel);
  }
  if (provider === "openai") {
    return createOpenAiAdapter(cleanKey, undefined, cleanModel);
  }
  return createAnthropicAdapter(cleanKey, undefined, cleanModel);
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
