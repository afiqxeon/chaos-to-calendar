import { ActionTask, CalendarEvent } from "../types";
import { normalizeEventTitle } from "./conflict";

/**
 * Extract calendar date/time parts of an instant in a specific IANA timezone.
 * Falls back to UTC if an invalid timezone string is provided.
 */
function getZonedDateParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number;
} {
  let validTz = timeZone;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: validTz });
  } catch {
    validTz = "UTC";
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: validTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "short"
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
    dayOfWeek: weekdayMap[map.weekday] ?? date.getUTCDay()
  };
}

/**
 * Convert a wall-clock date/time in an IANA timezone to the exact UTC Date instant.
 */
function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const firstParts = getZonedDateParts(new Date(utcGuess), timeZone);
  const firstAsUtc = Date.UTC(
    firstParts.year,
    firstParts.month - 1,
    firstParts.day,
    firstParts.hour,
    firstParts.minute,
    firstParts.second,
    0
  );
  const offset1 = firstAsUtc - utcGuess;
  const candidate = utcGuess - offset1;

  const secondParts = getZonedDateParts(new Date(candidate), timeZone);
  const secondAsUtc = Date.UTC(
    secondParts.year,
    secondParts.month - 1,
    secondParts.day,
    secondParts.hour,
    secondParts.minute,
    secondParts.second,
    0
  );
  const offset2 = secondAsUtc - candidate;
  return new Date(utcGuess - offset2);
}

/**
 * Deterministic Offline Rule-Based Extraction Engine.
 * Separates Action Items (deliverables + deadlines via task.dueAt) from Calendar Events (meetings/calls/sessions).
 */
