---
doc: scope
status: approved
---

# Chaos-to-Calendar

A micro-app that transforms chaotic meeting notes and voice brain dumps into prioritized actionable tasks and one-click downloadable `.ics` calendar events.

## The Unique Kernel
Reliable, context-aware relative date/time parsing that converts chaotic text, whiteboard/chat images, and browser voice brain dumps—protected by an on-device PII scrubber and checked against existing `.ics` schedules—directly into syntactically valid RFC 5545 `.ics` calendar files client-side with zero OAuth friction.

## Who It's For
Freelancers, software engineers, and busy knowledge workers processing messy meeting fragments, raw slack discussions, whiteboard snapshots, or unformatted voice transcripts who currently manually read through notes and retype dates into calendar apps.

## The Core Loop
1. User pastes raw text notes, dictates via Web Speech **Voice Memo**, attaches/drops/pastes a **Visual Capture** image (PNG/JPEG/WEBP), or clicks **"Load Sample"**.
2. Before AI submission, the client runs **On-Device PII Scrubber** (`scrubPii`) to mask emails, phones, and API secrets locally, then restores them (`restorePii`) on the structured response.
3. User clicks **"Process Notes"**. App parses the chaos into a structured two-column dashboard with an explicit engine badge (**AI Mode** or **Offline Rule Mode**) and privacy masking badge:
   - Prioritized task checklist (High / Medium / Low) with 1-click **"Copy as Markdown"**.
   - Detected calendar event cards (Date, Time, Duration) with optional **Client-Side Schedule Conflict Engine** (upload/drop existing `.ics` to detect overlaps and 1-click **"Move to Next Free Slot"**) plus individual **"Download .ics"** and **"Export All (.ics)"** buttons.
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
- Single-page responsive web interface, deployable via Bun or multi-stage Docker (`Dockerfile` + `docker-compose.yml`).
- 1-click sample note loader for rapid judge/user testing.
- Multimodal input: text notes, **Visual Capture** (upload/drag-and-drop/paste PNG/JPEG/WEBP up to 4MB), and client-side **Voice Memo** (Web Speech API).
- **On-Device PII Scrubber** masking emails, phone numbers, and API tokens locally before AI calls and restoring them before rendering/export.
- AI-driven structured JSON parsing (with 18s timeout) and timezone-aware offline deterministic fallback, passing an explicit anchor timestamp (`new Date().toISOString()`) and client IANA timezone.
- Pure client-side RFC 5545 `.ics` file generator (single and bundled events, with exclusive all-day `DTEND;VALUE=DATE` guardrail) and **Client-Side Schedule Conflict Engine** (`.ics` upload/drop + **Move to Next Free Slot**).
- Copy-to-clipboard for prioritized action tasks in Markdown format.

## Later
- Direct calendar sync integrations (Google Calendar / Microsoft 365 OAuth).
- Recurring event pattern detection ("every Tuesday").
- Offline audio file transcription (Whisper integration) for browsers without Web Speech API.

## Explicitly Cut
- **OAuth Login / Direct Calendar API Integrations:** Bypassed in favor of universal, privacy-friendly `.ics` downloads to avoid complex token flows, developer consoles, and third-party credential dependencies during the hackathon.
- **User Accounts & Database Persistence:** Not needed to prove the core note-to-calendar transformation loop.

