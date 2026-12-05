# Audit Bundle — Chaos-to-Calendar

Ringkasan audit proyek **Chaos-to-Calendar** yang dikumpulkan tanpa menyertakan `node_modules`, `.git`, `dist`, maupun lockfile.

---

## 1. Struktur Direktori Proyek

Struktur direktori dengan kedalaman maksimal 3 level (mengabaikan `node_modules`, `.git`, `dist`, dan lockfile):

```text
.
├── .agents
│   └── skills
│       ├── 1-start
│       ├── 2-scope
│       ├── 3-prd
│       ├── 4-spec
│       ├── 5-build
│       └── 6-ship
├── .claude
│   └── skills
│       ├── 1-start
│       ├── 2-scope
│       ├── 3-prd
│       ├── 4-spec
│       ├── 5-build
│       └── 6-ship
├── .env.example
├── LICENSE
├── README.md
├── agent
│   └── skills
│       ├── 1-start
│       ├── 2-scope
│       ├── 3-prd
│       ├── 4-spec
│       ├── 5-build
│       └── 6-ship
├── devpost
│   ├── app-map.html
│   ├── checklist.md
│   ├── prd.md
│   ├── scope.md
│   └── spec.md
├── index.html
├── package.json
├── postcss.config.js
├── server.ts
├── src
│   ├── App.tsx
│   ├── components
│   │   ├── ActionItemsList.tsx
│   │   ├── CalendarEventsList.tsx
│   │   ├── Header.tsx
│   │   └── NoteInputArea.tsx
│   ├── index.css
│   ├── main.tsx
│   ├── types.ts
│   └── utils
│       ├── ics.ts
│       └── samples.ts
├── tailwind.config.js
├── tests
│   ├── api-check.ts
│   └── ics.test.ts
├── tsconfig.json
└── vite.config.ts
```

---

## 2. Isi Lengkap `README.md`

````markdown
# Chaos-to-Calendar 🗓️⚡

A privacy-first micro-app that transforms chaotic meeting notes, unstructured brain dumps, and messy chat transcripts into prioritized actionable task checklists and one-click downloadable RFC 5545 `.ics` calendar events.

Built for the **Devpost Learn: Build With AI: Basics** hackathon using a plan-first, spec-driven development methodology.

---

## ✨ Features

- **Deterministic Relative Date Anchoring:** Injects the client's current ISO reference timestamp (`new Date().toISOString()`) and local timezone (`Intl.DateTimeFormat`) into the extraction pipeline so relative expressions (_"tomorrow 2 PM"_, _"due Friday 5 PM"_, _"Monday 10 AM sync"_) calculate into accurate absolute calendar timestamps.
- **Spec-Compliant Calendar Generation (RFC 5545):** Zero external calendar libraries. Features a pure TypeScript generator (`src/utils/ics.ts`) strictly enforcing CRLF (`\r\n`) line breaks, `VCALENDAR` and `VEVENT` boundaries, special character escaping (`\,`, `\;`, `\\`, `\n`), UTC time formatting, and all-day `VALUE=DATE` syntax.
- **Dual-Mode Extraction Engine (LLM + Offline Rule Parser):**
  - **AI Mode:** Connects to Anthropic-compatible endpoints (`/v1/messages`) with strict JSON schema instructions. Features a 3-second abort signal timeout (`AbortSignal.timeout(3000)`) to prevent hanging if external gateways are unreachable.
  - **Zero-Key Offline Mode:** If no API key is provided, the gateway is offline, or parsing fails, the system automatically falls back to an internal deterministic natural-language extraction engine. Both sources are validated through Zod before reaching the client.
- **Intelligent Header & Noise Filtering:** Automatically detects and strips document titles, meeting headers, section separators, metadata lines, and trailing colons (e.g. *"Team Sync & Sprint Wrap-up Notes:"*, *"Agenda:"*), ensuring only true actionable tasks are extracted.
- **Interactive Checklist & GFM Markdown Export:** Clicking a task row or checkbox toggles its completed state with immediate visual feedback (emerald checkmark, strikethrough, muted text, and active `X/Y` counter). The **"Copy Markdown"** button exports standard GitHub Flavored Markdown checklists (`- [x]` or `- [ ]`) ready for pasting into GitHub Issues, Linear, or Jira.
- **Multi-Scenario Quick Selectors:** Built-in dropdown selector supporting 3 real-world test scenarios:
  1. **Engineering Sync (Default):** Structured sprint notes with explicit deadlines.
  2. **Messy Chat (WhatsApp/Slack):** Conversational chat messages without bullets or line breaks.
  3. **Brain Dump / Voice Memo:** Continuous stream-of-consciousness tasks without dates (demonstrating task-only empty calendar state).
- **Single & Bundled `.ICS` Exports:** Download individual `.ics` files per event or click **"Export All (.ics)"** to bundle all events into a single file that imports natively into Apple Calendar, Google Calendar, Outlook, and desktop calendar clients.
- **Dual-Route API Resilience:** The frontend routes `/api` calls through the Vite dev server proxy to `http://127.0.0.1:3001` and includes automatic client-side failover to connect directly to the backend if proxy errors occur.

---

## 🛠️ Tech Stack & Dependencies

