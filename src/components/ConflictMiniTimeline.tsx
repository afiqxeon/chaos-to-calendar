import React from "react";
import { CalendarEvent } from "../types";
import { ParsedEvent } from "../utils/conflict";

interface ConflictMiniTimelineProps {
  event: CalendarEvent;
  existingEvents: ParsedEvent[];
  hasConflict: boolean;
}

const WORK_START_MIN = 8 * 60; // 08:00
const WORK_END_MIN = 18 * 60; // 18:00
const TOTAL_WORK_MIN = WORK_END_MIN - WORK_START_MIN; // 600m
const HOUR_TICKS = [8, 10, 12, 14, 16, 18];

function toPercent(minutesFromMidnight: number): number {
  const clamped = Math.max(WORK_START_MIN, Math.min(WORK_END_MIN, minutesFromMidnight));
  return ((clamped - WORK_START_MIN) / TOTAL_WORK_MIN) * 100;
}

export const ConflictMiniTimeline: React.FC<ConflictMiniTimelineProps> = ({
  event,
  existingEvents,
  hasConflict
}) => {
  if (event.isAllDay || existingEvents.length === 0) return null;

  const evtStart = new Date(event.startIso);
  const evtEnd = new Date(event.endIso);
  if (isNaN(evtStart.getTime()) || isNaN(evtEnd.getTime())) return null;

  const dayStart = new Date(evtStart.getTime());
  dayStart.setHours(8, 0, 0, 0);
  const dayEnd = new Date(evtStart.getTime());
  dayEnd.setHours(18, 0, 0, 0);

  const dayExisting = existingEvents.filter(
    ex => ex.start.getTime() < dayEnd.getTime() && ex.end.getTime() > dayStart.getTime()
  );

  const evtStartMin = evtStart.getHours() * 60 + evtStart.getMinutes();
  const evtEndMin = Math.max(evtStartMin + 15, evtEnd.getHours() * 60 + evtEnd.getMinutes());
  const evtLeft = toPercent(evtStartMin);
  const evtWidth = Math.max(2.5, toPercent(evtEndMin) - evtLeft);

  return (
    <div className="mt-2.5 pt-2 border-t border-zinc-800/70 space-y-1.5">
      <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
        <span>Workday Timeline (08:00–18:00)</span>
        <div className="flex items-center space-x-2.5">
          <span className="inline-flex items-center space-x-1">
            <span className="w-2 h-2 rounded-sm bg-zinc-500/80" />
            <span>Existing</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2 h-2 rounded-sm bg-rose-500/85" />
            <span>Conflict</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2 h-2 rounded-sm bg-emerald-500/85" />
            <span>Resolved Slot</span>
          </span>
        </div>
      </div>

      {/* Horizontal strip */}
      <div className="relative h-5 rounded-md bg-zinc-900 border border-zinc-800 overflow-hidden">
        {/* Hour gridlines */}
        {HOUR_TICKS.slice(1, -1).map(hour => {
          const left = ((hour * 60 - WORK_START_MIN) / TOTAL_WORK_MIN) * 100;
          return (
            <div
              key={hour}
              style={{ left: `${left}%` }}
              className="absolute top-0 bottom-0 w-px bg-zinc-800/90"
            />
          );
        })}

        {/* Existing calendar blocks */}
        {dayExisting.map((ex, idx) => {
          const exStartMin =
            ex.start.getTime() < dayStart.getTime()
              ? WORK_START_MIN
              : ex.start.getHours() * 60 + ex.start.getMinutes();
          const exEndMin =
            ex.end.getTime() > dayEnd.getTime()
              ? WORK_END_MIN
              : ex.end.getHours() * 60 + ex.end.getMinutes();
          const left = toPercent(exStartMin);
          const width = Math.max(2, toPercent(exEndMin) - left);

          return (
            <div
              key={`${ex.summary}-${idx}`}
              title={`Existing: ${ex.summary}`}
              style={{ left: `${left}%`, width: `${width}%` }}
              className="absolute top-0.5 bottom-0.5 rounded-sm bg-zinc-600/75 border border-zinc-400/30"
            />
          );
        })}

        {/* Proposed / Resolved event block */}
        <div
          title={event.title}
          style={{ left: `${evtLeft}%`, width: `${evtWidth}%` }}
          className={`absolute top-1 bottom-1 rounded-sm border transition-all duration-300 ${
            hasConflict
              ? "bg-rose-500/80 border-rose-300 shadow-sm shadow-rose-500/30"
              : "bg-emerald-500/80 border-emerald-300 shadow-sm shadow-emerald-500/30"
          }`}
        />
      </div>

      {/* Hour labels */}
      <div className="flex justify-between text-[9px] font-mono text-zinc-600 px-0.5">
        {HOUR_TICKS.map(hour => (
          <span key={hour}>{`${hour.toString().padStart(2, "0")}:00`}</span>
        ))}
      </div>
    </div>
  );
};
