import { describe, it, expect, beforeEach } from "bun:test";
import {
  clearHistory,
  deleteHistoryEntry,
  deriveHistoryTitle,
  HISTORY_STORAGE_KEY,
  loadHistory,
  MAX_HISTORY_ITEMS,
  saveHistoryEntry,
  updateHistoryEntry,
  updateHistoryResult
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

  it("persists updated event times via updateHistoryResult in localStorage", () => {
    const saved = saveHistoryEntry({
      notes: "Team sync tomorrow 9 AM",
      result: {
        tasks: [],
        events: [
          {
            id: "evt-1",
            title: "Team Sync",
            startIso: "2026-12-08T09:00:00.000Z",
            endIso: "2026-12-08T09:30:00.000Z",
            isAllDay: false,
            durationMinutes: 30,
            type: "meeting"
          }
        ]
      },
      mode: "offline",
      piiCount: 0
    });

    const entryId = saved[0].id;
    const originalCreatedAt = saved[0].createdAt;
    const updated = updateHistoryResult(entryId, {
      tasks: [],
      events: [
        {
          id: "evt-1",
          title: "Team Sync (Rescheduled)",
          startIso: "2026-12-08T11:00:00.000Z",
          endIso: "2026-12-08T11:30:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting"
        }
      ]
    });

    expect(updated[0].result.events[0].startIso).toBe("2026-12-08T11:00:00.000Z");
    expect(updated[0].createdAt).toBe(originalCreatedAt);
    expect(updated[0].updatedAt).toBeDefined();
    expect(isNaN(Date.parse(updated[0].updatedAt!))).toBe(false);

    const reloaded = loadHistory();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].createdAt).toBe(originalCreatedAt);
    expect(reloaded[0].updatedAt).toBe(updated[0].updatedAt);
    expect(reloaded[0].result.events[0].title).toBe("Team Sync (Rescheduled)");
    expect(reloaded[0].result.events[0].startIso).toBe("2026-12-08T11:00:00.000Z");
    expect(reloaded[0].result.events[0].endIso).toBe("2026-12-08T11:30:00.000Z");
  });

  it("updates an existing offline entry to AI mode via updateHistoryEntry without duplicating entries", () => {
    const first = saveHistoryEntry({
      notes: "Older note",
      result: { tasks: [], events: [] },
      mode: "offline",
      piiCount: 0
    });
    const second = saveHistoryEntry({
      notes: "Retryable note with alex@acme.test",
      result: { tasks: [], events: [] },
      mode: "offline",
      piiCount: 0
    });
    expect(second).toHaveLength(2);

    const retryTargetId = second[0].id;
    const olderId = first[0].id;

    // Update the older entry and move to top
    const updated = updateHistoryEntry(
      olderId,
      {
        mode: "ai",
        provider: "gemini",
        piiCount: 2,
        result: {
          tasks: [
            {
              id: "t-ai-1",
              title: "Follow up with alex@acme.test",
              priority: "High"
            }
          ],
          events: []
        }
      },
      true
    );

    expect(updated).toHaveLength(2);
    expect(updated[0].id).toBe(olderId);
    expect(updated[0].mode).toBe("ai");
    expect(updated[0].provider).toBe("gemini");
    expect(updated[0].piiCount).toBe(2);
    expect(updated[0].result.tasks).toHaveLength(1);
    expect(updated[0].updatedAt).toBeDefined();
    expect(updated[1].id).toBe(retryTargetId);
  });

  it("persists and clears lastExportAction independently of external sync status", () => {
    const saved = saveHistoryEntry({
      notes: "Client call tomorrow 3 PM",
      result: {
        tasks: [],
        events: [
          {
            id: "evt-exp",
            title: "Client Call",
            startIso: "2026-12-10T15:00:00.000Z",
            endIso: "2026-12-10T15:30:00.000Z",
            isAllDay: false,
            durationMinutes: 30,
            type: "meeting"
          }
        ]
      },
      mode: "offline",
      piiCount: 0
    });

    const entryId = saved[0].id;

    // Set lastExportAction to 'google'
    const afterGoogle = updateHistoryEntry(entryId, {
      result: {
        tasks: [],
        events: [{ ...saved[0].result.events[0], lastExportAction: "google" }]
      }
    });
    expect(afterGoogle[0].result.events[0].lastExportAction).toBe("google");

    // Clear status (reset lastExportAction to undefined)
    const afterClearStatus = updateHistoryEntry(entryId, {
      result: {
        tasks: [],
        events: [{ ...afterGoogle[0].result.events[0], lastExportAction: undefined }]
      }
    });
    expect(afterClearStatus[0].result.events[0].lastExportAction).toBeUndefined();
  });
});