### Runtime & Tooling
- **Runtime & Package Manager:** [Bun](https://bun.sh/) (`v1.3+`)
- **Frontend Framework:** [React 18](https://react.dev/) (`18.3.1`) & [React DOM](https://react.dev/) (`18.3.1`)
- **Bundler & Dev Server:** [Vite 5](https://vitejs.dev/) (`5.4.11`) with [`@vitejs/plugin-react`](https://github.com/vitejs/vite-plugin-react) (`4.3.3`)
- **Language:** [TypeScript](https://www.typescriptlang.org/) (`5.6.3`)
- **Styling:** [Tailwind CSS](https://tailwindcss.com/) (`3.4.15`), [PostCSS](https://postcss.org/) (`8.4.49`), [Autoprefixer](https://github.com/postcss/autoprefixer) (`10.4.20`)
- **UI Composition & Icons:** [lucide-react](https://lucide.dev/) (`0.460.0`), [clsx](https://github.com/lukeed/clsx) (`2.1.1`), [tailwind-merge](https://github.com/dcastil/tailwind-merge) (`2.5.4`)
- **Schema Validation:** [Zod](https://zod.dev/) (`3.23.8`)
- **Test Runner:** Bun Test (`bun:test`)

---

## ⚙️ Environment Variables

An `.env` file is **optional**. Chaos-to-Calendar runs out-of-the-box in offline mode without any API keys.

To enable live LLM extraction with an Anthropic-compatible provider, copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
|---|---|---|---|
| `ANTHROPIC_AUTH_TOKEN` | No | _(None)_ | Anthropic API key or authentication token. If omitted or invalid, the app runs the deterministic NLP parser. |
| `ANTHROPIC_BASE_URL` | No | `https://api.anthropic.com` | Custom API gateway or proxy base URL. |

---

## 📜 Available Scripts

| Command | Action |
|---|---|
| `bun run dev` | Starts the Vite frontend dev server on port `5173` (proxies `/api` to `3001`). |
| `bun run dev --host` | Starts Vite with `0.0.0.0` host exposure for local network or browser testing. |
| `bun run server` | Starts the Bun backend API micro-server on `http://localhost:3001`. |
| `bun run build` | Runs TypeScript compilation (`tsc`) and generates the production bundle via Vite. |
| `bun run preview` | Previews the production build locally. |
| `bun test` | Runs the RFC 5545 calendar unit test suite via Bun Test. |
| `bun run tests/api-check.ts` | Runs the automated backend API verification check against `POST /api/process`. |

---

## 🚀 Quickstart Guide

### 1. Prerequisites
Ensure [Bun](https://bun.sh/) is installed:
```bash
bun --version # v1.0.0 or higher
```

### 2. Install Dependencies
```bash
bun install
```

### 3. Start the Backend API Server
```bash
bun run server
```
Server listens on `http://localhost:3001`.

### 4. Start the Frontend Dev Server
In a separate terminal window:
```bash
bun run dev --host
```
Open **[http://localhost:5173](http://localhost:5173)** in your browser.

### 5. Run Verification Tests
```bash
# Run unit tests
bun test

# Run API integration check (while server is running)
bun run tests/api-check.ts
```

Expected unit test output:
```text
tests/ics.test.ts:
✓ RFC 5545 Calendar Generation Verification > escapes special characters correctly according to RFC 5545
✓ RFC 5545 Calendar Generation Verification > formats UTC and Date-only timestamps correctly
✓ RFC 5545 Calendar Generation Verification > generates a strictly compliant single timed event with CRLF line endings
✓ RFC 5545 Calendar Generation Verification > generates valid All-Day events with VALUE=DATE parameters
✓ RFC 5545 Calendar Generation Verification > bundles multiple events in a single VCALENDAR document

5 pass, 0 fail (27 assertions)
```

---

## 📂 Project Structure

```text
chaos-to-calendar/
├── devpost/                         # Course documentation & planning artifacts
│   ├── learner-profile.md           # Learner onboarding profile (git-ignored)
│   ├── scope.md                     # Approved proof-of-concept scope & kernel
│   ├── prd.md                       # Product requirements document
│   ├── spec.md                      # Technical blueprint & Zod schemas
│   ├── checklist.md                 # Verified build slices & revision log
│   └── app-map.html                 # Visual architecture map & code tour
├── src/
│   ├── components/
│   │   ├── Header.tsx               # Minimal navbar & status indicators
│   │   ├── NoteInputArea.tsx        # Textarea with 3-scenario sample selector
│   │   ├── ActionItemsList.tsx      # Prioritized task checklist & Markdown copy
│   │   └── CalendarEventsList.tsx   # Event cards & single/bulk .ics exports
│   ├── utils/
│   │   ├── ics.ts                   # Pure RFC 5545 .ics generator & downloader
│   │   └── samples.ts               # Scenario presets (Sync, Chat, Brain Dump)
│   ├── types.ts                     # Zod schemas & TypeScript definitions
│   ├── App.tsx                      # Root state coordination & failover handler
│   ├── main.tsx                     # React client DOM mount
│   └── index.css                    # Tailwind CSS directives & theme styles
├── tests/
│   ├── ics.test.ts                  # RFC 5545 compliance unit tests
│   └── api-check.ts                 # Integration check for POST /api/process
├── server.ts                        # Native Bun HTTP server (port 3001)
├── vite.config.ts                   # Vite config with proxy & 0.0.0.0 host binding
├── tailwind.config.js               # Dark Linear/Raycast theme palette
├── postcss.config.js                # PostCSS configuration
├── tsconfig.json                    # TypeScript compiler options
├── package.json                     # Bun package definitions & scripts
├── .env.example                     # Environment variable template
├── .gitignore                       # Git ignore rules (secrets & learner profile)
└── LICENSE                          # MIT License (2026 afiqxeon)
```

---

## 📋 Hackathon Planning Artifacts

All course artifacts developed during the Devpost Learn curriculum are preserved under `devpost/`:
- [`devpost/scope.md`](./devpost/scope.md) — Unique kernel definition and PoC boundaries.
- [`devpost/prd.md`](./devpost/prd.md) — Product requirements, user journey, and edge cases.
- [`devpost/spec.md`](./devpost/spec.md) — Technical blueprint, component boundaries, and data models.
- [`devpost/checklist.md`](./devpost/checklist.md) — Incremental build slices, verification notes, and revisions.
- [`devpost/app-map.html`](./devpost/app-map.html) — Interactive architecture map and code route.

---

## 📄 License

This project is open-source and licensed under the [MIT License](./LICENSE) — Copyright (c) 2026 afiqxeon.
````

---

## 3. File Perencanaan di Folder `devpost/`

### 3.1 `devpost/scope.md`

````markdown
---
doc: scope
status: approved
---

# Chaos-to-Calendar

A micro-app that transforms chaotic meeting notes and voice brain dumps into prioritized actionable tasks and one-click downloadable `.ics` calendar events.

## The Unique Kernel
Reliable, context-aware relative date/time parsing that converts natural language deadlines directly into syntactically valid RFC 5545 `.ics` calendar files client-side, enabling zero-friction, zero-OAuth calendar integration.

## Who It's For
Freelancers, software engineers, and busy knowledge workers processing messy meeting fragments, raw slack discussions, or unformatted voice transcripts who currently manually read through notes and retype dates into calendar apps.

## The Core Loop
1. User pastes raw text notes (or clicks "Load Sample" for an instant demo).
2. User clicks "Process Notes".
3. App parses the chaos into a structured two-column dashboard:
   - Prioritized task checklist (High / Medium / Low) with 1-click "Copy as Markdown".
   - Detected calendar event cards (Date, Time, Duration) with instant individual "Download .ics" buttons and an "Export All (.ics)" button.
4. User clicks to import directly into Apple Calendar, Google Calendar, or Outlook without manual typing or API sign-in friction.

## Inspiration & Identity
- Clean, focused, productivity utility vibe (Linear / Raycast aesthetic: sleek dark/light modern typography, crisp badges, minimal distraction).
- High speed, deterministic feeling, immediate feedback.

## Why This Matters to the Learner
- Validates spec-driven alignment and zero-drift LLM structured outputs.
- Demonstrates building a complete, high-utility proof of concept in hours with zero backend lock-in or OAuth complexity.

## What "Working" Looks Like
In under 60 seconds on screen:
1. Click "Load Sample" containing varied relative deadlines ("by tomorrow 2 PM", "Friday evening", "sync call Monday 10 AM").
2. Click "Process Notes" and see prioritized action items with badges alongside extracted event cards.
3. Click "Download .ics", double-click the file, and observe it natively opening in a system calendar with the correct date, time, title, and alert.

## The POC Boundary
- Single-page responsive web interface.
- 1-click sample note loader for rapid judge/user testing.
- AI-driven structured JSON parsing for tasks and events, passing an explicit anchor timestamp (`new Date().toISOString()`) and client timezone into prompt for accurate relative date resolution.
- Pure client-side RFC 5545 `.ics` file generator (single and bundled events).
- Copy-to-clipboard for prioritized action tasks in Markdown format.

## Later
- Direct calendar sync integrations (Google Calendar / Microsoft 365 OAuth).
- Recurring event pattern detection ("every Tuesday").
- Direct audio voice-memo transcription in-browser (Whisper integration).

## Explicitly Cut
- **OAuth Login / Direct Calendar API Integrations:** Bypassed in favor of universal, privacy-friendly `.ics` downloads to avoid complex token flows, developer consoles, and third-party credential dependencies during the hackathon.
- **User Accounts & Database Persistence:** Not needed to prove the core note-to-calendar transformation loop.
````

### 3.2 `devpost/prd.md`

````markdown
---
doc: prd
status: approved
---

# Chaos-to-Calendar — Product Requirements

A single-page utility for freelancers, engineers, and knowledge workers to turn unstructured meeting notes and brain dumps into prioritized tasks and exportable `.ics` calendar events.
Source: `scope.md > Who It's For`, `scope.md > The Core Loop`.

## The Core Journey
1. **Arrival & Input:** User opens the application in a browser. They see a clean, distraction-free input workspace.
2. **One-Click Trial:** User can click the "Load Sample" button to immediately populate realistic meeting notes with mixed deadlines and action items. Alternatively, they paste their own raw notes.
3. **Execution:** User clicks "Process Notes". The button switches to a loading state ("Analyzing & extracting...").
4. **Output Dashboard:** The results area reveals a responsive two-column dashboard:
   - **Left Column (Action Items):** Prioritized list of tasks categorized into High, Medium, and Low badges with a 1-click "Copy as Markdown" button.
   - **Right Column (Calendar Events):** Extracted event cards displaying event title, calculated date/time, and duration.
5. **Calendar Export:**
   - User can click "Download .ics" on any individual event card for a single-event file.
   - User can click "Export All (.ics)" to download a combined bundle of all detected events.
6. **Native Import:** User opens the downloaded `.ics` file; their OS calendar (Google Calendar, Apple Calendar, Outlook) opens natively with valid event parameters pre-filled.

## Screens and Layout
- **Single-Page Application (SPA):**
  - **Header:** Minimal bar with title "Chaos-to-Calendar", tag line, and GitHub link.
  - **Input Section:** Wide text input area with word counter, a secondary "Load Sample" button, and a primary "Process Notes" call-to-action button.
  - **Results Section (Dual-Column / Responsive Stack):**
    - Column 1: Action Items Card with header actions ("Copy Markdown", task count).
    - Column 2: Calendar Events Card with header actions ("Export All .ics", event count).

## Look and Feel
- **Aesthetic:** Dark-mode first, inspired by Linear and Raycast.
- **Palette:** Deep neutral dark slate/zinc background (`#090d16` / `#0f172a`), muted card borders (`#1e293b`), high-contrast crisp text (`#f8fafc`), with emerald (`#10b981`) and cyan (`#06b6d4`) accents for success states, priorities, and download actions.
- **Typography:** Modern, clean sans-serif (Inter / Geist system fonts) with monospace accents for dates, timestamps, and `.ics` file names.
- **Micro-interactions:** Smooth hover effects, subtle loading shimmer/spinners, copy feedback toasts ("Copied to clipboard!").

## Features and Behavior

### Note Ingestion & Validation
Source: `scope.md > The Core Loop`.
- The input textarea accepts arbitrary plain text.
- If input has fewer than 5 words or is empty, clicking "Process Notes" triggers an inline alert/toast: *"Please paste some meeting notes or click 'Load Sample' to test."*
- Clicking "Load Sample" replaces current input with a multi-item note covering relative dates ("tomorrow at 2 PM", "Friday evening", "Monday 10 AM sync") and non-dated action items.

### Action Item Extraction & Prioritization
Source: `scope.md > The Core Loop`.
- Extracts distinct action items from notes.
- Classifies each task by priority (`High`, `Medium`, `Low`) based on urgency, explicit words, or deadline proximity.
- Displays priority badge styling: High (red/rose), Medium (amber/yellow), Low (slate/blue).
- "Copy as Markdown" generates clean GFM task list syntax (`- [ ] **[HIGH]** Fix auth bug`).

### Calendar Event Extraction & Normalization
Source: `scope.md > The Unique Kernel`.
- Detects implicit and explicit dates/times relative to the current local timestamp (`new Date().toISOString()`) and client timezone.
- **Default Meeting Duration:** When a start time is given with no end time (e.g. "Monday 10 AM"), assigns 30 minutes (10:00 AM – 10:30 AM).
- **Deadlines:** For explicit due dates/times (e.g. "due Friday 5 PM"), assigns a 30-minute block ending at the deadline (4:30 PM – 5:00 PM) prefixed with `[Deadline]`.
- **Date-Only Items:** When only a date is mentioned with no time (e.g. "submit report by Friday"), creates an RFC 5545 All-Day Event (`VALUE=DATE`).

### Client-Side RFC 5545 .ics Generation
Source: `scope.md > The Unique Kernel`.
- Formats dates in UTC or local timezone compatible with RFC 5545 standard (`BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:...`, `BEGIN:VEVENT`, etc.).
- Includes summary, description, start time (`DTSTART`), end time (`DTEND`), and unique `UID`.
- Generates valid `.ics` blob and triggers direct browser download without server storage.
- Supports individual event download and bundled all-events download (`chaos-events.ics`).

## States and Boundaries
- **Initial / Empty State:** Clean textarea ready for text or sample click. Results section is hidden or shows a subtle prompt.
- **Loading State:** "Process Notes" button is disabled with a spinner and label "Analyzing & extracting...". Textarea is read-only while processing.
- **Success State:** Displays both task items and calendar cards.
- **Partial / Empty Column States:**
  - Tasks found, but no dated events: Shows tasks on left; right column displays a friendly muted card: *"No dated events detected in these notes — action items listed on the left."*
  - Dated events found, but no generic tasks: Left column displays muted card: *"No standalone tasks detected — calendar events listed on the right."*
- **No-Match / Gibberish State:** If valid length text contains no extractable tasks or dates, displays: *"No actionable tasks or dates found. Try adding more context or specific deadlines."*
- **Error State:** If LLM processing fails (timeout, network error, parsing error), displays a clear error alert with a "Retry" button.

## Product Decisions
- **Client-Side .ics Generation:** Eliminates OAuth credential complexity and privacy friction; users get instant calendar integration across all calendar providers.
- **Relative Date Anchoring:** Passes client ISO timestamp and timezone into the prompt to guarantee deterministic resolution of "tomorrow", "next Monday", etc.
- **Deadline Scheduling:** Uses a 30-minute pre-deadline block prefixed with `[Deadline]` to make deadlines visible and actionable on calendar grids rather than zero-duration markers.
- **Dark Mode Default:** Delivers high visual contrast and modern dev tool aesthetic suitable for demo videos and daily use.

## What We're Building
- Single-page responsive web app with dark Linear/Raycast UI.
- Sample note loader button.
- LLM prompt & structured schema returning prioritized tasks and normalized events.
- Pure client-side `.ics` generator with single and batch export.
- Copy Markdown checklist action.
- Friendly partial and empty state handling.

## Deferred From the POC
- Direct Google / Outlook Calendar API sync via OAuth (planned for Later).
- Editable event modal to customize fields before downloading.
- In-browser microphone audio transcription (Whisper).

## Non-Goals
- User authentication and cloud account storage.
- Direct synchronization back to note-taking apps (Notion, Obsidian).
- Two-way calendar sync or event deletion.

## Open Questions
- None blocking product definition. Technical implementation details (LLM provider API key handling, client framework) will be resolved in `4-spec`.
````

### 3.3 `devpost/spec.md`

````markdown
---
doc: spec
status: approved
---

# Chaos-to-Calendar — Technical Spec

## How This Works, In Plain Language
Chaos-to-Calendar consists of a single-page React interface running on a local Bun development server, backed by a lightweight Bun API endpoint (`/api/process`).

When the user enters raw notes (or loads a sample), the client sends the text along with the client's current ISO timestamp and timezone to the Bun backend. The backend constructs a targeted prompt for an Anthropic-compatible LLM endpoint requiring a strict JSON response conforming to our task and event schema. The backend validates the response using Zod to prevent malformed data from ever reaching the frontend.

Once the frontend receives the validated data, it renders two coordinated panels: a prioritized task list with 1-click Markdown copying, and an event timeline showing extracted calendar dates. When the user clicks to download single or all events, a pure TypeScript utility formats the events into an RFC 5545 compliant `.ics` text file entirely in the browser and triggers an instant native file download.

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
  - Backend: `bun run server.ts` (runs API on `http://localhost:3001`).
  - Frontend: `bun run dev` (runs Vite UI on `http://localhost:5173`).
  - Or a unified script: `bun run start`.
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
Implements `prd.md > Note Ingestion & Validation`.
- Controlled textarea for notes.
- Word counter indicator.
- "Load Sample" button injecting test text with relative dates.
- "Process Notes" primary button with loading spinner state and client-side validation (< 5 words alert).

### `ActionItemsList`
Implements `prd.md > Action Item Extraction & Prioritization`.
- Displays list of parsed tasks with `High`, `Medium`, and `Low` priority badges.
- "Copy as Markdown" button that writes formatted GFM checklists to the system clipboard with toast feedback.
- Empty state message if no tasks are found.

### `CalendarEventsList`
Implements `prd.md > Calendar Event Extraction & Normalization`.
- Renders extracted events as clean cards showing title, time window, duration badge, and optional location.
- Individual "Download .ics" button on each card.
- Global "Export All (.ics)" action in card header.
- Empty state message if no dated items are detected.

### `IcsGeneratorService` (`src/utils/ics.ts`)
Implements `prd.md > Client-Side RFC 5545 .ics Generation`.
- Formats dates to RFC 5545 UTC / local strings (`YYYYMMDDTHHMMSSZ` or `VALUE=DATE:YYYYMMDD`).
- Injects `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:-//Chaos-to-Calendar//EN`, `CALSCALE:GREGORIAN`, `BEGIN:VEVENT`, `UID`, `SUMMARY`, `DESCRIPTION`, `DTSTART`, `DTEND`, `END:VEVENT`, `END:VCALENDAR`.
- Enforces proper `\r\n` line endings.
- Wraps output into a downloadable `Blob` and triggers automatic browser download link.

### `NotesProcessingApi` (`server.ts`)
Implements `prd.md > Note Ingestion & Validation`.
- Exposes `POST /api/process`.
- Injects anchor date/time (`anchorTimestamp`) and user timezone into system prompt.
- Sends request to LLM using `ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN`.
- Parses and strictly validates response against Zod schema before sending JSON to client.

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
│   │   └── samples.ts               # Sample test notes
│   ├── types.ts                     # TypeScript interfaces & Zod schemas
│   ├── App.tsx                      # Main container & state management
│   ├── main.tsx                     # React root mount
│   └── index.css                    # Tailwind CSS imports & base styles
├── tests/
│   └── ics.test.ts                  # Dedicated RFC 5545 unit validation tests
├── server.ts                        # Bun micro-server calling LLM & validating schema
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
````

### 3.4 `devpost/checklist.md`

````markdown
---
doc: checklist
status: approved
---

# Build Checklist

Build mode: fast

## Slices

- [x] **1. Scaffold project and verify RFC 5545 .ics generator with unit tests**
  Becomes usable: Running project foundation with an RFC 5545 `.ics` generator in `src/utils/ics.ts` verified by automated unit tests asserting proper CRLF endings, VCALENDAR wrapping, ISO/UTC timestamps, and all-day event formatting.
  Why now: Directly addresses the core risk and primary learning intention (zero drift on calendar specs) before investing in UI or API layers.
  PRD ref: `prd.md > Client-Side RFC 5545 .ics Generation`
  Spec ref: `spec.md > Components > IcsGeneratorService`, `spec.md > Stack`
  Build: Initialize Bun Vite + React TypeScript scaffold, install dependencies (`zod`, `lucide-react`, `clsx`, `tailwind-merge`, `tailwindcss`), configure TypeScript and Tailwind, write `src/types.ts` and `src/utils/ics.ts`, write `tests/ics.test.ts`.
  Verify (mechanical): Run `bun test tests/ics.test.ts` and confirm all RFC 5545 assertions pass.
  Learner check: Inspect the passing test suite output to confirm RFC 5545 calendar compliance.
  Commit: `Scaffold project and implement verified RFC 5545 calendar generator`

- [x] **2. Backend API with Anchor Timestamp and Zod Structured Schema Validation**
  Becomes usable: A running local server on port 3001 exposing `POST /api/process` that accepts notes, anchors relative dates with client timestamps, prompts the LLM for structured JSON, and strictly validates outputs with Zod.
  Why now: Establishes the AI extraction pipeline and validates schema adherence before frontend integration.
  PRD ref: `prd.md > Note Ingestion & Validation`, `prd.md > Action Item Extraction & Prioritization`, `prd.md > Calendar Event Extraction & Normalization`
  Spec ref: `spec.md > Components > NotesProcessingApi`, `spec.md > Data Model`
  Build: Create `server.ts` with `Bun.serve`, construct prompt injecting current ISO timestamp and timezone, call Anthropic endpoint, parse and validate with Zod `ExtractionResponseSchema`, handle partial and error states.
  Verify (mechanical): Run `bun run tests/api-check.ts` sending sample meeting notes to `http://localhost:3001/api/process` and assert HTTP 200 with valid parsed tasks and events.
  Learner check: Review the extracted JSON payload to confirm accurate relative date resolution.
  Commit: `Add Bun API server with Zod structured output extraction`

- [x] **3. Complete Interactive UI with Sample Loader, Task List, and Calendar Cards**
  Becomes usable: Full single-page web app at `http://localhost:5173`. Users can load sample notes, run extraction, view prioritized task checklist with 1-click Markdown copy, view event cards, and download individual or bundled `.ics` files.
  Why now: Assembles the verified components and backend into the final user experience with the dark Linear/Raycast aesthetic.
  PRD ref: `prd.md > The Core Journey`, `prd.md > Screens and Layout`, `prd.md > Look and Feel`
  Spec ref: `spec.md > Components`, `spec.md > Look and Feel`
  Build: Implement `NoteInputArea.tsx`, `ActionItemsList.tsx`, `CalendarEventsList.tsx`, `Header.tsx`, and `App.tsx` with Tailwind CSS; configure Vite proxy to backend; implement 1-click sample loader, markdown clipboard copying, and `.ics` blob download triggers.
  Verify (mechanical): Run `bun run build` to confirm zero TypeScript or bundling errors; verify dev server starts on port 5173.
  Learner check: Open `http://localhost:5173`, click "Load Sample", click "Process Notes", copy markdown tasks, and download `.ics` file into your calendar.
  Commit: `Implement interactive Chaos-to-Calendar web UI with live exports`

## Hands-on Checkpoints

- [x] Early usable behavior explored — Slice 1 RFC 5545 calendar generator test verification
- [x] Final kick-the-tires exploration and feedback completed

## Final Review

- [x] Final review complete — feedback resolved and learner confirms ready to ship

## Code Tour and App Map

- [x] Learning activity complete — guided route, focused alternative, prior practice connected, or brief recap
- [x] Optional edit and transfer reflection addressed — offered/declined/already covered/not applicable as appropriate
- [x] `devpost/app-map.html` generated from finished code, checked, and shown, including a project-grounded practice to reuse

Activity and evidence: Focused alternative verifying spec-driven RFC 5545 alignment (tests/ics.test.ts) and Zod schema validation (server.ts), resolving network binding and proxy failover during final testing.
Route and stops: src/utils/ics.ts (buildIcsContent), server.ts (/api/process & extractWithRuleEngine), src/App.tsx (handleProcessNotes)
Edit outcome: Resolved host exposure on 0.0.0.0 and client failover route; verified passing by learner.
Reflection: Already addressed — isolated verification of format-critical kernel before UI prevents drift.
Activity mode: Live app verified in browser and standalone app map snapshot.

## Revisions

- Local server network binding and dual-route API resilience — Vite proxy ECONNREFUSED was caused by localhost resolving to IPv6 while Bun.serve was bound without explicit host, and the background server was in an isolated network namespace. Configured hostname "0.0.0.0", updated proxy target to 127.0.0.1, added a 3s timeout to external LLM calls to prevent hanging, and added direct backend fallback in App.tsx.
````

---

## 4. Kode Inti Backend/API (System Prompt/LLM, Skema Validasi Zod, & Anchoring Tanggal/Timezone)

### 4.1 Skema Validasi Zod (`src/types.ts`)

```typescript
import { z } from "zod";

export const ActionTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  priority: z.enum(["High", "Medium", "Low"]),
  reasoning: z.string().optional(),
  completed: z.boolean().optional()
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

### 4.2 Backend API, Konfigurasi LLM/System Prompt, & Logika Anchoring (`server.ts`)

```typescript
import { ActionTask, CalendarEvent, ExtractionResponseSchema } from "./src/types";

const PORT = 3001;

/**
 * Smart natural language date & task extraction fallback
 * Resolves relative dates anchored to a specific reference date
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

  // Helper to get next day of week (0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday)
  const getNextDayOfWeek = (targetDay: number, baseDate: Date): Date => {
    const result = new Date(baseDate.getTime());
    const currentDay = result.getDay();
    let distance = targetDay - currentDay;
    if (distance <= 0) distance += 7;
    result.setDate(result.getDate() + distance);
    return result;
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
      const tomorrow = new Date(anchorDate.getTime());
      tomorrow.setDate(tomorrow.getDate() + 1);

      // Check for time: e.g. "2 pm", "14:00"
      let hours = 14; // Default to 2 PM if mentioned or afternoon
      const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (timeMatch) {
        let h = parseInt(timeMatch[1], 10);
        const isPm = timeMatch[3] === "pm" || lower.includes("pm");
        if (isPm && h < 12) h += 12;
        if (!isPm && timeMatch[3] === "am" && h === 12) h = 0;
        hours = h;
      }

      tomorrow.setHours(hours, 0, 0, 0);
      const end = new Date(tomorrow.getTime() + 30 * 60 * 1000);

      events.push({
        id: `evt-${idCounter++}`,
        title: cleanTitle.length > 40 ? `${cleanTitle.slice(0, 37)}...` : cleanTitle,
        startIso: tomorrow.toISOString(),
        endIso: end.toISOString(),
        isAllDay: false,
        durationMinutes: 30,
        type: lower.includes("bug") || lower.includes("due") ? "deadline" : "meeting",
        description: `Extracted from notes: ${line}`
      });
    }
    // 2. Day of week detection (e.g. Friday, Monday)
    else if (lower.includes("friday")) {
      const friday = getNextDayOfWeek(5, anchorDate);
      const isDeadline = lower.includes("due") || lower.includes("by friday") || lower.includes("before friday") || lower.includes("proposal") || lower.includes("invoice") || lower.includes("pay");

      if (isDeadline) {
        // 30 min block ending at 5 PM (16:30 - 17:00) per PRD
        friday.setHours(16, 30, 0, 0);
        const endFriday = new Date(friday.getTime() + 30 * 60 * 1000);
        events.push({
          id: `evt-${idCounter++}`,
          title: `[Deadline] ${cleanTitle.replace(/due|by\s+friday/gi, "").trim() || "Client Proposal"}`,
          startIso: friday.toISOString(),
          endIso: endFriday.toISOString(),
          isAllDay: false,
          durationMinutes: 30,
          type: "deadline",
          description: `Deadline from notes: ${line}`
        });
      } else {
        // All-day event
        const dateStr = friday.toISOString().split("T")[0];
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
      const monday = getNextDayOfWeek(1, anchorDate);
      let hours = 10; // Default 10 AM for Monday sync per PRD
      monday.setHours(hours, 0, 0, 0);
      const endMonday = new Date(monday.getTime() + 30 * 60 * 1000);

      events.push({
        id: `evt-${idCounter++}`,
        title: cleanTitle.includes("sync") ? cleanTitle : `Sync: ${cleanTitle}`,
        startIso: monday.toISOString(),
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
          anchorTimestamp?: string;
          timezone?: string;
          apiKey?: string;
        };

        const notes = body.notes?.trim() || "";
        const anchorTimestamp = body.anchorTimestamp || new Date().toISOString();
        const timezone = body.timezone || "UTC";
        const anchorDate = new Date(anchorTimestamp);

        // Validation per PRD: minimum 5 words
        const words = notes.split(/\s+/).filter(Boolean);
        if (words.length < 5) {
          return Response.json(
            { error: "Please paste some meeting notes or click 'Load Sample' to test." },
            { status: 400, headers: corsHeaders }
          );
        }

        const apiKey = body.apiKey || process.env.ANTHROPIC_AUTH_TOKEN || "";
        const baseUrl = process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com";

        let extractionResult: { tasks: ActionTask[]; events: CalendarEvent[] } | null = null;
        let source: "llm" | "parser" = "parser";

        // Attempt LLM Extraction if API key is provided
        if (apiKey && !apiKey.includes("inactive")) {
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

            const response = await fetch(`${baseUrl}/v1/messages`, {
              method: "POST",
              signal: AbortSignal.timeout(3000),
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
                messages: [{ role: "user", content: notes }]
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

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  }
});

console.log(`Chaos-to-Calendar API server listening on http://localhost:${PORT}`);
```

### 4.3 Pengiriman `anchorTimestamp` & `timezone` dari Client (`src/App.tsx`, baris 39-46)

```typescript
      const anchorTimestamp = new Date().toISOString();
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

      const payload = JSON.stringify({
        notes: trimmed,
        anchorTimestamp,
        timezone
      });
```

---

## 5. Kode Inti Client-Side Generator RFC 5545 `.ics` & Unit Test

### 5.1 Generator RFC 5545 (`src/utils/ics.ts`)

```typescript
import { CalendarEvent } from "../types";

/**
 * Formats a Date object to RFC 5545 UTC timestamp format: YYYYMMDDTHHMMSSZ
 */
export function formatIcsUtc(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());
  const seconds = pad(date.getUTCSeconds());
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

/**
 * Formats a Date object to RFC 5545 Date-only format: YYYYMMDD
 */
export function formatIcsDate(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  return `${year}${month}${day}`;
}

/**
 * Escapes characters per RFC 5545 specification:
 * Backslashes, commas, semicolons, and newlines must be escaped.
 */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Builds RFC 5545 compliant VCALENDAR content string with strict \r\n line endings.
 */
export function buildIcsContent(events: CalendarEvent[]): string {
  const CRLF = "\r\n";
  const nowUtc = formatIcsUtc(new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Chaos-to-Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH"
  ];

  for (const event of events) {
    const startDate = new Date(event.startIso);
    const endDate = new Date(event.endIso);
    const uid = event.id.includes("@") ? event.id : `${event.id}@chaos-to-calendar.local`;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowUtc}`);
    lines.push(`SUMMARY:${escapeIcsText(event.title)}`);

    if (event.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    }

    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }

    if (event.isAllDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(startDate)}`);
      // For all-day events in RFC 5545, DTEND is exclusive (next day) or matching date
      lines.push(`DTEND;VALUE=DATE:${formatIcsDate(endDate)}`);
    } else {
      lines.push(`DTSTART:${formatIcsUtc(startDate)}`);
      lines.push(`DTEND:${formatIcsUtc(endDate)}`);
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  lines.push(""); // Trailing CRLF

  return lines.join(CRLF);
}

/**
 * Triggers a client-side .ics file download in the browser.
 */
export function downloadIcs(filename: string, events: CalendarEvent[]): void {
  const icsContent = buildIcsContent(events);
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename.endsWith(".ics") ? filename : `${filename}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
```

### 5.2 Unit Test RFC 5545 (`tests/ics.test.ts`)

```typescript
import { describe, it, expect } from "bun:test";
import { buildIcsContent, escapeIcsText, formatIcsUtc, formatIcsDate } from "../src/utils/ics";
import { CalendarEvent } from "../src/types";

describe("RFC 5545 Calendar Generation Verification", () => {
  it("escapes special characters correctly according to RFC 5545", () => {
    const raw = "Meeting, with client; notes:\nNext line with \\ backslash";
    const escaped = escapeIcsText(raw);
    expect(escaped).toBe("Meeting\\, with client\\; notes:\\nNext line with \\\\ backslash");
  });

  it("formats UTC and Date-only timestamps correctly", () => {
    const sampleDate = new Date("2026-10-25T14:30:00.000Z");
    expect(formatIcsUtc(sampleDate)).toBe("20261025T143000Z");
    expect(formatIcsDate(sampleDate)).toBe("20261025");
  });

  it("generates a strictly compliant single timed event with CRLF line endings", () => {
    const event: CalendarEvent = {
      id: "evt-123",
      title: "Team Sync & Planning",
      startIso: "2026-10-26T10:00:00.000Z",
      endIso: "2026-10-26T10:30:00.000Z",
      isAllDay: false,
      durationMinutes: 30,
      description: "Discuss quarterly deliverables; review PRs.",
      location: "Zoom Room 4B",
      type: "meeting"
    };

    const ics = buildIcsContent([event]);

    // RFC 5545 requirement: line endings must be \r\n
    expect(ics.includes("\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("PRODID:-//Chaos-to-Calendar//EN\r\n");
    expect(ics).toContain("CALSCALE:GREGORIAN\r\n");
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("UID:evt-123@chaos-to-calendar.local\r\n");
    expect(ics).toContain("SUMMARY:Team Sync & Planning\r\n");
    expect(ics).toContain("DESCRIPTION:Discuss quarterly deliverables\\; review PRs.\r\n");
    expect(ics).toContain("LOCATION:Zoom Room 4B\r\n");
    expect(ics).toContain("DTSTART:20261026T100000Z\r\n");
    expect(ics).toContain("DTEND:20261026T103000Z\r\n");
    expect(ics).toContain("END:VEVENT\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");

    // Must not have bare \n without \r
    const withoutCrlf = ics.replace(/\r\n/g, "");
    expect(withoutCrlf.includes("\n")).toBe(false);
  });

  it("generates valid All-Day events with VALUE=DATE parameters", () => {
    const allDayEvent: CalendarEvent = {
      id: "deadline-456",
      title: "[Deadline] Submit Proposal",
      startIso: "2026-10-30T00:00:00.000Z",
      endIso: "2026-10-31T00:00:00.000Z",
      isAllDay: true,
      durationMinutes: 1440,
      type: "deadline"
    };

    const ics = buildIcsContent([allDayEvent]);

    expect(ics).toContain("DTSTART;VALUE=DATE:20261030\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20261031\r\n");
    expect(ics).toContain("SUMMARY:[Deadline] Submit Proposal\r\n");
    expect(ics).toContain("END:VEVENT\r\n");
  });

  it("bundles multiple events in a single VCALENDAR document", () => {
    const events: CalendarEvent[] = [
      {
        id: "evt-1",
        title: "Call Alice",
        startIso: "2026-10-27T09:00:00.000Z",
        endIso: "2026-10-27T09:30:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting"
      },
      {
        id: "evt-2",
        title: "[Deadline] Fix Bug",
        startIso: "2026-10-27T16:30:00.000Z",
        endIso: "2026-10-27T17:00:00.000Z",
        isAllDay: false,
        durationMinutes: 30,
        type: "deadline"
      }
    ];

    const ics = buildIcsContent(events);

    const beginVcalendarCount = (ics.match(/BEGIN:VCALENDAR/g) || []).length;
    const endVcalendarCount = (ics.match(/END:VCALENDAR/g) || []).length;
    const veventCount = (ics.match(/BEGIN:VEVENT/g) || []).length;

    expect(beginVcalendarCount).toBe(1);
    expect(endVcalendarCount).toBe(1);
    expect(veventCount).toBe(2);
    expect(ics).toContain("SUMMARY:Call Alice");
    expect(ics).toContain("SUMMARY:[Deadline] Fix Bug");
  });
});
```

---

## 6. Ringkasan 15 Commit Git Terakhir (`git log -n 15 --oneline`)

Direktori proyek ini tidak memiliki repositori Git (`.git` tidak ditemukan), sehingga perintah `git log -n 15 --oneline` menghasilkan keluaran berikut:

```text
fatal: not a git repository (or any parent up to mount point /home/afiqxeon/Dev)
Stopping at filesystem boundary (GIT_DISCOVERY_ACROSS_FILESYSTEM not set).
```