export function extractWithRuleEngine(
  notes: string,
  anchorDate: Date,
  timezone = "UTC"
): { tasks: ActionTask[]; events: CalendarEvent[] } {
  const rawSegments = notes.includes("\n")
    ? notes.split(/\n+/).flatMap(l => {
        if (!/^[-*•\d\.]+\s+/.test(l) && l.includes(". ")) {
          return l.split(/(?<=[.!?])\s+/);
        }
        return [l];
      })
    : notes.split(/(?<=[.!?])\s+/);

  const lines = rawSegments.map(l => l.trim()).filter(Boolean);
  const tasks: ActionTask[] = [];
  const events: CalendarEvent[] = [];

  const anchorParts = getZonedDateParts(anchorDate, timezone);

  const addZonedDays = (deltaDays: number) => {
    const shifted = new Date(Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day + deltaDays));
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate()
    };
  };

  const getNextDayOfWeek = (targetDay: number) => {
    let distance = targetDay - anchorParts.dayOfWeek;
    if (distance <= 0) distance += 7;
    return addZonedDays(distance);
  };

  let idCounter = 1;

  const actionVerbs = [
    "fix", "resolve", "patch", "debug",
    "send", "email", "forward", "share",
    "submit", "file", "upload",
    "review", "audit", "check", "inspect",
    "schedule", "hold", "host", "book", "set up", "jump on",
    "update", "edit", "revise", "rewrite",
    "prepare", "prep", "draft", "write", "create",
    "deploy", "release", "ship", "merge",
    "discuss", "sync", "meet", "call",
    "clean", "clean up", "renew", "refactor", "research", "buy", "pay"
  ];

  for (const line of lines) {
    const lower = line.toLowerCase();

    if (
      (line.endsWith(":") && !lower.includes("reminder") && !lower.includes("todo")) ||
      lower.startsWith("#") ||
      lower.startsWith("title:") ||
      lower.startsWith("hey team") ||
      lower.startsWith("hi all") ||
      lower.startsWith("hello team") ||
      lower === "meeting notes" ||
      lower === "team sync & sprint wrap-up notes:" ||
      lower.includes("agenda:") ||
      lower.includes("attendees:") ||
      lower.includes("action items:")
    ) {
      continue;
    }

    const isBulleted = /^[-*•\d\.]+\s+/.test(line);
    let cleanTitle = line.replace(/^[-*•\d\.]+\s*/, "").trim();
    cleanTitle = cleanTitle
      .replace(/^(Hey team!\s*Quick reminder:\s*|Quick reminder:\s*|Also don't forget to\s*|Also make sure to\s*|Please\s*)/i, "")
      .trim();
    if (!cleanTitle) continue;

    const lowerClean = cleanTitle.toLowerCase();

    const hasActionVerb = actionVerbs.some(verb =>
      new RegExp(`\\b${verb}\\b`, "i").test(lowerClean)
    );
    const hasAssignee =
      /^[A-Z][a-z]+,?\s+(please\s+)?(to\s+)?\w+/i.test(cleanTitle) ||
      /\b(assigned to|owner:)/i.test(lowerClean);
    const isExplicitTask =
      lowerClean.includes("todo") ||
      lowerClean.includes("task") ||
      lowerClean.includes("pr ") ||
      lowerClean.includes("bug") ||
      lowerClean.startsWith("i need to") ||
      lowerClean.startsWith("need to");

    if (!isBulleted && !hasActionVerb && !hasAssignee && !isExplicitTask) {
      continue;
    }

    let priority: "High" | "Medium" | "Low" = "Medium";
    if (
      lower.includes("urgent") ||
      lower.includes("asap") ||
      lower.includes("bug") ||
      lower.includes("auth") ||
      lower.includes("critical") ||
      lower.includes("tomorrow")
    ) {
      priority = "High";
    } else if (
      lower.includes("sync") ||
      lower.includes("discuss") ||
      lower.includes("proposal") ||
      lower.includes("review") ||
      lower.includes("sow")
    ) {
      priority = "Medium";
    } else {
      priority = "Low";
    }

    const isMeetingLike =
      /\b(meeting|call|sync|appointment|interview|session|standup|demo|1:1|huddle|onboarding)\b/i.test(
        lower
      );
    const hasExplicitScheduleDay =
      lower.includes("tomorrow") ||
      lower.includes("friday") ||
      lower.includes("monday") ||
      lower.includes("wednesday") ||
      lower.includes("thursday");
    const isDeadlineDeliverable =
      !isMeetingLike &&
      /\b(due|by|before|deadline|submit|pay|send|deliver|complete|finish|fix|bug)\b/i.test(lower);

    const taskEntry: ActionTask = {
      id: `task-${idCounter++}`,
      title: cleanTitle,
      priority,
      reasoning: priority === "High" ? "Urgent timeline or critical item" : "Actionable task from notes"
    };

    // Only add to tasks if it is NOT a scheduled meeting/call/appointment with a date
    if (!(isMeetingLike && hasExplicitScheduleDay)) {
      tasks.push(taskEntry);
    }

    const parseTimeFromLine = (defaultHour: number, defaultMin = 0) => {
      let hours = defaultHour;
      let minutes = defaultMin;
      const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
      if (timeMatch) {
        let h = parseInt(timeMatch[1], 10);
        const m = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        const isPm = timeMatch[3].toLowerCase() === "pm";
        if (isPm && h < 12) h += 12;
        if (!isPm && h === 12) h = 0;
        hours = h;
        minutes = m;
      }
      return { hours, minutes };
    };

    if (lower.includes("tomorrow")) {
      const tomorrowCal = addZonedDays(1);
      const { hours, minutes } = parseTimeFromLine(14, 0);
      const targetUtc = zonedTimeToUtc(
        tomorrowCal.year,
        tomorrowCal.month,
        tomorrowCal.day,
        hours,
        minutes,
        timezone
      );

      if (isDeadlineDeliverable) {
        taskEntry.dueAt = targetUtc.toISOString();
      } else {
        const end = new Date(targetUtc.getTime() + 30 * 60 * 1000);
        events.push({
          id: `evt-${idCounter++}`,
          title: cleanTitle.length > 40 ? `${cleanTitle.slice(0, 37)}...` : cleanTitle,
          startIso: targetUtc.toISOString(),
          endIso: end.toISOString(),
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting",
          description: `Extracted from notes: ${line}`
        });
      }
    } else if (lower.includes("friday")) {
      const fridayCal = getNextDayOfWeek(5);
      const isDeadline =
        isDeadlineDeliverable ||
        lower.includes("by friday") ||
        lower.includes("before friday") ||
        lower.includes("proposal") ||
        lower.includes("invoice");

      if (isDeadline) {
        const { hours, minutes } = parseTimeFromLine(17, 0);
        const dueUtc = zonedTimeToUtc(
          fridayCal.year,
          fridayCal.month,
          fridayCal.day,
          hours,
          minutes,
          timezone
        );
        taskEntry.dueAt = dueUtc.toISOString();
      } else if (isMeetingLike) {
        const { hours, minutes } = parseTimeFromLine(10, 0);
        const startFriday = zonedTimeToUtc(
          fridayCal.year,
          fridayCal.month,
          fridayCal.day,
          hours,
          minutes,
          timezone
        );
        const endFriday = new Date(startFriday.getTime() + 30 * 60 * 1000);
        events.push({
          id: `evt-${idCounter++}`,
          title: cleanTitle,
          startIso: startFriday.toISOString(),
          endIso: endFriday.toISOString(),
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting",
          description: line
        });
      } else {
        const pad = (n: number) => n.toString().padStart(2, "0");
        const dateStr = `${fridayCal.year}-${pad(fridayCal.month)}-${pad(fridayCal.day)}`;
        events.push({
          id: `evt-${idCounter++}`,
          title: cleanTitle,
          startIso: dateStr,
          endIso: dateStr,
          isAllDay: true,
          durationMinutes: 1440,
          type: "event",
          description: line
        });
      }
    } else if (
      lower.includes("monday") ||
      lower.includes("wednesday") ||
      lower.includes("thursday")
    ) {
      const targetDow = lower.includes("monday") ? 1 : lower.includes("wednesday") ? 3 : 4;
      const dayCal = getNextDayOfWeek(targetDow);
      const { hours, minutes } = parseTimeFromLine(10, 0);
      const targetUtc = zonedTimeToUtc(
        dayCal.year,
        dayCal.month,
        dayCal.day,
        hours,
        minutes,
        timezone
      );

      if (isDeadlineDeliverable) {
        taskEntry.dueAt = targetUtc.toISOString();
      } else {
        const endUtc = new Date(targetUtc.getTime() + 30 * 60 * 1000);
        events.push({
          id: `evt-${idCounter++}`,
          title: cleanTitle,
          startIso: targetUtc.toISOString(),
          endIso: endUtc.toISOString(),
          isAllDay: false,
          durationMinutes: 30,
          type: "meeting",
          description: `Meeting sync: ${line}`
        });
      }
    }
  }

  return { tasks, events };
}

/**
 * Checks whether a calendar event title and a task title refer to the same work item.
 */
function titlesMatch(eventTitle: string, taskTitle: string): boolean {
  const normEvt = normalizeEventTitle(eventTitle)
    .replace(/^(deadline|due):\s*/i, "")
    .trim();
  const normTask = normalizeEventTitle(taskTitle);
  if (!normEvt || !normTask) return false;
  if (normEvt === normTask) return true;
  if (normTask.includes(normEvt) || normEvt.includes(normTask)) return true;

  const stopWords = new Set(["the", "a", "an", "to", "by", "for", "on", "at", "in", "due", "and", "of"]);
  const evtTokens = normEvt.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
  const taskTokenSet = new Set(
    normTask.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w))
  );
  if (evtTokens.length === 0 || taskTokenSet.size === 0) return false;

  const overlap = evtTokens.filter(t => taskTokenSet.has(t)).length;
  const minLen = Math.min(evtTokens.length, taskTokenSet.size);
  return overlap / minLen >= 0.6;
}

