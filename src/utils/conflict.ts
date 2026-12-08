import { CalendarEvent } from "../types";

export type ConflictSource = "internal" | "history" | "external";

export interface ParsedEvent {
  summary: string;
  start: Date;
  end: Date;
  source?: ConflictSource;
}

export interface ConflictInfo {
  summary: string;
  start: Date;
  end: Date;
  source?: ConflictSource;
}

function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function parseIcsDateValue(value: string): { date: Date; isDateOnly: boolean } | null {
  const trimmed = value.trim();

  // Format: YYYYMMDD (All-day DATE)
  const dateOnlyMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return {
      date: new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 0, 0, 0)),
      isDateOnly: true
    };
  }

  // Format: YYYYMMDDTHHMMSSZ (UTC)
  const utcMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (utcMatch) {
    const [, y, m, d, hh, mm, ss] = utcMatch;
    return {
      date: new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))),
      isDateOnly: false
    };
  }

  // Format: YYYYMMDDTHHMMSS (Floating / TZID local)
  const localMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (localMatch) {
    const [, y, m, d, hh, mm, ss] = localMatch;
    return {
      date: new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)),
      isDateOnly: false
    };
  }

  return null;
}

/**
 * Lightweight client-side RFC 5545 .ics parser extracting VEVENT summaries and time ranges.
 */
export function parseExistingIcs(icsText: string): ParsedEvent[] {
  // Unfold RFC 5545 continuation lines
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedEvent[] = [];
  let inEvent = false;
  let summary = "Untitled Event";
  let start: { date: Date; isDateOnly: boolean } | null = null;
  let end: { date: Date; isDateOnly: boolean } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      summary = "Untitled Event";
      start = null;
      end = null;
      continue;
    }

    if (line === "END:VEVENT") {
      if (inEvent && start) {
        const endDate =
          end?.date ||
          new Date(start.date.getTime() + (start.isDateOnly ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000));
        events.push({
          summary,
          start: start.date,
          end: endDate
        });
      }
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const valPart = line.slice(colonIdx + 1);
    const propName = keyPart.split(";")[0];

    if (propName === "SUMMARY") {
      summary = unescapeIcsText(valPart) || "Untitled Event";
    } else if (propName === "DTSTART") {
      start = parseIcsDateValue(valPart);
    } else if (propName === "DTEND") {
      end = parseIcsDateValue(valPart);
    }
  }

  return events;
}

function getEventBounds(event: CalendarEvent): { start: Date; end: Date } {
  const start = new Date(event.startIso);
  let end = new Date(event.endIso);
  if (event.isAllDay && end.getTime() <= start.getTime()) {
    end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  }
  return { start, end };
}

/**
 * Detects time overlaps between newly extracted events and existing calendar events.
 * Returns a map of newEvent.id -> conflicting existing events.
 */
export function detectConflicts(
  newEvents: CalendarEvent[],
  existingEvents: ParsedEvent[]
): Record<string, ConflictInfo[]> {
  const conflicts: Record<string, ConflictInfo[]> = {};

  for (const newEvent of newEvents) {
    const { start, end } = getEventBounds(newEvent);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;

    const overlapping = existingEvents.filter(
      existing => start.getTime() < existing.end.getTime() && end.getTime() > existing.start.getTime()
    );

    if (overlapping.length > 0) {
      conflicts[newEvent.id] = overlapping.map(item => ({
        summary: item.summary,
        start: item.start,
        end: item.end,
        ...(item.source ? { source: item.source } : {})
      }));
    }
  }

  return conflicts;
}

export interface HistoryEventsSource {
  id: string;
  events: CalendarEvent[];
}

export interface DetectAllConflictsOptions {
  historyEntries?: HistoryEventsSource[];
  activeHistoryId?: string | null;
  externalEvents?: ParsedEvent[];
}

export interface AllConflictsResult {
  conflicts: Record<string, ConflictInfo[]>;
  competingEventsById: Record<string, ParsedEvent[]>;
  totalConflicts: number;
  syncedExternalEventIds: Set<string>;
}

/**
 * Normalizes event titles for self-match comparison by stripping [Deadline] prefix,
 * collapsing whitespace, and lowercasing.
 */
