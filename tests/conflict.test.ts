import { describe, it, expect } from "bun:test";
import { parseExistingIcs, detectConflicts, detectAllConflicts, findNextFreeSlot, findTimeboxSlot, normalizeEventTitle } from "../src/utils/conflict";
import { CalendarEvent } from "../src/types";

const SAMPLE_ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "SUMMARY:Morning Standup\\, Engineering",
  "DTSTART:20261207T090000Z",
  "DTEND:20261207T093000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:Design Review",
  "DTSTART:20261207T093000Z",
  "DTEND:20261207T103000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:Company Holiday",
  "DTSTART;VALUE=DATE:20261225",
  "DTEND;VALUE=DATE:20261226",
  "END:VEVENT",
  "END:VCALENDAR"
].join("\r\n");

describe("Client-Side Schedule Conflict Engine Verification", () => {
  it("parses VEVENT blocks with UTC and VALUE=DATE timestamps", () => {
    const parsed = parseExistingIcs(SAMPLE_ICS);

    expect(parsed.length).toBe(3);
    expect(parsed[0].summary).toBe("Morning Standup, Engineering");
    expect(parsed[0].start.toISOString()).toBe("2026-12-07T09:00:00.000Z");
    expect(parsed[0].end.toISOString()).toBe("2026-12-07T09:30:00.000Z");

    expect(parsed[2].summary).toBe("Company Holiday");
    expect(parsed[2].start.toISOString()).toBe("2026-12-25T00:00:00.000Z");
    expect(parsed[2].end.toISOString()).toBe("2026-12-26T00:00:00.000Z");
  });

  it("detects overlapping events accurately", () => {
    const existing = parseExistingIcs(SAMPLE_ICS);

    const newEvents: CalendarEvent[] = [
      {
        id: "evt-conflict",
        title: "Client Sync",
        startIso: "2026-12-07T09:15:00.000Z",
        endIso: "2026-12-07T09:45:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting"
      },
      {
        id: "evt-clear",
        title: "Afternoon Deep Work",
        startIso: "2026-12-07T14:00:00.000Z",
        endIso: "2026-12-07T14:30:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "event"
      }
    ];

    const conflicts = detectConflicts(newEvents, existing);

    expect(conflicts["evt-conflict"]).toBeDefined();
    expect(conflicts["evt-conflict"].length).toBe(2);
    expect(conflicts["evt-conflict"][0].summary).toBe("Morning Standup, Engineering");
    expect(conflicts["evt-conflict"][1].summary).toBe("Design Review");
    expect(conflicts["evt-clear"]).toBeUndefined();
  });

  it("finds the nearest next free slot within working hours", () => {
    const existing = parseExistingIcs(SAMPLE_ICS);

    const conflictingEvent: CalendarEvent = {
      id: "evt-1",
      title: "1:1 Sync",
      startIso: "2026-12-07T09:00:00.000Z",
      endIso: "2026-12-07T09:30:00.000Z",
      isAllDay: false,
      durationMinutes: 30,
      type: "meeting"
    };

    const nextSlot = findNextFreeSlot(conflictingEvent, existing);

    expect(nextSlot).not.toBeNull();
    // 09:00-10:30 is occupied by Standup + Design Review, so 10:30-11:00 is the next free slot
    expect(nextSlot!.startIso).toBe("2026-12-07T10:30:00.000Z");
    expect(nextSlot!.endIso).toBe("2026-12-07T11:00:00.000Z");
  });

  it("auto-detects internal overlaps and local history overlaps while ignoring active history entry", () => {
    const currentEvents: CalendarEvent[] = [
      {
        id: "cur-1",
        title: "Team Sync",
        startIso: "2026-12-08T10:00:00.000Z",
        endIso: "2026-12-08T11:00:00.000Z",
        isAllDay: false,
        durationMinutes: 60,
        type: "meeting"
      },
      {
        id: "cur-2",
        title: "Design Review",
        startIso: "2026-12-08T10:30:00.000Z",
        endIso: "2026-12-08T11:30:00.000Z",
        isAllDay: false,
        durationMinutes: 60,
        type: "meeting"
      },
      {
        id: "cur-3",
        title: "Vendor Call",
        startIso: "2026-12-08T14:00:00.000Z",
        endIso: "2026-12-08T14:30:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting"
      }
    ];

    const historyEntries = [
      {
        id: "hist-active",
        events: currentEvents
      },
      {
        id: "hist-older",
        events: [
          {
            id: "old-1",
            title: "Client Call",
            startIso: "2026-12-08T14:15:00.000Z",
            endIso: "2026-12-08T15:00:00.000Z",
            isAllDay: false,
            durationMinutes: 45,
            type: "meeting" as const
          }
        ]
      }
    ];

    const result = detectAllConflicts(currentEvents, {
      historyEntries,
      activeHistoryId: "hist-active"
    });

    // Internal overlap between cur-1 and cur-2
    expect(result.conflicts["cur-1"]).toHaveLength(1);
    expect(result.conflicts["cur-1"][0].summary).toBe("Design Review");
    expect(result.conflicts["cur-1"][0].source).toBe("internal");

    expect(result.conflicts["cur-2"]).toHaveLength(1);
    expect(result.conflicts["cur-2"][0].summary).toBe("Team Sync");
    expect(result.conflicts["cur-2"][0].source).toBe("internal");

    // Local history overlap on cur-3 (hist-active is ignored, hist-older triggers conflict)
    expect(result.conflicts["cur-3"]).toHaveLength(1);
    expect(result.conflicts["cur-3"][0].summary).toBe("Client Call");
    expect(result.conflicts["cur-3"][0].source).toBe("history");
    expect(result.totalConflicts).toBe(3);
  });

  it("deduplicates identical local history events and sorts conflicts by priority (External -> Same Note -> Local History)", () => {
    const currentEvents: CalendarEvent[] = [
      {
        id: "evt-main",
        title: "Architecture Sync",
        startIso: "2026-12-09T10:00:00.000Z",
        endIso: "2026-12-09T11:00:00.000Z",
        isAllDay: false,
        durationMinutes: 60,
        type: "meeting"
      },
      {
        id: "evt-peer",
        title: "Design Huddle",
        startIso: "2026-12-09T10:15:00.000Z",
        endIso: "2026-12-09T10:45:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting"
      }
    ];

    const historyEntries = [
      {
        id: "h1",
        events: [
          {
            id: "old-a",
            title: "  Client Call ",
            startIso: "2026-12-09T10:00:00.000Z",
            endIso: "2026-12-09T10:30:00.000Z",
            isAllDay: false,
            durationMinutes: 30,
            type: "meeting" as const
          }
        ]
      },
      {
        id: "h2",
        events: [
          {
            id: "old-b",
            title: "client call",
            startIso: "2026-12-09T10:00:00.000Z",
            endIso: "2026-12-09T10:30:00.000Z",
            isAllDay: false,
            durationMinutes: 30,
            type: "meeting" as const
          }
        ]
      }
    ];

    const externalEvents = [
      {
        summary: "Company All-Hands",
        start: new Date("2026-12-09T10:00:00.000Z"),
        end: new Date("2026-12-09T11:00:00.000Z"),
        source: "external" as const
      }
    ];

    const result = detectAllConflicts(currentEvents, {
      historyEntries,
      externalEvents
    });

    // evt-main overlaps with: External (Company All-Hands), Same Note (Design Huddle), and deduplicated Local History (Client Call)
    expect(result.conflicts["evt-main"]).toHaveLength(3);
    expect(result.conflicts["evt-main"].map(c => c.source)).toEqual([
      "external",
      "internal",
      "history"
    ]);
    expect(result.conflicts["evt-main"][0].summary).toBe("Company All-Hands");
    expect(result.conflicts["evt-main"][1].summary).toBe("Design Huddle");
    expect(result.conflicts["evt-main"][2].summary.trim()).toBe("Client Call");

    // evt-peer also overlaps with: External, Same Note (Architecture Sync), and deduplicated Local History
    expect(result.conflicts["evt-peer"]).toHaveLength(3);
    expect(result.totalConflicts).toBe(6);
  });

  it("ignores self-matched external calendar events (including [Deadline] prefix) while still flagging different-title overlaps", () => {
    expect(normalizeEventTitle("[Deadline]  Submit   Q4 Report ")).toBe("submit q4 report");

    const currentEvents: CalendarEvent[] = [
      {
        id: "evt-self",
        title: "[Deadline] Submit Q4 Report",
        startIso: "2026-12-10T10:00:00.000Z",
        endIso: "2026-12-10T10:30:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "deadline"
      },
      {
        id: "evt-real-conflict",
        title: "Sprint Planning",
        startIso: "2026-12-10T14:00:00.000Z",
        endIso: "2026-12-10T15:00:00.000Z",
        isAllDay: false,
        durationMinutes: 60,
        type: "meeting"
      }
    ];

    const externalEvents = [
      {
        // Same event already synced to external calendar (without [Deadline] prefix and +15s rounding)
        summary: "submit q4 report",
        start: new Date("2026-12-10T10:00:15.000Z"),
        end: new Date("2026-12-10T10:30:00.000Z"),
        source: "external" as const
      },
      {
        // Different title at the same time as Sprint Planning -> real conflict
        summary: "Executive Townhall",
        start: new Date("2026-12-10T14:00:00.000Z"),
        end: new Date("2026-12-10T15:00:00.000Z"),
        source: "external" as const
      }
    ];

    const result = detectAllConflicts(currentEvents, { externalEvents });

    expect(result.syncedExternalEventIds.has("evt-self")).toBe(true);
    expect(result.conflicts["evt-self"]).toBeUndefined();

    expect(result.syncedExternalEventIds.has("evt-real-conflict")).toBe(false);
    expect(result.conflicts["evt-real-conflict"]).toHaveLength(1);
    expect(result.conflicts["evt-real-conflict"][0].summary).toBe("Executive Townhall");
    expect(result.conflicts["evt-real-conflict"][0].source).toBe("external");
    expect(result.totalConflicts).toBe(1);
  });

  it("finds a 30-minute timebox focus slot during working hours skipping busy intervals", () => {
    // Anchor at Monday 2026-12-07 09:15 local -> next top of hour is 10:00
    const anchor = new Date(2026, 11, 7, 9, 15, 0, 0);
    const busyStart = new Date(2026, 11, 7, 10, 0, 0, 0);
    const busyEnd = new Date(2026, 11, 7, 11, 0, 0, 0);

    const slot = findTimeboxSlot(
      [{ summary: "Morning Block", start: busyStart, end: busyEnd, source: "external" }],
      anchor,
      30
    );

    expect(slot).not.toBeNull();
    const slotStart = new Date(slot!.startIso);
    const slotEnd = new Date(slot!.endIso);
    expect(slotStart.getHours()).toBe(11);
    expect(slotStart.getMinutes()).toBe(0);
    expect(slotEnd.getTime() - slotStart.getTime()).toBe(30 * 60 * 1000);
  });
});