/**
 * Extracts explicit wall-clock hour/minute (e.g. "3 PM", "5:30 PM", "14:00") from text.
 */
function extractExplicitClockTime(text: string): { hour: number; minute: number } | null {
  const amPmMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (amPmMatch) {
    let h = parseInt(amPmMatch[1], 10);
    const m = amPmMatch[2] ? parseInt(amPmMatch[2], 10) : 0;
    const isPm = amPmMatch[3].toLowerCase() === "pm";
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (isPm && h < 12) h += 12;
      if (!isPm && h === 12) h = 0;
      return { hour: h, minute: m };
    }
  }

  const hhmmMatch = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (hhmmMatch) {
    return {
      hour: parseInt(hhmmMatch[1], 10),
      minute: parseInt(hhmmMatch[2], 10)
    };
  }

  return null;
}

function findMatchingSourceLine(title: string, noteLines: string[]): string | null {
  let bestLine: string | null = null;
  for (const line of noteLines) {
    if (titlesMatch(title, line)) {
      bestLine = line;
      break;
    }
  }
  return bestLine;
}

/**
 * Fixes an ISO timestamp if the LLM mislabeled a local wall-clock hour as UTC ("Z").
 * Example: "3 PM" in Asia/Jakarta (+07:00) returned as "2026-12-09T15:00:00.000Z"
 * is corrected to "2026-12-09T08:00:00.000Z" (so local wall-clock time is 15:00).
 */