export function normalizeEventTitle(title: string): string {
  return title
    .replace(/^\[deadline\]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const SELF_MATCH_TOLERANCE_MS = 60 * 1000;

function isSameExternalEvent(current: CalendarEvent, ext: ParsedEvent): boolean {
  const { start, end } = getEventBounds(current);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;
  if (normalizeEventTitle(current.title) !== normalizeEventTitle(ext.summary)) return false;

  return (
    Math.abs(start.getTime() - ext.start.getTime()) <= SELF_MATCH_TOLERANCE_MS &&
    Math.abs(end.getTime() - ext.end.getTime()) <= SELF_MATCH_TOLERANCE_MS
  );
}

/**
 * Automatically detects schedule overlaps across three sources:
 * 1. Internal overlap (two events within the current extraction result)
 * 2. Local History overlap (events saved in browser localStorage, excluding the active session entry)
 * 3. External Calendar overlap (optional Private iCal URL feed or demo schedule)
 */
export function detectAllConflicts(
  currentEvents: CalendarEvent[],
  options: DetectAllConflictsOptions = {}
): AllConflictsResult {
  const { historyEntries = [], activeHistoryId = null, externalEvents = [] } = options;

  const historyParsed: ParsedEvent[] = [];
  const seenHistoryKeys = new Set<string>();
  const currentSignatures = new Set(
    currentEvents.map(e => `${e.id}|${e.title}|${e.startIso}|${e.endIso}`)
  );

  for (const entry of historyEntries) {
    if (activeHistoryId && entry.id === activeHistoryId) continue;

    // Skip history entry if it represents the exact same extraction set
    const entryMatchesCurrent =
      entry.events.length > 0 &&
      entry.events.length === currentEvents.length &&
      entry.events.every(e => currentSignatures.has(`${e.id}|${e.title}|${e.startIso}|${e.endIso}`));
    if (entryMatchesCurrent) continue;

    for (const evt of entry.events) {
      const { start, end } = getEventBounds(evt);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;

      const dedupKey = `${evt.title.trim().toLowerCase()}|${start.getTime()}|${end.getTime()}`;
      if (seenHistoryKeys.has(dedupKey)) continue;
      seenHistoryKeys.add(dedupKey);

      historyParsed.push({
        summary: evt.title,
        start,
        end,
        source: "history"
      });
    }
  }

  const sourcePriority: Record<ConflictSource, number> = {
    external: 0,
    internal: 1,
    history: 2
  };

  const taggedExternal: ParsedEvent[] = externalEvents.map(evt => ({
    ...evt,
    source: evt.source || "external"
  }));

  const conflicts: Record<string, ConflictInfo[]> = {};
  const competingEventsById: Record<string, ParsedEvent[]> = {};
  const syncedExternalEventIds = new Set<string>();
  let totalConflicts = 0;

  for (let i = 0; i < currentEvents.length; i++) {
    const target = currentEvents[i];
    const { start, end } = getEventBounds(target);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;

    const internalPeers: ParsedEvent[] = [];
    for (let j = 0; j < currentEvents.length; j++) {
      if (i === j) continue;
      const peer = currentEvents[j];
      const peerBounds = getEventBounds(peer);
      if (isNaN(peerBounds.start.getTime()) || isNaN(peerBounds.end.getTime())) continue;
      internalPeers.push({
        summary: peer.title,
        start: peerBounds.start,
        end: peerBounds.end,
        source: "internal"
      });
    }

    const filteredExternal: ParsedEvent[] = [];
    for (const ext of taggedExternal) {
      if (isSameExternalEvent(target, ext)) {
        syncedExternalEventIds.add(target.id);
        continue;
      }
      filteredExternal.push(ext);
    }

    const competing = [...internalPeers, ...historyParsed, ...filteredExternal];
    competingEventsById[target.id] = competing;

    const overlapping = competing.filter(
      item => start.getTime() < item.end.getTime() && end.getTime() > item.start.getTime()
    );

    if (overlapping.length > 0) {
      const sorted = [...overlapping].sort((a, b) => {
        const pa = sourcePriority[a.source || "external"];
        const pb = sourcePriority[b.source || "external"];
        if (pa !== pb) return pa - pb;
        return a.start.getTime() - b.start.getTime();
      });

      conflicts[target.id] = sorted.map(item => ({
        summary: item.summary,
        start: item.start,
        end: item.end,
        source: item.source
      }));
      totalConflicts += sorted.length;
    }
  }

  return {
    conflicts,
    competingEventsById,
    totalConflicts,
    syncedExternalEventIds
  };
}

/**
 * Finds the nearest next conflict-free slot on the same day or next workday
 * within working hours (08:00 - 18:00) preserving the event's duration.
 */
export function findNextFreeSlot(
  event: CalendarEvent,
  existingEvents: ParsedEvent[]
): { startIso: string; endIso: string } | null {
  const durationMinutes = event.durationMinutes > 0 ? event.durationMinutes : 30;
  const durationMs = durationMinutes * 60 * 1000;
  const STEP_MS = 15 * 60 * 1000;
  const WORK_START_HOUR = 8;
  const WORK_END_HOUR = 18;

  const initialStart = new Date(event.startIso);
  if (isNaN(initialStart.getTime())) return null;

  let cursor = new Date(initialStart.getTime());

  // Search up to 14 days ahead
  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const dayStart = new Date(cursor.getTime());
    dayStart.setHours(WORK_START_HOUR, 0, 0, 0);

    const dayEnd = new Date(cursor.getTime());
    dayEnd.setHours(WORK_END_HOUR, 0, 0, 0);

    // Skip weekends when advancing beyond the initial day
    const dayOfWeek = cursor.getDay();
    if (dayOffset > 0 && (dayOfWeek === 0 || dayOfWeek === 6)) {
      cursor = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      continue;
    }

    if (cursor.getTime() < dayStart.getTime()) {
      cursor = new Date(dayStart.getTime());
    }

    while (cursor.getTime() + durationMs <= dayEnd.getTime()) {
      const candidateStart = cursor.getTime();
      const candidateEnd = candidateStart + durationMs;

      const hasOverlap = existingEvents.some(
        existing =>
          candidateStart < existing.end.getTime() && candidateEnd > existing.start.getTime()
      );

      if (!hasOverlap) {
        return {
          startIso: new Date(candidateStart).toISOString(),
          endIso: new Date(candidateEnd).toISOString()
        };
      }

      cursor = new Date(candidateStart + STEP_MS);
    }

    // Move to 08:00 of the next day
    cursor = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  }

  return null;
}

/**
 * Finds the nearest conflict-free focus slot (default 30m) within working hours (08:00 - 18:00, Mon-Fri)
 * starting from the next top of the hour. When dueAt is provided, prioritizes slots finishing before dueAt
 * and falls back to the nearest next free slot if none fits before the deadline.
 */
export function findTimeboxSlot(
  competingEvents: ParsedEvent[],
  now = new Date(),
  durationMinutes = 30,
  dueAt?: string
): { startIso: string; endIso: string } | null {
  const cursor = new Date(now.getTime());
  cursor.setMinutes(0, 0, 0);
  cursor.setHours(cursor.getHours() + 1);

  // If outside working hours or on weekend, advance to 08:00 of the next workday
  while (
    cursor.getDay() === 0 ||
    cursor.getDay() === 6 ||
    cursor.getHours() < 8 ||
    cursor.getHours() >= 18
  ) {
    if (cursor.getHours() >= 18 || cursor.getDay() === 0 || cursor.getDay() === 6) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(8, 0, 0, 0);
    } else if (cursor.getHours() < 8) {
      cursor.setHours(8, 0, 0, 0);
    }
  }

  const syntheticEvent: CalendarEvent = {
    id: "timebox-probe",
    title: "Timebox Probe",
    startIso: cursor.toISOString(),
    endIso: new Date(cursor.getTime() + durationMinutes * 60 * 1000).toISOString(),
    isAllDay: false,
    durationMinutes,
    type: "event"
  };

  const slot = findNextFreeSlot(syntheticEvent, competingEvents);
  if (!slot) return null;

  if (dueAt) {
    const dueMs = Date.parse(dueAt);
    if (!isNaN(dueMs) && new Date(slot.endIso).getTime() <= dueMs) {
      return slot;
    }
  }

  return slot;
}
