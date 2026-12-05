---
doc: spec
status: approved
---

# Chaos-to-Calendar — Technical Spec

## How This Works, In Plain Language
Chaos-to-Calendar consists of a single-page React interface running on a local Bun/Vite development setup or unified multi-stage Docker container (`server.ts` serving both `/api/*` and the built `dist/` SPA on port 3001).

When the user enters raw notes, dictates via Web Speech Voice Memo, or attaches a whiteboard/chat image (or loads a sample), the client runs `scrubPii()` locally to mask emails, phone numbers, and API tokens before sending `{ notes, imageBase64, imageMimeType, anchorTimestamp, timezone }` to `POST /api/process`. The backend calls an Anthropic-compatible `/v1/messages` endpoint (with an 18-second timeout and multimodal `content` array when an image is attached) or falls back to a timezone-aware deterministic rule engine (`extractWithRuleEngine` using `Intl.DateTimeFormat`). Both outputs are validated against `ExtractionResponseSchema` via Zod.

On the client, `restorePii()` restores any masked placeholders in `tasks` and `events`. The dashboard displays the engine badge (**AI Mode** or **Offline Rule Mode**), an optional privacy badge (`🛡️ N PII masked locally before AI`), a prioritized task checklist with 1-click Markdown copy, and calendar event cards. Users can optionally load an existing `.ics` calendar file in browser memory via `parseExistingIcs()` to highlight schedule overlaps (`detectConflicts()`) and resolve them in 1 click (`findNextFreeSlot()`), then export single or bundled RFC 5545 `.ics` files via `buildIcsContent()`.

## The Core Journey Through the System
Implements `prd.md > The Core Journey`.

1. **User input / Load Sample:** The user enters text into `NoteInputArea` or clicks "Load Sample", populating the text state.
2. **Submission:** User clicks "Process Notes". The client calls `POST /api/process` with `{ notes, anchorTimestamp, timezone }`.
3. **Backend Parsing & Extraction:** `server.ts` calls the LLM endpoint using the configured `ANTHROPIC_AUTH_TOKEN` and `ANTHROPIC_BASE_URL`.
4. **Validation:** The LLM's response is parsed and checked against `ExtractionSchema` via Zod. If valid, it returns `{ tasks, events }` to the client.
5. **Display:** React state updates:
   - `ActionItemsList` renders priority badges and provides a "Copy as Markdown" button.
   - `CalendarEventsList` renders event cards with date/time, duration, and download triggers.
6. **Export:** Clicking "Download .ics" or "Export All (.ics)" calls `generateIcs(events)`, constructing an RFC 5545 Blob with `text/calendar;charset=utf-8` MIME type and initiating a native download.

## Stack
- **Runtime & Package Manager:** **Bun** (v1.3.14) — high performance TypeScript runtime and package manager.
  - Rationale: Pre-installed in the environment, runs TypeScript natively, zero compilation delays.