export function correctMislabeledUtcTimestamp(
  iso: string,
  expectedText: string,
  timezone: string
): string {
  if (!iso || timezone.toUpperCase() === "UTC") return iso;
  const parsed = new Date(iso);
  if (isNaN(parsed.getTime())) return iso;

  const expectedClock = extractExplicitClockTime(expectedText);
  if (!expectedClock) return iso;

  const localParts = getZonedDateParts(parsed, timezone);
  if (localParts.hour === expectedClock.hour && localParts.minute === expectedClock.minute) {
    return iso;
  }

  // If UTC clock equals the wall-clock time from the note, the LLM forgot to apply the timezone offset
  if (
    parsed.getUTCHours() === expectedClock.hour &&
    parsed.getUTCMinutes() === expectedClock.minute
  ) {
    const corrected = zonedTimeToUtc(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth() + 1,
      parsed.getUTCDate(),
      expectedClock.hour,
      expectedClock.minute,
      timezone
    );
    return corrected.toISOString();
  }

  return iso;
}

/**
 * Post-processing timezone offset guard for AI extraction results.
 * Ensures local wall-clock times (e.g. "3 PM", "5 PM") are never shifted by +7h/+offset
 * due to an LLM labeling local hours with "Z".
 */
export function normalizeTimezoneOffsetGuard(
  result: { tasks: ActionTask[]; events: CalendarEvent[] },
  notes: string,
  timezone: string
): { tasks: ActionTask[]; events: CalendarEvent[] } {
  if (!timezone || timezone.toUpperCase() === "UTC") return result;

  const noteLines = notes
    .split(/\r?\n+/)
    .map(l => l.trim())
    .filter(Boolean);

  const nextTasks = result.tasks.map(task => {
    if (!task.dueAt) return task;
    const sourceLine = findMatchingSourceLine(task.title, noteLines);
    const contextText = sourceLine ? `${task.title} ${sourceLine}` : task.title;
    const correctedDue = correctMislabeledUtcTimestamp(task.dueAt, contextText, timezone);
    return correctedDue === task.dueAt ? task : { ...task, dueAt: correctedDue };
  });

  const nextEvents = result.events.map(evt => {
    if (evt.isAllDay) return evt;
    const sourceLine = findMatchingSourceLine(evt.title, noteLines);
    const contextText = sourceLine
      ? `${evt.title} ${sourceLine}`
      : `${evt.title} ${evt.description || ""}`;
    const correctedStart = correctMislabeledUtcTimestamp(evt.startIso, contextText, timezone);
    if (correctedStart === evt.startIso) return evt;

    const origStartMs = Date.parse(evt.startIso);
    const origEndMs = Date.parse(evt.endIso);
    const durationMs =
      !isNaN(origStartMs) && !isNaN(origEndMs) && origEndMs > origStartMs
        ? origEndMs - origStartMs
        : (evt.durationMinutes || 30) * 60 * 1000;

    return {
      ...evt,
      startIso: correctedStart,
      endIso: new Date(Date.parse(correctedStart) + durationMs).toISOString()
    };
  });

  return { tasks: nextTasks, events: nextEvents };
}

