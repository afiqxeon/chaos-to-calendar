import { existsSync } from "node:fs";
import { join, normalize } from "node:path";
import { ActionTask, CalendarEvent, ExtractionResponseSchema } from "./src/types";

const PORT = Number(process.env.PORT) || 3001;
const DIST_DIR = join(process.cwd(), "dist");
const HAS_DIST = existsSync(join(DIST_DIR, "index.html"));
const ALLOWED_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4MB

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
  const getPart = (type: string) => parts.find(p => p.type === type)?.value || "";

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };

  let hour = parseInt(getPart("hour"), 10);
  if (hour === 24) hour = 0;

  return {
    year: parseInt(getPart("year"), 10),
    month: parseInt(getPart("month"), 10),
    day: parseInt(getPart("day"), 10),
    hour,
    minute: parseInt(getPart("minute"), 10),
    second: parseInt(getPart("second"), 10),
    dayOfWeek: weekdayMap[getPart("weekday")] ?? date.getUTCDay()
  };
}

/**
 * Convert a wall-clock date/time in a specific IANA timezone to a UTC Date.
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

  // Second pass handles DST transitions accurately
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
 * Smart natural language date & task extraction fallback
 * Resolves relative dates anchored to a specific reference date and timezone
 */
function extractWithRuleEngine(
  notes: string,
  anchorDate: Date,
  timezone: string
): { tasks: ActionTask[]; events: CalendarEvent[] } {
  // Support both bulleted lines and continuous conversational paragraphs
  const rawSegments = notes.includes("\n")
    ? notes.split(/\n+/).flatMap(l => {
        // If line is not a bullet point and has multiple sentences, split into sentences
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

  // Helper to get calendar (year, month, day) offset by deltaDays in user's timezone
  const addZonedDays = (deltaDays: number) => {
    const shifted = new Date(Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day + deltaDays));
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate()
    };
  };

  // Helper to get next day of week (0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday) in user's timezone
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

    // Rule 1: Strictly ignore greetings, document titles, meeting headers, metadata, and lines ending with colons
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
    // Clean up conversational lead-ins if present
    cleanTitle = cleanTitle.replace(/^(Hey team!\s*Quick reminder:\s*|Quick reminder:\s*|Also don't forget to\s*|Also make sure to\s*|Please\s*)/i, "").trim();
    if (!cleanTitle) continue;

    const lowerClean = cleanTitle.toLowerCase();

    // Rule 2: Only extract actual actionable tasks containing an actionable verb, assignee, or explicit task
    const hasActionVerb = actionVerbs.some(verb => 
      new RegExp(`\\b${verb}\\b`, "i").test(lowerClean)
    );
    const hasAssignee = /^[A-Z][a-z]+,?\s+(please\s+)?(to\s+)?\w+/i.test(cleanTitle) || /\b(assigned to|owner:)/i.test(lowerClean);
    const isExplicitTask = lowerClean.includes("todo") || lowerClean.includes("task") || lowerClean.includes("pr ") || lowerClean.includes("bug") || lowerClean.startsWith("i need to") || lowerClean.startsWith("need to");

    if (!isBulleted && !hasActionVerb && !hasAssignee && !isExplicitTask) {
      continue;
    }

    // Determine priority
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

    // Add as action task
    tasks.push({
      id: `task-${idCounter++}`,
      title: cleanTitle,
      priority,
      reasoning: priority === "High" ? "Urgent timeline or critical item" : "Actionable task from notes"
    });

    // Detect Calendar Events
    // 1. Tomorrow detection
    if (lower.includes("tomorrow")) {
      const tomorrowCal = addZonedDays(1);

      // Check for time: e.g. "2 pm", "14:00"
      let hours = 14; // Default to 2 PM if mentioned or afternoon
      let minutes = 0;
      const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (timeMatch) {
        let h = parseInt(timeMatch[1], 10);
        const m = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        const isPm = timeMatch[3] === "pm" || lower.includes("pm");
        if (isPm && h < 12) h += 12;
        if (!isPm && timeMatch[3] === "am" && h === 12) h = 0;
        hours = h;
        minutes = m;
      }

      const start = zonedTimeToUtc(tomorrowCal.year, tomorrowCal.month, tomorrowCal.day, hours, minutes, timezone);
      const end = new Date(start.getTime() + 30 * 60 * 1000);

      events.push({
        id: `evt-${idCounter++}`,
        title: cleanTitle.length > 40 ? `${cleanTitle.slice(0, 37)}...` : cleanTitle,
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        isAllDay: false,
        durationMinutes: 30,
        type: lower.includes("bug") || lower.includes("due") ? "deadline" : "meeting",
        description: `Extracted from notes: ${line}`
      });
    }
    // 2. Day of week detection (e.g. Friday, Monday)
    else if (lower.includes("friday")) {
      const fridayCal = getNextDayOfWeek(5);
      const isDeadline = lower.includes("due") || lower.includes("by friday") || lower.includes("before friday") || lower.includes("proposal") || lower.includes("invoice") || lower.includes("pay");

      if (isDeadline) {
        // 30 min block ending at 5 PM (16:30 - 17:00) in user's timezone per PRD
        const startFriday = zonedTimeToUtc(fridayCal.year, fridayCal.month, fridayCal.day, 16, 30, timezone);
        const endFriday = new Date(startFriday.getTime() + 30 * 60 * 1000);
        events.push({
          id: `evt-${idCounter++}`,
          title: `[Deadline] ${cleanTitle.replace(/due|by\s+friday/gi, "").trim() || "Client Proposal"}`,
          startIso: startFriday.toISOString(),
          endIso: endFriday.toISOString(),
          isAllDay: false,
          durationMinutes: 30,
          type: "deadline",
          description: `Deadline from notes: ${line}`
        });
      } else {
        // All-day event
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
    }
    else if (lower.includes("monday")) {
      const mondayCal = getNextDayOfWeek(1);
      const startMonday = zonedTimeToUtc(mondayCal.year, mondayCal.month, mondayCal.day, 10, 0, timezone);
      const endMonday = new Date(startMonday.getTime() + 30 * 60 * 1000);

      events.push({
        id: `evt-${idCounter++}`,
        title: cleanTitle.includes("sync") ? cleanTitle : `Sync: ${cleanTitle}`,
        startIso: startMonday.toISOString(),
        endIso: endMonday.toISOString(),
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting",
        description: `Meeting sync: ${line}`
      });
    }
  }

  return { tasks, events };
}

/**
 * Main Bun Server
 */
const server = Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  async fetch(req) {
    const url = new URL(req.url);

    // Standard CORS headers
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };

    if (req.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // Health check
    if (url.pathname === "/api/health") {
      return Response.json({ status: "ok", port: PORT }, { headers: corsHeaders });
    }

    // Main notes processing endpoint
    if (url.pathname === "/api/process" && req.method === "POST") {
      try {
        const body = await req.json() as {
          notes?: string;
          imageBase64?: string;
          imageMimeType?: string;
          anchorTimestamp?: string;
          timezone?: string;
          apiKey?: string;
        };

        const notes = body.notes?.trim() || "";
        const rawImageBase64 = body.imageBase64?.trim() || "";
        const cleanImageBase64 = rawImageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
        const imageMimeType = body.imageMimeType?.trim();
        const anchorTimestamp = body.anchorTimestamp || new Date().toISOString();
        const timezone = body.timezone || "UTC";
        const anchorDate = new Date(anchorTimestamp);

        const hasImage = cleanImageBase64.length > 0;
        if (hasImage) {
          if (!imageMimeType || !ALLOWED_IMAGE_MIME_TYPES.includes(imageMimeType as AllowedImageMimeType)) {
            return Response.json(
              { error: "Unsupported image format. Please use PNG, JPEG, or WEBP." },
              { status: 400, headers: corsHeaders }
            );
          }

          const decodedBytes = Buffer.from(cleanImageBase64, "base64").byteLength;
          if (decodedBytes === 0 || decodedBytes > MAX_IMAGE_BYTES) {
            return Response.json(
              { error: "Image must be a valid non-empty file up to 4MB." },
              { status: 400, headers: corsHeaders }
            );
          }
        }

        // Validation: >= 5 words OR valid imageBase64
        const words = notes.split(/\s+/).filter(Boolean);
        const hasValidNotes = words.length >= 5;
        if (!hasValidNotes && !hasImage) {
          return Response.json(
            { error: "Please paste some meeting notes (minimum 5 words) or attach an image." },
            { status: 400, headers: corsHeaders }
          );
        }

        const apiKey = body.apiKey || process.env.ANTHROPIC_AUTH_TOKEN || "";
        const baseUrl = process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com";
        const hasActiveApiKey = Boolean(apiKey && !apiKey.includes("inactive"));

        if (hasImage && !hasActiveApiKey && !notes) {
          return Response.json(
            { error: "Image extraction requires an active API key. Paste text or use Voice Memo for offline mode." },
            { status: 400, headers: corsHeaders }
          );
        }

        let extractionResult: { tasks: ActionTask[]; events: CalendarEvent[] } | null = null;
        let source: "llm" | "parser" = "parser";

        // Attempt LLM Extraction if API key is provided
        if (hasActiveApiKey) {
          try {
            const systemPrompt = `You are Chaos-to-Calendar, an expert task extractor and calendar normalizer.
You extract action items with priorities and normalize dates/times relative to the given reference anchor timestamp.

CRITICAL CONTEXT:
- Anchor Timestamp (NOW): ${anchorTimestamp}
- User Timezone: ${timezone}

RULES FOR ACTION ITEMS:
1. ONLY extract actual actionable tasks that contain an actionable verb (e.g. fix, resolve, send, submit, review, schedule, prepare, draft, update, deploy, sync), an assigned person/owner (e.g. "Alice to update..."), or an explicit checklist item.
2. STRICTLY IGNORE document titles, meeting headers, section intros, metadata, and lines ending with colons (e.g. "Team Sync & Sprint Wrap-up Notes:", "Agenda:", "Action Items:", "Meeting Notes:"). These are headers and organizational context, NEVER actionable tasks.
3. Assign priority: "High" (urgent, bugs, near-term deadlines), "Medium" (standard tasks, reviews, syncs), "Low" (backlog, nice-to-haves).

RULES FOR CALENDAR EVENTS:
1. Extract calendar events:
   - For meetings without end time (e.g. "Monday 10 AM"): set duration to 30 minutes.
   - For deadlines (e.g. "due Friday 5 PM"): set 30-minute block ending at the deadline, with title prefixed with "[Deadline]".
   - For date-only items (no time specified): set isAllDay: true and startIso/endIso to "YYYY-MM-DD".
   - For timed events: output full ISO 8601 strings in UTC (e.g. "2026-10-26T10:00:00.000Z").
2. DO NOT create calendar events out of document titles or general meeting headers.

OUTPUT FORMAT: Respond ONLY with a valid JSON object matching this schema with NO markdown codeblocks or extra text:
{
  "tasks": [
    { "id": "t1", "title": "string", "priority": "High" | "Medium" | "Low", "reasoning": "string" }
  ],
  "events": [
    {
      "id": "e1",
      "title": "string",
      "startIso": "ISO 8601 string or YYYY-MM-DD",
      "endIso": "ISO 8601 string or YYYY-MM-DD",
      "isAllDay": boolean,
      "durationMinutes": number,
      "type": "meeting" | "deadline" | "event",
      "description": "optional notes",
      "location": "optional location or link"
    }
  ]
}`;

              const userContent = hasImage
                ? [
                    {
                      type: "image",
                      source: {
                        type: "base64",
                        media_type: imageMimeType as AllowedImageMimeType,
                        data: cleanImageBase64
                      }
                    },
                    {
                      type: "text",
                      text: notes
                        ? `Extract all action items, tasks, and calendar schedules/events from this whiteboard photo or chat screenshot, and combine them with the following notes:\n\n${notes}`
                        : "Extract all action items, tasks, and calendar schedules/events visible in this whiteboard photo or chat screenshot."
                    }
                  ]
                : notes;

              const response = await fetch(`${baseUrl}/v1/messages`, {
              method: "POST",
              signal: AbortSignal.timeout(18000),
              headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
                "Authorization": `Bearer ${apiKey}`,
                "anthropic-version": "2023-06-01"
              },
              body: JSON.stringify({
                model: "claude-3-5-sonnet-20241022",
                max_tokens: 1500,
                system: systemPrompt,
                messages: [{ role: "user", content: userContent }]
              })
            });

            if (response.ok) {
              const data = await response.json();
              const text = data.content?.[0]?.text || "";
              const cleanJson = text.replace(/```json\n?|\n?```/g, "").trim();
              const parsed = JSON.parse(cleanJson);
              const validated = ExtractionResponseSchema.safeParse(parsed);
              if (validated.success) {
                extractionResult = validated.data;
                source = "llm";
              }
            }
          } catch (err) {
            console.warn("LLM extraction failed or timed out, falling back to deterministic parser:", err);
          }
        }

        // If LLM was not used or failed validation, use the deterministic rule engine
        if (!extractionResult) {
          extractionResult = extractWithRuleEngine(notes, anchorDate, timezone);
          source = "parser";
        }

        // Validate final result schema
        const finalValidation = ExtractionResponseSchema.safeParse(extractionResult);
        if (!finalValidation.success) {
          return Response.json(
            { error: "Validation error parsing structured data.", details: finalValidation.error.format() },
            { status: 502, headers: corsHeaders }
          );
        }

        return Response.json({
          tasks: finalValidation.data.tasks,
          events: finalValidation.data.events,
          source,
          anchorTimestamp
        }, { headers: corsHeaders });

      } catch (err) {
        return Response.json(
          { error: "Server error processing notes.", details: String(err) },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    // Serve built frontend static files in production / Docker when dist/ exists
    if (HAS_DIST && req.method === "GET" && !url.pathname.startsWith("/api/")) {
      const requestedPath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const safePath = normalize(requestedPath).replace(/^(\.\.(\/|\\|$))+/, "");
      const filePath = join(DIST_DIR, safePath);
      const file = Bun.file(filePath);

      if (await file.exists()) {
        return new Response(file);
      }

      // SPA fallback to index.html
      return new Response(Bun.file(join(DIST_DIR, "index.html")));
    }

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  }
});

console.log(`Chaos-to-Calendar API server listening on http://localhost:${PORT}`);

