# Chaos-to-Calendar 🗓️⚡

A privacy-first micro-app that transforms chaotic meeting notes, unstructured brain dumps, and messy chat transcripts into prioritized actionable task checklists and one-click downloadable RFC 5545 `.ics` calendar events.

Built for the **Devpost Learn: Build With AI: Basics** hackathon using a plan-first, spec-driven development methodology.

---

## ✨ Features

- **Multimodal Input (Visual Capture + Voice Memo):**
  - **Visual Capture:** Upload, drag-and-drop, or paste (`Ctrl+V` / `Cmd+V`) whiteboard photos and chat screenshots (`PNG`, `JPEG`, `WEBP` up to 4MB) with thumbnail preview for AI extraction.
  - **Voice Brain Dump:** Pure browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) microphone dictation with a pulsing `"Listening..."` indicator that appends transcripts directly to your notes.
- **On-Device PII Scrubber (`src/utils/privacy.ts`):** Deterministically masks emails (`[EMAIL_n]`), phone numbers (`[PHONE_n]`), and sensitive API tokens/keys (`[SECRET_n]`) in the browser before sending notes to an AI endpoint, then recursively restores them on the response. Displays a local privacy badge (`🛡️ N PII masked locally before AI`).
- **Client-Side Schedule Conflict Engine (`src/utils/conflict.ts`):** Upload or drop an existing `.ics` calendar file in browser memory (`Check Conflicts (.ics)`) to detect overlapping events and reschedule them in 1 click (**"Move to Next Free Slot"** within `08:00–18:00` work hours).
- **Deterministic Relative Date Anchoring:** Injects the client's current ISO reference timestamp (`new Date().toISOString()`) and local IANA timezone (`Intl.DateTimeFormat`) into both the AI prompt and the offline deterministic rule engine (`extractWithRuleEngine`) so relative expressions (_"tomorrow 2 PM"_, _"due Friday 5 PM"_, _"Monday 10 AM sync"_) resolve accurately regardless of server timezone.
- **Spec-Compliant Calendar Generation (RFC 5545):** Zero external calendar libraries. Features a pure TypeScript generator (`src/utils/ics.ts`) strictly enforcing CRLF (`\r\n`) line breaks, `VCALENDAR` and `VEVENT` boundaries, special character escaping (`\,`, `\;`, `\\`, `\n`), UTC time formatting, and exclusive all-day `DTEND;VALUE=DATE` (`+1 day` guardrail).
- **Dual-Mode Extraction Engine (LLM + Offline Rule Parser):**
  - **AI Mode:** Connects to Anthropic-compatible endpoints (`/v1/messages`) with strict JSON schema instructions and an 18-second abort timeout (`AbortSignal.timeout(18000)`).
  - **Zero-Key Offline Mode:** Automatically falls back to the deterministic natural-language parser when no API key is set, with transparent **AI Mode** / **Offline Rule Mode** status badges in the UI.
- **Interactive Checklist & GFM Markdown Export:** Toggle task completion with immediate visual feedback and copy clean GitHub Flavored Markdown checklists (`- [x]` / `- [ ]`).
- **Single & Bundled `.ICS` Exports:** Download individual `.ics` files per event or click **"Export All (.ics)"** to bundle all events for Apple Calendar, Google Calendar, or Outlook.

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

## 🐳 Quickstart with Docker (Recommended)

Run the entire production app (built frontend + Bun API on port `3001`) using Docker Compose:

```bash
docker compose up --build
```

Open **[http://localhost:3001](http://localhost:3001)** in your browser. The multi-stage `Dockerfile` (`oven/bun:1-alpine`) automatically runs `bun test` and `bun run build` during the image build.

---

## 🚀 Quickstart (Local Bun)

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
✓ RFC 5545 Calendar Generation Verification > shifts All-Day DTEND to H+1 when startIso equals endIso for RFC 5545 exclusivity
✓ RFC 5545 Calendar Generation Verification > bundles multiple events in a single VCALENDAR document

tests/conflict.test.ts:
✓ Client-Side Schedule Conflict Engine Verification > parses VEVENT blocks with UTC and VALUE=DATE timestamps
✓ Client-Side Schedule Conflict Engine Verification > detects overlapping events accurately
✓ Client-Side Schedule Conflict Engine Verification > finds the nearest next free slot within working hours

tests/privacy.test.ts:
✓ On-Device PII Scrubber Verification > masks emails, phone numbers, and API tokens deterministically and counts them
✓ On-Device PII Scrubber Verification > does not misclassify ISO dates as phone numbers
✓ On-Device PII Scrubber Verification > recursively restores PII placeholders in tasks and events

12 pass, 0 fail (61 assertions)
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
│   │   ├── privacy.ts               # On-device PII scrubber & recursive restorer
│   │   ├── conflict.ts              # Client-side .ics parser & next-free-slot engine
│   │   └── samples.ts               # Scenario presets (Sync, Chat, Brain Dump)
│   ├── types.ts                     # Zod schemas & TypeScript definitions
│   ├── App.tsx                      # Root state coordination & failover handler
│   ├── main.tsx                     # React client DOM mount
│   └── index.css                    # Tailwind CSS directives & theme styles
├── tests/
│   ├── ics.test.ts                  # RFC 5545 compliance unit tests
│   ├── privacy.test.ts              # On-device PII scrubber unit tests
│   ├── conflict.test.ts             # Schedule conflict engine unit tests
│   └── api-check.ts                 # Integration check for POST /api/process
├── Dockerfile                       # Multi-stage Bun production build
├── docker-compose.yml               # Docker Compose service definition
├── .dockerignore                    # Docker build context ignore rules
├── server.ts                        # Native Bun HTTP server (API + static dist/)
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