/**
 * Deterministic dueAt fallback after AI extraction:
 * If a task returned by AI has no dueAt even though the note mentions an explicit deadline
 * (e.g. "due Friday 5 PM"), populate dueAt from the deterministic local rule parser.
 */
export function applyDueAtFallback(
  result: { tasks: ActionTask[]; events: CalendarEvent[] },
  notes: string,
  anchorDate: Date,
  timezone = "UTC"
): { tasks: ActionTask[]; events: CalendarEvent[] } {
  if (!notes.trim()) return result;

  const ruleResult = extractWithRuleEngine(notes, anchorDate, timezone);
  const ruleTasksWithDue = ruleResult.tasks.filter(t => Boolean(t.dueAt));
  if (ruleTasksWithDue.length === 0) return result;

  const nextTasks = result.tasks.map(task => {
    if (task.dueAt) return task;
    const matchedRule = ruleTasksWithDue.find(rt => titlesMatch(rt.title, task.title));
    if (matchedRule?.dueAt) {
      return { ...task, dueAt: matchedRule.dueAt };
    }
    return task;
  });

  return { tasks: nextTasks, events: result.events };
}

const WEEKDAY_TOKENS: Array<{ pattern: RegExp; day: number }> = [
  { pattern: /\b(sunday|minggu)\b/i, day: 0 },
  { pattern: /\b(monday|senin)\b/i, day: 1 },
  { pattern: /\b(tuesday|selasa)\b/i, day: 2 },
  { pattern: /\b(wednesday|rabu)\b/i, day: 3 },
  { pattern: /\b(thursday|kamis)\b/i, day: 4 },
  { pattern: /\b(friday|jumat|jum'at)\b/i, day: 5 },
  { pattern: /\b(saturday|sabtu)\b/i, day: 6 }
];

const EXPLICIT_NUMERIC_DATE_RE =
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/i;

/**
 * Aligns an AI-generated ISO timestamp's calendar date to the explicit weekday mentioned
 * in sourceText (English/Indonesian) relative to anchorDate in the client's timezone,
 * while preserving the original wall-clock hour/minute/second.
 * Skips alignment if sourceText already specifies an explicit numeric/calendar date.
 */
export function alignDateToMentionedWeekday(
  isoString: string,
  sourceText: string,
  anchorDate: Date,
  timezone = "UTC"
): string {
  if (!isoString || !sourceText.trim()) return isoString;
  if (EXPLICIT_NUMERIC_DATE_RE.test(sourceText)) return isoString;

  const parsed = new Date(isoString);
  if (isNaN(parsed.getTime())) return isoString;

  let targetDay: number | null = null;
  let matchedWord = "";
  for (const entry of WEEKDAY_TOKENS) {
    const m = sourceText.match(entry.pattern);
    if (m) {
      targetDay = entry.day;
      matchedWord = m[0];
      break;
    }
  }
  if (targetDay === null) return isoString;

  const isoParts = getZonedDateParts(parsed, timezone);
  if (isoParts.dayOfWeek === targetDay) {
    return isoString;
  }

  const anchorParts = getZonedDateParts(anchorDate, timezone);
  const hasNextModifier = new RegExp(`\\bnext\\s+${matchedWord}\\b|\\b${matchedWord}\\s+depan\\b`, "i").test(
    sourceText
  );

  let delta = targetDay - anchorParts.dayOfWeek;
  if (delta < 0) delta += 7;
  if (hasNextModifier && targetDay >= anchorParts.dayOfWeek) {
    delta += 7;
  }

  const targetCalDate = new Date(
    Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day + delta)
  );

  const aligned = zonedTimeToUtc(
    targetCalDate.getUTCFullYear(),
    targetCalDate.getUTCMonth() + 1,
    targetCalDate.getUTCDate(),
    isoParts.hour,
    isoParts.minute,
    timezone
  );

  if (isoParts.second > 0) {
    aligned.setUTCSeconds(isoParts.second);
  }

  return aligned.toISOString();
}

/**
 * Applies alignDateToMentionedWeekday to all events (preserving duration) and tasks (dueAt).
 */
export function alignExtractionWeekdays(
  result: { tasks: ActionTask[]; events: CalendarEvent[] },
  notes: string,
  anchorDate: Date,
  timezone = "UTC"
): { tasks: ActionTask[]; events: CalendarEvent[] } {
  const noteLines = notes
    .split(/\r?\n+/)
    .map(l => l.trim())
    .filter(Boolean);

  const nextTasks = result.tasks.map(task => {
    if (!task.dueAt) return task;
    const sourceLine = findMatchingSourceLine(task.title, noteLines);
    const contextText = sourceLine ? `${task.title} ${sourceLine}` : task.title;
    const alignedDue = alignDateToMentionedWeekday(task.dueAt, contextText, anchorDate, timezone);
    return alignedDue === task.dueAt ? task : { ...task, dueAt: alignedDue };
  });

  const nextEvents = result.events.map(evt => {
    if (evt.isAllDay) return evt;
    const sourceLine = findMatchingSourceLine(evt.title, noteLines);
    const contextText = sourceLine
      ? `${evt.title} ${sourceLine}`
      : `${evt.title} ${evt.description || ""}`;
    const alignedStart = alignDateToMentionedWeekday(evt.startIso, contextText, anchorDate, timezone);
    if (alignedStart === evt.startIso) return evt;

    const origStartMs = Date.parse(evt.startIso);
    const origEndMs = Date.parse(evt.endIso);
    const durationMs =
      !isNaN(origStartMs) && !isNaN(origEndMs) && origEndMs > origStartMs
        ? origEndMs - origStartMs
        : (evt.durationMinutes || 30) * 60 * 1000;

    return {
      ...evt,
      startIso: alignedStart,
      endIso: new Date(Date.parse(alignedStart) + durationMs).toISOString()
    };
  });

  return { tasks: nextTasks, events: nextEvents };
}

function isDuplicateMeetingTask(taskTitle: string, eventTitle: string): boolean {
  const normEvt = normalizeEventTitle(eventTitle);
  const normTask = normalizeEventTitle(taskTitle);
  if (!normEvt || !normTask) return false;
  if (normEvt === normTask) return true;

  const stopWords = new Set(["the", "a", "an", "to", "by", "for", "on", "at", "in", "with", "and", "of"]);
  const evtTokens = normEvt.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
  const taskTokens = normTask.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
  if (evtTokens.length === 0 || taskTokens.length === 0) return false;

  const taskSet = new Set(taskTokens);
  const overlap = evtTokens.filter(t => taskSet.has(t)).length;
  const maxLen = Math.max(evtTokens.length, taskTokens.length);
  return overlap / maxLen > 0.85;
}

const MONOLOGUE_PATTERN =
  /\b(wait,|wait\.|let's check|let me check|anchor now|converted to utc|utc conversion|step-by-step|let's calculate|therefore,)\b/i;

/**
 * Sanitizes task reasoning so internal LLM chain-of-thought or overly long explanations
 * never leak into the user-facing Action Items list.
 * Keeps only the first clean sentence and trims cleanly at a word boundary <= 85 chars.
 */
export function sanitizeTaskReasoning(reasoning?: string): string | undefined {
  if (!reasoning) return undefined;
  const trimmed = reasoning.replace(/\s+/g, " ").trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return undefined;

  const sentences = trimmed
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 0 && !MONOLOGUE_PATTERN.test(s));

  const candidate = sentences[0] || "Actionable task from notes";
  if (candidate.length <= 85) {
    return candidate;
  }

  const slice = candidate.slice(0, 85);
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 20 ? slice.slice(0, lastSpace) : slice).trim();
}

