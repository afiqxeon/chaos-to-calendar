import { ActionTask, CalendarEvent } from "../types";
import { ParsedEvent } from "../utils/conflict";

export interface InteractiveDemoScenario {
  notes: string;
  piiMaskedCount: number;
  tasks: ActionTask[];
  events: CalendarEvent[];
  existingEvents: ParsedEvent[];
}

function getNextWorkday(baseDate: Date): Date {
  const target = new Date(baseDate.getTime());
  target.setDate(target.getDate() + 1);
  while (target.getDay() === 0 || target.getDay() === 6) {
    target.setDate(target.getDate() + 1);
  }
  return target;
}

function atLocalTime(day: Date, hours: number, minutes: number): Date {
  const d = new Date(day.getTime());
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export const DEMO_NOTES = [
  "Sprint & Client Sync Notes:",
  "- Fix urgent auth blocker & host architecture review with client@acme.io (+1-555-014-8920) tomorrow at 9:00 AM.",
  "- Sprint API integration sync tomorrow at 2:00 PM.",
  "- Send Q4 integration proposal to client@acme.io due next workday 5:00 PM.",
  "- Clean up deprecated webhook logs and update docs in staging."
].join("\n");

/**
 * Builds a zero-wait interactive demo anchored to the next workday
 * with 1 masked PII email, 3 prioritized tasks, 3 calendar events,
 * and 2 existing calendar events (1 intentional conflict at 09:00).
 */
export function buildInteractiveDemoScenario(now = new Date()): InteractiveDemoScenario {
  const day1 = getNextWorkday(now);
  const day2 = getNextWorkday(day1);

  const notes = DEMO_NOTES;

  const evt1Start = atLocalTime(day1, 9, 0);
  const evt1End = new Date(evt1Start.getTime() + 30 * 60 * 1000);

  const evt2Start = atLocalTime(day1, 14, 0);
  const evt2End = new Date(evt2Start.getTime() + 30 * 60 * 1000);

  const evt3Start = atLocalTime(day2, 16, 30);
  const evt3End = new Date(evt3Start.getTime() + 30 * 60 * 1000);

  const standupStart = atLocalTime(day1, 9, 0);
  const standupEnd = atLocalTime(day1, 10, 0);

  const designStart = atLocalTime(day1, 11, 30);
  const designEnd = atLocalTime(day1, 12, 30);

  return {
    notes,
    piiMaskedCount: 2,
    tasks: [
      {
        id: "demo-task-1",
        title: "Fix urgent auth blocker & host review with client@acme.io (+1-555-014-8920)",
        priority: "High",
        reasoning: "Urgent timeline & external client dependency"
      },
      {
        id: "demo-task-2",
        title: "Send Q4 integration proposal to client@acme.io",
        priority: "Medium",
        reasoning: "Scheduled deadline on next workday"
      },
      {
        id: "demo-task-3",
        title: "Clean up deprecated webhook logs and update docs in staging",
        priority: "Low",
        reasoning: "Maintenance backlog item"
      }
    ],
    events: [
      {
        id: "demo-evt-1",
        title: "Client Architecture Review (client@acme.io)",
        startIso: evt1Start.toISOString(),
        endIso: evt1End.toISOString(),
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting",
        location: "Google Meet",
        description: "Review API milestones with client@acme.io (+1-555-014-8920)"
      },
      {
        id: "demo-evt-2",
        title: "Sprint API Integration Sync",
        startIso: evt2Start.toISOString(),
        endIso: evt2End.toISOString(),
        isAllDay: false,
        durationMinutes: 30,
        type: "meeting",
        description: "Internal engineering sync"
      },
      {
        id: "demo-evt-3",
        title: "[Deadline] Send Q4 Proposal to client@acme.io",
        startIso: evt3Start.toISOString(),
        endIso: evt3End.toISOString(),
        isAllDay: false,
        durationMinutes: 30,
        type: "deadline",
        description: "Final Q4 proposal submission"
      }
    ],
    existingEvents: [
      {
        summary: "Weekly Engineering Standup",
        start: standupStart,
        end: standupEnd
      },
      {
        summary: "Design System Crit",
        start: designStart,
        end: designEnd
      }
    ]
  };
}
