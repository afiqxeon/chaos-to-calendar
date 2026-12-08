import { describe, it, expect } from "bun:test";
import {
  alignDateToMentionedWeekday,
  alignExtractionWeekdays,
  applyCompletenessSafeguard,
  applyDueAtFallback,
  extractWithRuleEngine,
  normalizeTimezoneOffsetGuard,
  sanitizeExtractionResult,
  sanitizeTaskReasoning
} from "../src/utils/extraction";
import { ExtractionResponseSchema } from "../src/types";
import { SAMPLE_PRESETS } from "../src/utils/samples";
import { restorePii } from "../src/utils/privacy";

describe("Action Items vs Calendar Events Separation Verification", () => {
  it("absorbs duplicate DEADLINE events into task.dueAt and removes duplicate meeting tasks", () => {
    const rawResult = {
      tasks: [
        {
          id: "t1",
          title: "Send SOW to client",
          priority: "High" as const,
          reasoning: "Client requested final contract"
        },
        {
          id: "t2",
          title: "Prepare slide deck",
          priority: "Medium" as const
        },
        {
          id: "t3",
          title: "Weekly Engineering Sync",
          priority: "Medium" as const
        }
      ],
      events: [
        {
          id: "e1",
          title: "[Deadline] Send SOW to client",
          startIso: "2026-12-11T16:30:00.000Z",
          endIso: "2026-12-11T17:00:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          type: "deadline" as const
        },
        {
          id: "e2",
          title: "Weekly Engineering Sync",
          startIso: "2026-12-14T10:00:00.000Z",
          endIso: "2026-12-14T10:30:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting" as const
        }
      ]
    };

    const sanitized = sanitizeExtractionResult(rawResult);

    expect(sanitized.tasks).toHaveLength(2);
    expect(sanitized.tasks[0].dueAt).toBe("2026-12-11T17:00:00.000Z");
    expect(sanitized.tasks[1].dueAt).toBeUndefined();

    // Only the real meeting should remain in events, and duplicate meeting task t3 is removed
    expect(sanitized.events).toHaveLength(1);
    expect(sanitized.events[0].id).toBe("e2");
    expect(sanitized.events[0].title).toBe("Weekly Engineering Sync");
  });

  it("places deadline deliverables only in tasks with dueAt and keeps meetings only in events", () => {
    const anchor = new Date("2026-12-08T09:00:00.000Z"); // Tuesday
    const notes = [
      "- Send SOW due Friday 5 PM",
      "- Fix auth bug by tomorrow 2 PM",
      "- Hold team sync Monday 10 AM"
    ].join("\n");

    const extracted = extractWithRuleEngine(notes, anchor, "UTC");

    expect(extracted.tasks).toHaveLength(2);
    expect(extracted.tasks[0].dueAt).toBe("2026-12-11T17:00:00.000Z");
    expect(extracted.tasks[1].dueAt).toBe("2026-12-09T14:00:00.000Z");

    // Only the Monday team sync should appear in calendar events (and NOT in tasks)
    expect(extracted.events).toHaveLength(1);
    expect(extracted.events[0].type).toBe("meeting");
    expect(extracted.events[0].title.toLowerCase()).toContain("team sync");
  });

  it("extracts Client & Sales Pipeline sample into exactly 2 tasks and 1 event with 0 duplicates", () => {
    const clientSales = SAMPLE_PRESETS.find(p => p.id === "client-sales")!;
    const anchor = new Date("2026-12-08T09:00:00.000Z"); // Tuesday

    const extracted = extractWithRuleEngine(clientSales.content, anchor, "UTC");

    expect(extracted.tasks).toHaveLength(2);
    expect(extracted.events).toHaveLength(1);
    expect(extracted.events[0].title.toLowerCase()).toContain("client discovery call");
    expect(extracted.tasks.some(t => t.title.toLowerCase().includes("discovery call"))).toBe(false);
    expect(extracted.tasks[0].dueAt).toBe("2026-12-11T17:00:00.000Z");
  });

  it("accepts nullable optional fields (dueAt: null, reasoning: null) from Gemini JSON output", () => {
    const parsed = ExtractionResponseSchema.safeParse({
      tasks: [
        {
          id: "t1",
          title: "Prepare pricing review",
          priority: "Medium",
          reasoning: null,
          dueAt: null
        }
      ],
      events: [
        {
          id: "e1",
          title: "Discovery Call",
          startIso: "2026-12-09T15:00:00.000Z",
          endIso: "2026-12-09T15:30:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting",
          description: null,
          location: null
        }
      ]
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.tasks[0].dueAt).toBeUndefined();
      expect(parsed.data.tasks[0].reasoning).toBeUndefined();
      expect(parsed.data.events[0].description).toBeUndefined();
      expect(parsed.data.events[0].location).toBeUndefined();
    }
  });

  it("sanitizes long or chain-of-thought reasoning into a single concise sentence <= 85 chars without ellipsis", () => {
    const leakyReasoning =
      "Critical contract deliverable before kickoff. Wait, let's check Anchor NOW is 2026-12-08T04:00:00Z, so Friday 5 PM converted to UTC is 2026-12-11T10:00:00Z. Let's check the timezone offset again.";

    const sanitized = sanitizeTaskReasoning(leakyReasoning);
    expect(sanitized).toBe("Critical contract deliverable before kickoff.");
    expect(sanitized!.length).toBeLessThanOrEqual(85);

    const longReasoning =
      "Ensure the finalized client agreement is reviewed by finance and legal operations teams before the kickoff call";
    const trimmed = sanitizeTaskReasoning(longReasoning);
    expect(trimmed!.length).toBeLessThanOrEqual(85);
    expect(trimmed!.endsWith("...")).toBe(false);
  });

  it("preserves valid dueAt ISO strings through schema validation, sanitization, and PII restore while normalizing 'null'", () => {
    const rawAiJson = {
      tasks: [
        {
          id: "t1",
          title: "Send SOW to [EMAIL_1]",
          priority: "High",
          reasoning: "Client requested final contract by end of week.",
          dueAt: "2026-12-11T17:00:00.000Z"
        },
        {
          id: "t2",
          title: "Prepare pricing review",
          priority: "Medium",
          reasoning: "null",
          dueAt: "null"
        }
      ],
      events: []
    };

    const validated = ExtractionResponseSchema.parse(rawAiJson);
    const sanitized = sanitizeExtractionResult(validated);
    const restored = restorePii(sanitized.tasks, { "[EMAIL_1]": "maya.chen@horizon-client.io" });

    expect(restored[0].title).toBe("Send SOW to maya.chen@horizon-client.io");
    expect(restored[0].dueAt).toBe("2026-12-11T17:00:00.000Z");
    expect(restored[1].dueAt).toBeUndefined();
    expect(restored[1].reasoning).toBeUndefined();
  });

  it("recovers explicit meeting events via Completeness Safeguard when AI returns 0 events", () => {
    const anchor = new Date("2026-12-08T09:00:00.000Z"); // Tuesday
    const notes = [
      "- Jump on client discovery call Wednesday 3 PM with maya.chen@horizon-client.io",
      "- Send finalized SOW due Friday 5 PM"
    ].join("\n");

    const aiResultWithZeroEvents = {
      tasks: [
        {
          id: "t1",
          title: "Jump on client discovery call Wednesday 3 PM with maya.chen@horizon-client.io",
          priority: "Medium" as const
        },
        {
          id: "t2",
          title: "Send finalized SOW",
          priority: "High" as const,
          dueAt: "2026-12-11T17:00:00.000Z"
        }
      ],
      events: []
    };

    const safeguarded = applyCompletenessSafeguard(aiResultWithZeroEvents, notes, anchor, "UTC");

    expect(safeguarded.events).toHaveLength(1);
    expect(safeguarded.events[0].type).toBe("meeting");
    expect(safeguarded.events[0].title.toLowerCase()).toContain("client discovery call");

    // Duplicate meeting task t1 is also removed by two-way deduplication
    expect(safeguarded.tasks).toHaveLength(1);
    expect(safeguarded.tasks[0].id).toBe("t2");
    expect(safeguarded.tasks[0].dueAt).toBe("2026-12-11T17:00:00.000Z");
  });

  it("corrects mislabeled UTC hours to local wall-clock time in Asia/Jakarta (3 PM -> 15:00 WIB, not 22:00 WIB)", () => {
    const notes = [
      "- Jump on client discovery call Wednesday 3 PM with maya.chen@horizon-client.io",
      "- Send finalized SOW due Friday 5 PM"
    ].join("\n");

    // Simulate LLM mistakenly returning 15:00Z and 17:00Z instead of converting from Asia/Jakarta (+07:00)
    const llmMislabeled = {
      tasks: [
        {
          id: "t1",
          title: "Send finalized SOW",
          priority: "High" as const,
          dueAt: "2026-12-11T17:00:00.000Z"
        }
      ],
      events: [
        {
          id: "e1",
          title: "Client Discovery Call",
          startIso: "2026-12-09T15:00:00.000Z",
          endIso: "2026-12-09T15:30:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting" as const
        }
      ]
    };

    const fixed = normalizeTimezoneOffsetGuard(llmMislabeled, notes, "Asia/Jakarta");

    // 15:00 Asia/Jakarta = 08:00 UTC (NOT 15:00 UTC / 22:00 WIB)
    expect(fixed.events[0].startIso).toBe("2026-12-09T08:00:00.000Z");
    expect(fixed.events[0].endIso).toBe("2026-12-09T08:30:00.000Z");

    // 17:00 Asia/Jakarta = 10:00 UTC
    expect(fixed.tasks[0].dueAt).toBe("2026-12-11T10:00:00.000Z");

    const jakartaHour = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      hour12: false
    }).format(new Date(fixed.events[0].startIso));
    expect(jakartaHour).toBe("15");
  });

  it("populates missing task.dueAt via deterministic fallback for 'due Friday 5 PM'", () => {
    const anchor = new Date("2026-12-08T02:00:00.000Z"); // Tuesday 09:00 WIB
    const notes = "- Send finalized SOW due Friday 5 PM";

    const aiWithoutDueAt = {
      tasks: [
        {
          id: "t1",
          title: "Send finalized SOW",
          priority: "High" as const
        }
      ],
      events: []
    };

    const enriched = applyDueAtFallback(aiWithoutDueAt, notes, anchor, "Asia/Jakarta");

    expect(enriched.tasks[0].dueAt).toBe("2026-12-11T10:00:00.000Z");
  });

  it("recovers omitted non-deadline tasks via Task Completeness Safeguard", () => {
    const anchor = new Date("2026-12-08T02:00:00.000Z"); // Tuesday 09:00 WIB
    const clientSales = SAMPLE_PRESETS.find(p => p.id === "client-sales")!;

    // Simulate AI missing the 3rd bullet ("Prepare internal pricing review and follow up with legal ops before kickoff")
    const aiMissingTask = {
      tasks: [
        {
          id: "t1",
          title: "Send finalized SOW and MSA contract to maya.chen@horizon-client.io",
          priority: "High" as const,
          dueAt: "2026-12-11T10:00:00.000Z"
        }
      ],
      events: [
        {
          id: "e1",
          title: "Client discovery call",
          startIso: "2026-12-09T08:00:00.000Z",
          endIso: "2026-12-09T08:30:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting" as const
        }
      ]
    };

    const completed = applyCompletenessSafeguard(
      aiMissingTask,
      clientSales.content,
      anchor,
      "Asia/Jakarta"
    );

    expect(completed.events).toHaveLength(1);
    expect(completed.tasks).toHaveLength(2);
    expect(
      completed.tasks.some(t => t.title.toLowerCase().includes("pricing review"))
    ).toBe(true);
  });

  it("aligns wrong-day AI output to mentioned weekday while preserving time/duration and skipping explicit dates", () => {
    // Anchor: Tuesday 2026-12-08 09:00 WIB (02:00Z)
    const anchor = new Date("2026-12-08T02:00:00.000Z");

    // Case 1: AI returned Thursday 2026-12-10T15:00:00+07:00 instead of Wednesday 2026-12-09
    const aligned = alignDateToMentionedWeekday(
      "2026-12-10T15:00:00+07:00",
      "Client discovery call Wednesday 3 PM",
      anchor,
      "Asia/Jakarta"
    );
    expect(aligned).toBe("2026-12-09T08:00:00.000Z"); // 2026-12-09T15:00:00+07:00

    // Verify full event duration (30m) is preserved via alignExtractionWeekdays
    const result = alignExtractionWeekdays(
      {
        tasks: [],
        events: [
          {
            id: "e1",
            title: "Client discovery call",
            startIso: "2026-12-10T15:00:00+07:00",
            endIso: "2026-12-10T15:30:00+07:00",
            isAllDay: false,
            durationMinutes: 30,
            type: "meeting"
          }
        ]
      },
      "Client discovery call Wednesday 3 PM",
      anchor,
      "Asia/Jakarta"
    );
    expect(result.events[0].startIso).toBe("2026-12-09T08:00:00.000Z");
    expect(result.events[0].endIso).toBe("2026-12-09T08:30:00.000Z");

    // Case 2: Explicit numeric date ("Dec 15") must NOT be altered
    const explicitIso = "2026-12-15T08:00:00.000Z";
    const untouched = alignDateToMentionedWeekday(
      explicitIso,
      "Meeting on Dec 15 at 3 PM",
      anchor,
      "Asia/Jakarta"
    );
    expect(untouched).toBe(explicitIso);
  });
});