/**
 * Deterministic safety-net post-processing guard (two-way deduplication):
 * 1. DEADLINE event duplicating a task -> absorb into task.dueAt (when empty) and remove from events.
 * 2. Task duplicating a meeting/call event (exact or >85% word overlap) -> remove duplicate from tasks.
 * 3. Sanitize task reasoning against chain-of-thought leaks.
 */
export function sanitizeExtractionResult(result: {
  tasks: ActionTask[];
  events: CalendarEvent[];
}): { tasks: ActionTask[]; events: CalendarEvent[] } {
  const nextTasks = result.tasks.map(t => ({
    ...t,
    reasoning: sanitizeTaskReasoning(t.reasoning)
  }));
  const nextEvents: CalendarEvent[] = [];

  for (const event of result.events) {
    const isDeadlineEvent =
      event.type === "deadline" || /^\s*\[deadline\]/i.test(event.title);

    if (!isDeadlineEvent) {
      nextEvents.push(event);
      continue;
    }

    const matchedTask = nextTasks.find(task => titlesMatch(event.title, task.title));
    if (matchedTask) {
      if (!matchedTask.dueAt) {
        const candidateDue = event.endIso || event.startIso;
        if (candidateDue && !isNaN(Date.parse(candidateDue))) {
          matchedTask.dueAt = candidateDue;
        }
      }
      continue;
    }

    nextEvents.push(event);
  }

  const meetingEvents = nextEvents.filter(
    evt =>
      evt.type === "meeting" ||
      /\b(meeting|call|sync|appointment|interview|session|standup|demo|1:1|huddle|onboarding)\b/i.test(
        evt.title
      )
  );

  const deduplicatedTasks = nextTasks.filter(
    task => !meetingEvents.some(evt => isDuplicateMeetingTask(task.title, evt.title))
  );

  return { tasks: deduplicatedTasks, events: nextEvents };
}

