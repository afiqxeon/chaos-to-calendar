import { describe, it, expect, beforeEach } from "bun:test";
import {
  clearHistory,
  deleteHistoryEntry,
  deriveHistoryTitle,
  HISTORY_STORAGE_KEY,
  loadHistory,
  MAX_HISTORY_ITEMS,
  saveHistoryEntry
} from "../src/lib/history";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    }
  };
}

describe("Local Extraction History Verification", () => {
  beforeEach(() => {
    (globalThis as any).localStorage = createMemoryStorage();
  });

  it("derives a concise title from the first non-empty note line", () => {
    const title = deriveHistoryTitle("\n  - Fix login bug by tomorrow 2 PM\nMore details", {
      tasks: [],
      events: []
    });
    expect(title).toBe("Fix login bug by tomorrow 2 PM");
  });

  it("saves entries FIFO up to MAX_HISTORY_ITEMS (10) in localStorage", () => {
    for (let i = 1; i <= 12; i++) {
      saveHistoryEntry({
        notes: `Note item #${i}`,
        result: { tasks: [], events: [] },
        mode: i % 2 === 0 ? "ai" : "offline",
        piiCount: i % 3
      });
    }

    const loaded = loadHistory();
    expect(loaded.length).toBe(MAX_HISTORY_ITEMS);
    expect(loaded[0].title).toBe("Note item #12");
    expect(loaded[9].title).toBe("Note item #3");

    const raw = (globalThis as any).localStorage.getItem(HISTORY_STORAGE_KEY);
    expect(raw).toBeTruthy();
  });

  it("deletes individual entries and clears all history", () => {
    const first = saveHistoryEntry({
      notes: "First note",
      result: { tasks: [], events: [] },
      mode: "offline",
      piiCount: 0
    });
    const second = saveHistoryEntry({
      notes: "Second note",
      result: { tasks: [], events: [] },
      mode: "ai",
      piiCount: 2
    });

    expect(second.length).toBe(2);
    const afterDelete = deleteHistoryEntry(first[0].id);
    expect(afterDelete.length).toBe(1);
    expect(afterDelete[0].notes).toBe("Second note");

    const afterClear = clearHistory();
    expect(afterClear).toEqual([]);
    expect(loadHistory()).toEqual([]);
  });
});
