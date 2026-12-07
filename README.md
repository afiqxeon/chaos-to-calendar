# Chaos-to-Calendar

A **privacy-first AI utility** that transforms unstructured, messy notes — typed text, pasted screenshots/whiteboard photos, or voice memos — into **prioritized action items** and **valid, conflict-checked `.ics` calendar events** ready for Google Calendar, Apple Calendar, or Outlook.

Built as a portfolio project by [Taufiqurrohman](https://kodepro.id).

---

## Architecture Pillars

1. **On-Device PII Scrubber (`src/utils/privacy.ts`)**
   Before any note leaves your browser in AI Mode, emails, phone numbers, and API tokens are detected and masked locally with deterministic placeholders (`[EMAIL_1]`, `[PHONE_1]`, `[TOKEN_1]`, etc.), then restored client-side after extraction.
2. **Zero-OAuth Client-Side `.ics` & Conflict Detection (`src/utils/ics.ts`, `src/utils/conflict.ts`)**
   Calendar events are generated locally as RFC 5545-compliant `.ics` files (compatible with Google Calendar, Apple Calendar, and Outlook) — no Google/Microsoft OAuth permissions required. You can also drop an existing `.ics` export to detect overlapping time slots locally with a visual mini-timeline.
3. **Multi-Provider BYOK + Auto-Filtered Stable Models (`src/server/llm-adapters.ts`, `src/lib/aiSettings.ts`)**
   Supports **Google Gemini**, **OpenAI** (and OpenAI-compatible gateways), and **Anthropic Claude** via Bring Your Own Key (BYOK). API keys stay in browser `localStorage` and are never persisted server-side.
4. **Deterministic Offline Rule Engine (`server.ts`)**
   Works 100% offline with zero API key required. Automatically serves as an instant fallback when no AI key is configured or if a provider quota/network error occurs.

---

## Tech Stack

- **Runtime & Package Manager:** [Bun](https://bun.sh)
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v3, Lucide Icons
- **Server / API Proxy:** `Bun.serve` (`server.ts`) with Zod schema validation (`src/types.ts`) — serves the built static SPA in production and proxies BYOK LLM requests
- **Testing:** `bun test` (unit tests for `.ics` generation, conflict detection, and on-device PII scrubbing)
- **Deployment:** Multi-stage `Dockerfile` + `docker-compose.yml`

---

## Quickstart with Docker

```bash
# 1. Clone the repository
git clone https://github.com/afiqxeon/chaos-to-calendar.git
cd chaos-to-calendar

# 2. Build and start the container (runs bun test & vite build during image build)
docker compose up -d --build
```

The app will be available at `http://localhost:3001`.

---

## Quickstart (Local Bun)

```bash
# 1. Install dependencies
bun install

# 2. Run unit tests
bun test

# 3. Start backend server & Vite dev server
bun run server
bun run dev
```

### Available Scripts

| Script | Description |
| --- | --- |
| `bun run dev` | Starts Vite development server |
| `bun run server` | Starts Bun API & static SPA server (`server.ts`) |
| `bun run typecheck` | Runs TypeScript type checking (`tsc --noEmit`) |
| `bun run build` | Type-checks (`tsc`) and builds production bundle (`vite build`) |
| `bun run preview` | Previews the production Vite build |
| `bun test` | Runs unit test suite (`tests/*.test.ts`) |

### Optional Environment Variables (`.env.example`)

| Variable | Description |
| --- | --- |
| `PORT` | Server port (default: `3001`) |
| `APP_MODE` | `production` (default, BYOK-only) or `demo` (allows `.env` server fallback keys) |
| `LLM_PROVIDER` | Active server fallback provider when `APP_MODE=demo`: `auto` \| `gemini` \| `openai` \| `anthropic` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional Gemini server fallback key & model (when `APP_MODE=demo`) |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | Optional OpenAI-compatible server fallback config (when `APP_MODE=demo`) |
| `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_BASE_URL` / `ANTHROPIC_MODEL` | Optional Anthropic-compatible server fallback config (when `APP_MODE=demo`) |

---

## Unit Tests

```
12 pass, 0 fail (61 assertions)
```

Covered test suites:
- `tests/ics.test.ts` — RFC 5545 `.ics` formatting, UTC/date-only timestamps, escaping, and multi-event exports
- `tests/conflict.test.ts` — `.ics` parsing, overlap detection, and next free-slot finder
- `tests/privacy.test.ts` — On-device PII masking and recursive restoration round-trips

---

## Project Structure

```text
├── server.ts                         # Bun.serve API proxy, offline rule parser & SPA server
├── src/
│   ├── App.tsx                       # Main workspace orchestration & state
│   ├── main.tsx                      # React entry point
│   ├── types.ts                      # Shared TypeScript interfaces & Zod schemas
│   ├── index.css                     # Tailwind CSS entry
│   ├── components/
│   │   ├── ActionItemsList.tsx       # Prioritized action items list & Markdown export
│   │   ├── AiSettingsModal.tsx       # Multi-provider BYOK settings & model selector
│   │   ├── ArchitectureModal.tsx     # Privacy architecture, walkthrough & honest limits
│   │   ├── CalendarEventsList.tsx    # Editable calendar events, conflict check & .ics export
│   │   ├── ConfirmModal.tsx          # Dynamic confirmation modal for destructive actions
│   │   ├── ConflictMiniTimeline.tsx  # Visual overlap timeline for .ics conflict checks
│   │   ├── Header.tsx                # App bar, AI status indicator & modal triggers
│   │   └── NoteInputArea.tsx         # Text, image upload/paste/drop & voice memo input
│   ├── lib/
│   │   ├── aiSettings.ts             # localStorage BYOK config & provider presets
│   │   └── demoScenario.ts           # Built-in interactive live demo generator
│   ├── server/
│   │   └── llm-adapters.ts           # Unified Gemini / OpenAI / Anthropic adapter
│   └── utils/
│       ├── conflict.ts               # Client-side .ics parser & overlap checker
│       ├── ics.ts                    # RFC 5545 .ics generator
│       ├── privacy.ts                # On-device PII scrubber & restorer
│       └── samples.ts                # Built-in sample scenarios
├── tests/
│   ├── api-check.ts
│   ├── conflict.test.ts
│   ├── ics.test.ts
│   └── privacy.test.ts
├── Dockerfile
├── docker-compose.yml
├── LICENSE
└── package.json
```

---

## License

This project is licensed under the **PolyForm Noncommercial License 1.0.0** — see the [LICENSE](LICENSE) file for details.

- **Free for personal, educational, and non-commercial use** (view, fork, modify, self-host).
- **Commercial use is not permitted** without a separate commercial license from the author ([Taufiqurrohman — kodepro.id](https://kodepro.id)).