function computeTokenSimilarity(titleA: string, titleB: string): number {
  const stopWords = new Set(["the", "a", "an", "to", "by", "for", "on", "at", "in", "with", "due", "and", "of"]);
  const tokensA = normalizeEventTitle(titleA)
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopWords.has(w));
  const tokensB = normalizeEventTitle(titleB)
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopWords.has(w));
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setB = new Set(tokensB);
  const overlap = tokensA.filter(t => setB.has(t)).length;
  return overlap / Math.min(tokensA.length, tokensB.length);
}

/**
 * Completeness Safeguard (Events + Tasks):
 * 1. If the LLM returns 0 events even though the notes contain explicit timed meetings/calls/appointments,
 *    recover those meeting events via the deterministic rule engine.
 * 2. If any task detected by the Offline Rule Parser has < 50% similarity against all AI tasks
 *    and does not duplicate an event, append it so no bullet point is ever dropped.
 */
export function applyCompletenessSafeguard(
  result: { tasks: ActionTask[]; events: CalendarEvent[] },
  notes: string,
  anchorDate: Date,
  timezone = "UTC"
): { tasks: ActionTask[]; events: CalendarEvent[] } {
  if (!notes.trim()) {
    return result;
  }

  const ruleFallback = extractWithRuleEngine(notes, anchorDate, timezone);

  let nextEvents = result.events;
  if (nextEvents.length === 0) {
    const explicitMeetings = ruleFallback.events.filter(evt => evt.type === "meeting");
    if (explicitMeetings.length > 0) {
      nextEvents = explicitMeetings;
    }
  }

  const nextTasks = [...result.tasks];
  for (const ruleTask of ruleFallback.tasks) {
    const matchesExistingTask = nextTasks.some(
      aiTask => computeTokenSimilarity(ruleTask.title, aiTask.title) >= 0.5
    );
    if (matchesExistingTask) continue;

    const matchesExistingEvent = nextEvents.some(
      evt =>
        isDuplicateMeetingTask(ruleTask.title, evt.title) ||
        computeTokenSimilarity(ruleTask.title, evt.title) >= 0.5
    );
    if (matchesExistingEvent) continue;

    nextTasks.push({
      ...ruleTask,
      id: `task-rec-${nextTasks.length + 1}`
    });
  }

  return sanitizeExtractionResult({
    tasks: nextTasks,
    events: nextEvents
  });
}

/**
 * Formats a dueAt ISO string into a concise human-readable label (e.g. "Fri, Dec 11 · 5:00 PM").
 */
export function formatDueAtBadge(dueAt?: string): string | null {
  if (!dueAt) return null;
  const date = new Date(dueAt);
  if (isNaN(date.getTime())) return null;

  const datePart = date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
  const timePart = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit"
  });
  return `${datePart} · ${timePart}`;
}