- **Frontend Framework:** **React 18 / 19** with **Vite** & TypeScript.
  - Docs: [Vite](https://vitejs.dev/), [React](https://react.dev/)
  - Rationale: Instant HMR, minimal overhead, standard fullstack developer ergonomics.
- **Styling:** **Tailwind CSS** (dark Linear/Raycast theme).
  - Docs: [Tailwind CSS](https://tailwindcss.com/)
- **Backend API:** Native **Bun.serve** on port 3001, proxied by Vite (`/api -> http://localhost:3001`).
  - Rationale: Single-file micro-server, no heavy backend framework required.
- **Schema Validation:** **Zod**.
  - Docs: [Zod](https://zod.dev/)
  - Rationale: Strict runtime type checking on LLM structured JSON output.
- **Testing & Verification:** **Bun Test** (`bun test`).
  - Rationale: Native test runner used to verify RFC 5545 calendar compliance prior to UI assembly.

## Where It Runs and How Someone Tries It
- **Runtime:** Local development environment.
- **Environment Requirements:**
  - `bun` (available at `/home/afiqxeon/.bun/bin/bun`).
  - Environment variables: `ANTHROPIC_AUTH_TOKEN` and `ANTHROPIC_BASE_URL` (configured in shell environment).
- **Start Command:**
  - **Docker (Recommended for Production / Fedora):** `docker compose up -d --build` (serves both UI and API at `http://localhost:3001`).
  - **Local Dev:**
    - Backend: `bun run server` (runs API on `http://localhost:3001`).
    - Frontend: `bun run dev` (runs Vite UI on `http://localhost:5173`).
- **Demo Recording Workflow:**
  1. Open browser to `http://localhost:5173`.
  2. Click "Load Sample".
  3. Click "Process Notes".
  4. View extracted tasks and calendar cards.
  5. Click "Export All (.ics)" and open downloaded `.ics` file in system calendar.

## Look and Feel
Carried forward from `prd.md > Look and Feel` and `scope.md > Inspiration & Identity`:
- **Palette:** Deep dark zinc background (`bg-zinc-950`), border accents (`border-zinc-800`), crisp white headings (`text-zinc-100`), muted body text (`text-zinc-400`).
- **Accents:** Emerald (`bg-emerald-500/10 text-emerald-400 border-emerald-500/20`) for positive actions/downloads; Cyan (`bg-cyan-500/10 text-cyan-400 border-cyan-500/20`) for calendar events; Rose/Amber/Slate for High/Medium/Low priority badges.
- **Typography:** Clean sans-serif with monospace font for dates, durations, and `.ics` file badges.

## Components

### `NoteInputArea`
Implements `prd.md > Note Ingestion, Multimodal Input & Validation`.
- Controlled textarea with drag-and-drop and `onPaste` image capture.
- Word counter indicator and 3-scenario sample preset dropdown.
- **Attach Image** button + thumbnail preview with remove (`X`) for PNG/JPEG/WEBP (max 4MB).
- **Voice Memo** button using browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) with pulsing `"Listening..."` state and clean disabled fallback.
- **Process Notes** primary button enabled when text is entered or an image is attached.

### `ActionItemsList`
Implements `prd.md > Action Item Extraction & Prioritization`.
- Displays list of parsed tasks with `High`, `Medium`, and `Low` priority badges.
- "Copy as Markdown" button that writes formatted GFM checklists to the system clipboard with toast feedback.
- Empty state message if no tasks are found.

### `CalendarEventsList`
Implements `prd.md > Calendar Event Extraction & Normalization` and `prd.md > Client-Side RFC 5545 .ics Generation & Conflict Engine`.
- Header **"Check Conflicts (.ics)"** upload/drop control with loaded event count and clear action.
- Renders extracted events as clean cards showing title, time window, duration badge, and optional location.
- Conflict warning banner on overlapping cards with 1-click **"Move to Next Free Slot"** button.
- Individual "Download .ics" button on each card and global "Export All (.ics)" action in card header.

### `PiiScrubberService` (`src/utils/privacy.ts`)
Implements `prd.md > On-Device PII Scrubber & Privacy Badge`.
- `scrubPii(text)` masks emails (`[EMAIL_n]`), phones (`[PHONE_n]`), and API secrets/tokens (`[SECRET_n]`) on-device.
- `restorePii(data, map)` recursively restores masked tokens across `tasks` and `events`.

### `ConflictEngineService` (`src/utils/conflict.ts`)
Implements `prd.md > Client-Side RFC 5545 .ics Generation & Conflict Engine`.
- `parseExistingIcs(icsText)` parses `VEVENT` blocks (`YYYYMMDDTHHMMSSZ` and `VALUE=DATE`) in browser memory.
- `detectConflicts(newEvents, existingEvents)` identifies overlapping intervals per `event.id`.
- `findNextFreeSlot(event, existingEvents)` computes the nearest conflict-free slot within `08:00–18:00` work hours.

### `IcsGeneratorService` (`src/utils/ics.ts`)
Implements `prd.md > Client-Side RFC 5545 .ics Generation & Conflict Engine`.
- Formats dates to RFC 5545 UTC / date-only strings (`YYYYMMDDTHHMMSSZ` or `VALUE=DATE:YYYYMMDD`) with automatic `+1 day` exclusivity guardrail for all-day events.
- Enforces proper `\r\n` line endings and special character escaping.
- Wraps output into a downloadable `Blob` and triggers automatic browser download link.

### `NotesProcessingApi` (`server.ts`)
Implements `prd.md > Note Ingestion, Multimodal Input & Validation`.
- Exposes `POST /api/process` accepting `{ notes, imageBase64?, imageMimeType?, anchorTimestamp, timezone }` and `GET /api/health`.
- Serves built `dist/` static assets in production/Docker when `dist/index.html` exists.
- Injects `anchorTimestamp` and `timezone` into system prompt and deterministic `extractWithRuleEngine` (`Intl.DateTimeFormat`).
- Sends multimodal `content` array (`image` + `text`) to `${ANTHROPIC_BASE_URL}/v1/messages` with `AbortSignal.timeout(18000)`, validating output with Zod `ExtractionResponseSchema`.

## Data Model

```typescript
import { z } from "zod";

export const ActionTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  priority: z.enum(["High", "Medium", "Low"]),
  reasoning: z.string().optional()
});

export const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startIso: z.string(),
  endIso: z.string(),
  isAllDay: z.boolean(),
  durationMinutes: z.number(),
  description: z.string().optional(),
  location: z.string().optional(),
  type: z.enum(["meeting", "deadline", "event"])
});

export const ExtractionResponseSchema = z.object({
  tasks: z.array(ActionTaskSchema),
  events: z.array(CalendarEventSchema)
});

export type ActionTask = z.infer<typeof ActionTaskSchema>;
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;
export type ExtractionResponse = z.infer<typeof ExtractionResponseSchema>;
```

## File Structure

```
poc-basics-hackathon/
├── devpost/                         # Course documentation
│   ├── learner-profile.md
│   ├── scope.md
│   ├── prd.md
│   ├── spec.md
│   └── checklist.md                 # Generated in 5-build
├── src/
│   ├── components/
│   │   ├── Header.tsx               # App branding & links
│   │   ├── NoteInputArea.tsx        # Text input & sample loader
│   │   ├── ActionItemsList.tsx      # Task list & copy-markdown
│   │   └── CalendarEventsList.tsx   # Event cards & .ics downloads
│   ├── utils/
│   │   ├── ics.ts                   # Pure RFC 5545 generator
│   │   ├── privacy.ts               # On-device PII scrubber & restorer
│   │   ├── conflict.ts              # Client-side .ics parser & slot finder
│   │   └── samples.ts               # Sample test notes
│   ├── types.ts                     # TypeScript interfaces & Zod schemas
│   ├── App.tsx                      # Main container & state management
│   ├── main.tsx                     # React root mount
│   └── index.css                    # Tailwind CSS imports & base styles
├── tests/
│   ├── ics.test.ts                  # Dedicated RFC 5545 unit validation tests
│   ├── privacy.test.ts              # On-device PII scrubber unit tests
│   └── conflict.test.ts             # Client-side conflict engine unit tests
├── Dockerfile                       # Multi-stage oven/bun:1-alpine build & runtime
├── docker-compose.yml               # Production container orchestration
├── .dockerignore                    # Docker build context exclusions
├── server.ts                        # Bun micro-server (API + static dist/)
├── vite.config.ts                   # Vite bundler config with API proxy
├── tailwind.config.js               # Tailwind CSS theme configuration
├── postcss.config.js                # PostCSS config
├── package.json                     # Bun / Node package definitions
├── tsconfig.json                    # TypeScript compiler options
└── .gitignore                       # Git ignore rules
```

## External Services and Dependencies
- **LLM API Service:**
  - Endpoint: `${ANTHROPIC_BASE_URL}/v1/messages`
  - Authentication: `Bearer ${ANTHROPIC_AUTH_TOKEN}`
  - Payload: Model instruction with anchor date and strict JSON system prompt.
  - Fallback: Graceful error response with descriptive message if endpoint fails or network drops.
- **Client Dependencies:**
  - `react`, `react-dom`
  - `lucide-react` (clean icons for copy, calendar, download, checkmarks)
  - `clsx`, `tailwind-merge` (clean CSS class composition)
- **Backend Dependencies:**
  - `zod` (runtime schema validation)

## Important Failure Modes
1. **LLM Output Malformed / Non-JSON:** Server catches JSON parse errors and Zod validation failures; returns clean `502 Bad Gateway` with `"Unable to parse structured tasks from AI response. Please retry."`
2. **Invalid Date Calculations from LLM:** Client checks `isNaN(Date.parse(startIso))`. If invalid, falls back to raw date string or flags event safely rather than generating a broken `.ics` timestamp.
3. **Network / Server Down:** Frontend displays an inline dismissible alert banner with a "Retry" button.

## What Was Simplified and Why
- **Native Bun Server + Vite Proxy** instead of a full Next.js fullstack framework: avoids heavy build churn, complex routing, and deployment baggage while remaining blazing fast on Bun.
- **Pure Client-Side RFC 5545 Generator** instead of server calendar packages: removes server dependencies, enables instant local downloads, and keeps calendar data 100% private.
- **Single-File Server (`server.ts`)** instead of complex multi-layered backend: satisfies PoC size while isolating API keys and schema validation.

## Decisions and Open Issues
- **Explicit RFC 5545 Unit Verification:** Confirmed that prior to building the full UI in `5-build`, we will write and pass `tests/ics.test.ts` verifying RFC 5545 CRLF endings, calendar wrapping, date formatting, and all-day flags to ensure zero drift.
- **No Unresolved Consequential Issues:** Stack, architecture, schemas, and verification plan are fully determined.

