export type AiProvider = "gemini" | "openai" | "anthropic";

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  model?: string;
}

export const AI_SETTINGS_STORAGE_KEY = "chaos_to_calendar_ai_settings";

export const DEFAULT_PROVIDER_MODELS: Record<AiProvider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-sonnet-20241022"
};

export function loadAiSettings(): AiSettings | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    if (
      (parsed.provider === "gemini" ||
        parsed.provider === "openai" ||
        parsed.provider === "anthropic") &&
      typeof parsed.apiKey === "string" &&
      parsed.apiKey.trim().length > 0
    ) {
      return {
        provider: parsed.provider,
        apiKey: parsed.apiKey.trim(),
        model: typeof parsed.model === "string" && parsed.model.trim() ? parsed.model.trim() : undefined
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAiSettings(settings: AiSettings): AiSettings {
  const normalized: AiSettings = {
    provider: settings.provider,
    apiKey: settings.apiKey.trim(),
    model: settings.model?.trim() || undefined
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function clearAiSettings(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(AI_SETTINGS_STORAGE_KEY);
  }
}
