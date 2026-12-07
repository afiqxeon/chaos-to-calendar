import { existsSync } from "node:fs";
import { join, normalize } from "node:path";
import { ActionTask, CalendarEvent, ExtractionResponseSchema } from "./src/types";
import {
  getAppMode,
  listAvailableModels,
  LlmFailureReason,
  LlmProviderError,
  LlmProviderName,
  resolveLlmAdapter,
  testProviderConnection
} from "./src/server/llm-adapters";
import { fetchIcalFeed, IcalProxyError } from "./src/server/ical-proxy";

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

    // Standard CORS headers (include BYOK headers)
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-llm-provider, x-llm-api-key, x-llm-model"
    };

    if (req.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // Health check with APP_MODE and active AI capability status
    if (url.pathname === "/api/health") {
      const appMode = getAppMode();
      const activeAdapter = appMode === "demo" ? resolveLlmAdapter() : null;
      return Response.json(
        {
          status: "ok",
          port: PORT,
          appMode,
          aiEnabled: Boolean(activeAdapter),
          provider: activeAdapter?.provider ?? null
        },
        { headers: corsHeaders }
      );
    }

    // Fetch filtered models for a BYOK provider
    if (url.pathname === "/api/models" && req.method === "POST") {
      try {
        const body = (await req.json().catch(() => ({}))) as {
          provider?: string;
          apiKey?: string;
        };

        const rawProvider = (body.provider || req.headers.get("x-llm-provider") || "gemini").toLowerCase();
        const apiKey = (body.apiKey || req.headers.get("x-llm-api-key") || "").trim();

        if (rawProvider !== "gemini" && rawProvider !== "openai" && rawProvider !== "anthropic") {
          return Response.json(
            { ok: false, error: "Unsupported provider." },
            { status: 400, headers: corsHeaders }
          );
        }

        if (!apiKey) {
          return Response.json(
            { ok: false, error: "API key is required to fetch models." },
            { status: 400, headers: corsHeaders }
          );
        }

        const models = await listAvailableModels(rawProvider as LlmProviderName, apiKey);
        return Response.json({ ok: true, models }, { headers: corsHeaders });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to fetch models.";
        const status = err instanceof LlmProviderError && err.status ? err.status : 502;
        return Response.json(
          { ok: false, error: message },
          { status, headers: corsHeaders }
        );
      }
    }

    // Test BYOK or provider connection
    if (url.pathname === "/api/test-connection" && req.method === "POST") {
      try {
        const body = (await req.json().catch(() => ({}))) as {
          provider?: string;
          apiKey?: string;
          model?: string;
        };

        const rawProvider = (body.provider || req.headers.get("x-llm-provider") || "gemini").toLowerCase();
        const apiKey = (body.apiKey || req.headers.get("x-llm-api-key") || "").trim();

        if (rawProvider !== "gemini" && rawProvider !== "openai" && rawProvider !== "anthropic") {
          return Response.json(
            { ok: false, error: "Unsupported provider.", code: "INVALID_INPUT" },
            { status: 400, headers: corsHeaders }
          );
        }

        if (!apiKey) {
          return Response.json(
            { ok: false, error: "API key is required.", code: "INVALID_INPUT" },
            { status: 400, headers: corsHeaders }
          );
        }

        const provider = rawProvider as LlmProviderName;
        const result = await testProviderConnection(provider, apiKey);

        return Response.json(
          {
            ok: true,
            provider: result.provider,
            models: result.models,
            recommendedModel: result.recommendedModel
          },
          { headers: corsHeaders }
        );
      } catch (err) {
        if (err instanceof LlmProviderError) {
          return Response.json(
            {
              ok: false,
              error: err.message,
              code: err.reason,
              upstreamStatus: err.status
            },
            { status: 200, headers: corsHeaders }
          );
        }
        return Response.json(
          { ok: false, error: "Connection test failed.", code: "ERROR" },
          { status: 200, headers: corsHeaders }
        );
      }
    }

    // Stateless SSRF-protected Private iCal URL proxy
    if (url.pathname === "/api/ical-proxy" && req.method === "POST") {
      try {
        const body = (await req.json()) as { url?: string };
        const icsText = await fetchIcalFeed(body?.url || "");
        return Response.json({ icsText }, { headers: corsHeaders });
      } catch (err) {
        if (err instanceof IcalProxyError) {
          return Response.json(
            { error: err.message },
            { status: err.status, headers: corsHeaders }
          );
        }
        return Response.json(
          { error: "Failed to proxy iCal feed." },
          { status: 500, headers: corsHeaders }
        );
      }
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

        const byokProvider = req.headers.get("x-llm-provider") || undefined;
        const byokApiKey = req.headers.get("x-llm-api-key") || undefined;
        const byokModel = req.headers.get("x-llm-model") || undefined;

        const llmAdapter = resolveLlmAdapter(body.apiKey, {
          provider: byokProvider,
          apiKey: byokApiKey,
          model: byokModel
        });
        const hasActiveApiKey = Boolean(llmAdapter);

        if (hasImage && !hasActiveApiKey && !notes) {
          return Response.json(
            { error: "Image extraction requires an active API key. Paste text or use Voice Memo for offline mode." },
            { status: 400, headers: corsHeaders }
          );
        }

        let extractionResult: { tasks: ActionTask[]; events: CalendarEvent[] } | null = null;
        let source: "llm" | "parser" = "parser";
        let provider: LlmProviderName | undefined;
        let fallbackReason: LlmFailureReason | undefined;
        let failedProvider: LlmProviderName | undefined;

        // Attempt LLM Extraction if a provider adapter is configured
        if (llmAdapter) {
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

PRIVACY PLACEHOLDER RULE:
IMPORTANT: The input may contain privacy placeholders like [EMAIL_1], [PHONE_1], [SECRET_1], etc. You MUST preserve these exact placeholder tokens verbatim inside the relevant event "description" (and task "reasoning" or "title" when contact info is mentioned). Do NOT omit, alter, or strip them.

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

            const text = await llmAdapter.generateJson({
              systemPrompt,
              notes,
              imageBase64: hasImage ? cleanImageBase64 : undefined,
              imageMimeType: hasImage ? (imageMimeType as AllowedImageMimeType) : undefined
            });
            const cleanJson = text.replace(/```json\n?|\n?```/g, "").trim();
            const parsed = JSON.parse(cleanJson);
            const validated = ExtractionResponseSchema.safeParse(parsed);
            if (validated.success) {
              extractionResult = validated.data;
              source = "llm";
              provider = llmAdapter.provider;
            } else {
              fallbackReason = "ERROR";
              failedProvider = llmAdapter.provider;
            }
          } catch (err) {
            if (err instanceof LlmProviderError) {
              fallbackReason = err.reason;
              failedProvider = err.provider;
            } else {
              fallbackReason = "ERROR";
              failedProvider = llmAdapter.provider;
            }
            console.warn(`LLM extraction (${llmAdapter.provider}) failed (${fallbackReason}), checking fallback:`, err);

            // Image-only requests cannot be processed by the text-only local rule engine
            if (hasImage && !hasValidNotes) {
              const status =
                err instanceof LlmProviderError && err.status ? err.status : 502;
              const retryable =
                err instanceof LlmProviderError ? err.retryable : true;
              return Response.json(
                {
                  error:
                    err instanceof Error
                      ? err.message
                      : "AI image extraction failed.",
                  fallbackReason,
                  retryable,
                  failedProvider
                },
                { status, headers: corsHeaders }
              );
            }
          }
        }

        if (!extractionResult && hasImage && !hasValidNotes) {
          return Response.json(
            {
              error: "AI returned invalid structured data for image.",
              fallbackReason: fallbackReason || "ERROR",
              retryable: true,
              failedProvider: failedProvider || llmAdapter?.provider
            },
            { status: 502, headers: corsHeaders }
          );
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
          ...(provider ? { provider } : {}),
          ...(source === "parser" && fallbackReason ? { fallbackReason, failedProvider } : {}),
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

