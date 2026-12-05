import { describe, it, expect } from "bun:test";
import { parseExistingIcs, detectConflicts, findNextFreeSlot } from "../src/utils/conflict";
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
});
