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
import {
  alignExtractionWeekdays,
  applyCompletenessSafeguard,
  applyDueAtFallback,
  extractWithRuleEngine,
  normalizeTimezoneOffsetGuard,
  sanitizeExtractionResult
} from "./src/utils/extraction";

const PORT = Number(process.env.PORT) || 3001;
const DIST_DIR = join(process.cwd(), "dist");
const HAS_DIST = existsSync(join(DIST_DIR, "index.html"));
const ALLOWED_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4MB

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

CRITICAL TIMEZONE RULE:
- Anchor Timestamp (NOW): ${anchorTimestamp}
- User Local Timezone: ${timezone}
- Unless the notes specify an explicit timezone, ALL times in the notes are in the user's LOCAL timezone (${timezone}).
- You MUST either return ISO 8601 timestamps with the user's local offset (e.g. "2026-12-09T15:00:00+07:00" for 3 PM in Asia/Jakarta) OR convert from ${timezone} to UTC accurately (e.g. 3 PM Asia/Jakarta = "2026-12-09T08:00:00.000Z").
- NEVER label a local wall-clock hour directly with "Z" (e.g. do NOT write "15:00:00Z" for 3 PM Asia/Jakarta).

COMPLETENESS RULE:
- Extract ALL actionable items from the notes — NEVER skip any bullet point or sentence.
- EVERY distinct bullet point or work clause (including tasks WITHOUT an explicit date/deadline, e.g. "Prepare internal pricing review and follow up with legal ops before kickoff") MUST be its own separate item in "tasks" — NEVER merge a separate task into another task's "reasoning".
- Every meeting, call, or appointment with an explicit day/time (e.g. "Wednesday 3 PM") MUST be included in "events".
- Every deliverable or work item MUST be included in "tasks" (with "dueAt" populated if it has a deadline, without duplicating into "events").

RULES FOR ACTION ITEMS (TASKS + DEADLINES):
1. Extract ALL actionable work/deliverables into "tasks", INCLUDING tasks with deadlines (e.g. "Send SOW due Friday 5 PM", "Pay invoice by Friday 5 PM", "Fix login bug by tomorrow 2 PM").
2. When a task has a deadline/due date, populate "dueAt" as an ISO 8601 UTC timestamp (e.g. "2026-12-11T17:00:00.000Z") on that task — NEVER duplicate a task deadline into "events".
3. STRICTLY IGNORE document titles, meeting headers, section intros, metadata, and lines ending with colons (e.g. "Team Sync & Sprint Wrap-up Notes:", "Agenda:", "Action Items:", "Meeting Notes:").
4. Assign priority: "High" (urgent, bugs, near-term deadlines), "Medium" (standard tasks, reviews, syncs), "Low" (backlog, nice-to-haves).
5. For "reasoning", write ONLY one concise user-facing sentence (max 15 words) explaining the task context or priority. NEVER include step-by-step math, UTC conversions, timestamps, or internal monologue like "Wait" or "Let's check".

RULES FOR CALENDAR EVENTS (MEETINGS / CALLS / SESSIONS ONLY):
1. "events" MUST ONLY contain real time-bound schedule blocks (meetings, calls, appointments, interviews, live sessions). Do NOT put standalone task deadlines in "events".
   - For meetings/calls without an explicit end time (e.g. "Monday 10 AM"): set duration to 30 minutes.
   - For date-only schedule items (no time specified): set isAllDay: true and startIso/endIso to "YYYY-MM-DD".
   - For timed events: output full ISO 8601 strings in UTC (e.g. "2026-10-26T10:00:00.000Z").
2. DO NOT create calendar events out of document titles, general meeting headers, or task deadlines.

PRIVACY PLACEHOLDER RULE:
IMPORTANT: The input may contain privacy placeholders like [EMAIL_1], [PHONE_1], [SECRET_1], etc. You MUST preserve these exact placeholder tokens verbatim inside the relevant event "description" (and task "reasoning" or "title" when contact info is mentioned). Do NOT omit, alter, or strip them.

OUTPUT FORMAT: Respond ONLY with a valid JSON object matching this schema with NO markdown codeblocks or extra text:
{
  "tasks": [
    { "id": "t1", "title": "string", "priority": "High" | "Medium" | "Low", "reasoning": "string", "dueAt": "optional ISO 8601 UTC string" }
  ],
  "events": [
    {
      "id": "e1",
      "title": "string",
      "startIso": "ISO 8601 string or YYYY-MM-DD",
      "endIso": "ISO 8601 string or YYYY-MM-DD",
      "isAllDay": boolean,
      "durationMinutes": number,
      "type": "meeting" | "event",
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
              const issueSummary = validated.error.issues
                .map(i => `${i.path.join(".") || "root"}: ${i.message}`)
                .join("; ");
              console.warn(`LLM schema validation failed (${llmAdapter.provider}): ${issueSummary}`);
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
            const safeMsg = err instanceof Error ? err.message : "Unknown provider error";
            console.warn(`LLM extraction (${llmAdapter.provider}) failed (${fallbackReason}): ${safeMsg}`);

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

        // Deterministic post-processing guard, timezone offset check, weekday alignment, dueAt fallback & completeness safeguard
        if (source === "llm") {
          extractionResult = normalizeTimezoneOffsetGuard(extractionResult, notes, timezone);
          extractionResult = alignExtractionWeekdays(extractionResult, notes, anchorDate, timezone);
          extractionResult = applyDueAtFallback(extractionResult, notes, anchorDate, timezone);
        }
        extractionResult = sanitizeExtractionResult(extractionResult);
        if (source === "llm") {
          extractionResult = applyCompletenessSafeguard(
            extractionResult,
            notes,
            anchorDate,
            timezone
          );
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
        const isUnstableEntry = safePath === "index.html" || safePath === "sw.js";
        return new Response(
          file,
          isUnstableEntry
            ? { headers: { "Cache-Control": "no-cache, no-store, must-revalidate" } }
            : undefined
        );
      }

      // SPA fallback to index.html
      return new Response(Bun.file(join(DIST_DIR, "index.html")), {
        headers: { "Cache-Control": "no-cache, no-store, must-revalidate" }
      });
    }

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  }
});

console.log(`Chaos-to-Calendar API server listening on http://localhost:${PORT}`);

