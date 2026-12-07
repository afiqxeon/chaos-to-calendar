import { ExtractionResponse } from "../types";

export const HISTORY_STORAGE_KEY = "chaos_to_calendar_history_v1";
export const MAX_HISTORY_ITEMS = 10;

export interface HistoryEntry {
  id: string;
  title: string;
  notes: string;
  result: ExtractionResponse;
  mode: "ai" | "offline";
  provider?: "gemini" | "openai" | "anthropic" | null;
  piiCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface SaveHistoryInput {
  title?: string;
  notes: string;
  result: ExtractionResponse;
  mode: "ai" | "offline";
  provider?: "gemini" | "openai" | "anthropic" | null;
  piiCount: number;
}

/**
 * Derives a short display title from the first non-empty line of notes or extracted result.
 */
export function deriveHistoryTitle(notes: string, result: ExtractionResponse): string {
  const firstLine = notes
    .split(/\r?\n/)
    .map(line => line.replace(/^[-*•\d.)\s]+/, "").trim())
    .find(Boolean);

  if (firstLine) {
    return firstLine.length > 64 ? `${firstLine.slice(0, 61)}...` : firstLine;
  }

  const fallback = result.events[0]?.title || result.tasks[0]?.title;
  if (fallback) {
    return fallback.length > 64 ? `${fallback.slice(0, 61)}...` : fallback;
  }

  return "Untitled Notes";
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return null;
}

/**
 * Loads extraction history from localStorage. Returns an empty array if unavailable or corrupt.
 */
export function loadHistory(): HistoryEntry[] {
  const storage = getStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryEntry =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.notes === "string" &&
        Boolean(item.result) &&
        Array.isArray(item.result.tasks) &&
        Array.isArray(item.result.events)
    );
  } catch {
    return [];
  }
}

function persistHistory(entries: HistoryEntry[]): HistoryEntry[] {
  const trimmed = entries.slice(0, MAX_HISTORY_ITEMS);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore quota exceeded errors
    }
  }
  return trimmed;
}

/**
 * Prepends a new extraction entry (FIFO capped at MAX_HISTORY_ITEMS = 10).
 * Never persists base64 image payloads to keep localStorage lightweight.
 */
export function saveHistoryEntry(input: SaveHistoryInput): HistoryEntry[] {
  const existing = loadHistory();
  const entry: HistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: input.title?.trim() || deriveHistoryTitle(input.notes, input.result),
    notes: input.notes,
    result: {
      tasks: input.result.tasks,
      events: input.result.events
    },
    mode: input.mode,
    provider: input.provider ?? null,
    piiCount: input.piiCount,
    createdAt: new Date().toISOString()
  };

  return persistHistory([entry, ...existing]);
}

export type HistoryEntryPatch = Partial<
  Pick<HistoryEntry, "result" | "mode" | "provider" | "piiCount" | "notes" | "title">
>;

/**
 * Updates fields on an existing history entry by id and records updatedAt.
 * Optionally moves the updated entry to the top of the list without creating a duplicate.
 */
export function updateHistoryEntry(
  id: string,
  patch: HistoryEntryPatch,
  moveToTop = false
): HistoryEntry[] {
  const existing = loadHistory();
  const targetIndex = existing.findIndex(entry => entry.id === id);
  if (targetIndex === -1) return existing;

  const target = existing[targetIndex];
  const updatedEntry: HistoryEntry = {
    ...target,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
    ...(patch.provider !== undefined ? { provider: patch.provider } : {}),
    ...(patch.piiCount !== undefined ? { piiCount: patch.piiCount } : {}),
    ...(patch.result !== undefined
      ? {
          result: {
            tasks: patch.result.tasks,
            events: patch.result.events
          }
        }
      : {}),
    updatedAt: new Date().toISOString()
  };

  const next = moveToTop
    ? [updatedEntry, ...existing.filter((_, idx) => idx !== targetIndex)]
    : existing.map((entry, idx) => (idx === targetIndex ? updatedEntry : entry));

  return persistHistory(next);
}

/**
 * Updates the extraction result (tasks & events) of an existing history entry by id.
 */
export function updateHistoryResult(
  id: string,
  updatedResult: ExtractionResponse
): HistoryEntry[] {
  return updateHistoryEntry(id, { result: updatedResult });
}

/**
 * Removes a single history entry by id and returns the updated list.
 */
export function deleteHistoryEntry(id: string): HistoryEntry[] {
  const next = loadHistory().filter(entry => entry.id !== id);
  return persistHistory(next);
}

/**
 * Clears all extraction history from localStorage.
 */
export function clearHistory(): HistoryEntry[] {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return [];
}
