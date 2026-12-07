export type AiProvider = "gemini" | "openai" | "anthropic";

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  model?: string;
}

export const AI_SETTINGS_STORAGE_KEY = "chaos_to_calendar_ai_settings";

export const DEFAULT_PROVIDER_MODELS: Record<AiProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-sonnet-20241022"
};

const LEGACY_GEMINI_MODEL_RE = /^gemini-(1\.0|1\.5|2\.0|2\.5)/i;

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
      let model = typeof parsed.model === "string" && parsed.model.trim() ? parsed.model.trim() : undefined;
      let migrated = false;

      if (parsed.provider === "gemini" && model && LEGACY_GEMINI_MODEL_RE.test(model)) {
        model = DEFAULT_PROVIDER_MODELS.gemini;
        migrated = true;
      }

      const freshSettings: AiSettings = {
        provider: parsed.provider,
        apiKey: parsed.apiKey.trim(),
        ...(model ? { model } : {})
      };

      if (migrated) {
        window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(freshSettings));
      }

      return freshSettings;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAiSettings(settings: AiSettings): AiSettings | null {
  const trimmedKey = settings.apiKey.trim();
  if (!trimmedKey) {
    clearAiSettings();
    return null;
  }

  const trimmedModel = settings.model?.trim();
  const freshSettings: AiSettings = {
    provider: settings.provider,
    apiKey: trimmedKey,
    ...(trimmedModel ? { model: trimmedModel } : {})
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(freshSettings));
  }
  return freshSettings;
}

export function clearAiSettings(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(AI_SETTINGS_STORAGE_KEY);
  }
}

export const ICAL_URL_STORAGE_KEY = "chaos_to_calendar_ical_url_v1";

export function loadIcalUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(ICAL_URL_STORAGE_KEY)?.trim() || "";
  } catch {
    return "";
  }
}

export function saveIcalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    clearIcalUrl();
    return "";
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(ICAL_URL_STORAGE_KEY, trimmed);
  }
  return trimmed;
}

export function clearIcalUrl(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(ICAL_URL_STORAGE_KEY);
  }
}
