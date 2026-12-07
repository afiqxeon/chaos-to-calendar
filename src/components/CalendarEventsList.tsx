import React, { useEffect, useRef, useState } from "react";
import { Calendar, Download, Clock, MapPin, CalendarDays, AlertTriangle, CalendarCheck2, X, ArrowRightCircle, Pencil, Check, ExternalLink, CalendarPlus, ChevronDown } from "lucide-react";
import { CalendarEvent } from "../types";
import { buildGoogleCalendarUrl, buildOutlookWebUrl, downloadIcs } from "../utils/ics";
import { ConflictInfo, ParsedEvent } from "../utils/conflict";
import { ConflictMiniTimeline } from "./ConflictMiniTimeline";

interface CalendarEventsListProps {
  events: CalendarEvent[];
  existingEvents: ParsedEvent[];
  existingEventsCount: number;
  resolvedEventIds: Set<string>;
  conflicts: Record<string, ConflictInfo[]>;
  onUploadExistingIcs: (icsText: string) => void;
  onClearExistingIcs: () => void;
  onMoveToNextFreeSlot: (eventId: string) => void;
  onUpdateEvent: (
    eventId: string,
    updates: { title: string; startIso: string; endIso: string; durationMinutes: number }
  ) => void;
}

const DURATION_OPTIONS = [15, 30, 60, 90] as const;

function toLocalTimeInputValue(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "09:00";
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

export const CalendarEventsList: React.FC<CalendarEventsListProps> = ({
  events,
  existingEvents,
  existingEventsCount,
  resolvedEventIds,
  conflicts,
  onUploadExistingIcs,
  onClearExistingIcs,
  onMoveToNextFreeSlot,
  onUpdateEvent
}) => {
  const icsInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingIcs, setIsDraggingIcs] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>("");
  const [draftTime, setDraftTime] = useState<string>("09:00");
  const [draftDuration, setDraftDuration] = useState<number>(30);
  const [openMenuEventId, setOpenMenuEventId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuEventId) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuEventId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuEventId(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuEventId]);

  const startEditingEvent = (event: CalendarEvent) => {
    setEditingEventId(event.id);
    setDraftTitle(event.title);
    setDraftTime(toLocalTimeInputValue(event.startIso));
    setDraftDuration(event.durationMinutes || 30);
  };

  const applyEventUpdate = (
    event: CalendarEvent,
    nextTitle: string,
    nextTime: string,
    nextDuration: number
  ) => {
    const cleanTitle = nextTitle.trim() || event.title;
    if (event.isAllDay) {
      onUpdateEvent(event.id, {
        title: cleanTitle,
        startIso: event.startIso,
        endIso: event.endIso,
        durationMinutes: event.durationMinutes
      });
      return;
    }

    const baseStart = new Date(event.startIso);
    const [hhStr, mmStr] = nextTime.split(":");
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    if (!isNaN(baseStart.getTime()) && !isNaN(hh) && !isNaN(mm)) {
      baseStart.setHours(hh, mm, 0, 0);
    }
    const nextEnd = new Date(baseStart.getTime() + nextDuration * 60 * 1000);
    onUpdateEvent(event.id, {
      title: cleanTitle,
      startIso: baseStart.toISOString(),
      endIso: nextEnd.toISOString(),
      durationMinutes: nextDuration
    });
  };

  const handleIcsFile = async (file: File) => {
    const text = await file.text();
    onUploadExistingIcs(text);
  };

  const handleIcsInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await handleIcsFile(file);
    }
    e.target.value = "";
  };

  const handleDropIcs = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingIcs(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.name.endsWith(".ics") || file.type === "text/calendar")) {
      await handleIcsFile(file);
    }
  };
  const handleDownloadSingle = (event: CalendarEvent) => {
    const safeTitle = event.title.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
    downloadIcs(`${safeTitle}.ics`, [event]);
  };

  const handleExportAll = () => {
    if (events.length === 0) return;
    downloadIcs("chaos-events.ics", events);
  };

  const formatEventDateTime = (event: CalendarEvent) => {
    if (event.isAllDay) {
      // Date only: YYYY-MM-DD
      const date = new Date(event.startIso);
      return {
        dateStr: date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
        timeStr: "All Day"
      };
    }

    const start = new Date(event.startIso);
    const end = new Date(event.endIso);

    const dateStr = start.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });

    const startTime = start.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit"
    });

    const endTime = end.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit"
    });

    return {
      dateStr,
      timeStr: `${startTime} – ${endTime}`
    };
  };

  return (
    <div
      className={`bg-zinc-900/60 border rounded-xl p-5 shadow-xl flex flex-col h-full transition-colors ${
        isDraggingIcs ? "border-amber-500/60 bg-amber-500/5" : "border-zinc-800/80"
      }`}
      onDragOver={e => {
        e.preventDefault();
        setIsDraggingIcs(true);
      }}
      onDragLeave={() => setIsDraggingIcs(false)}
      onDrop={handleDropIcs}
    >
      <div className="flex flex-col gap-3 pb-3.5 mb-3.5 border-b border-zinc-800/70">
        <div className="flex items-center space-x-2">
          <Calendar className="w-4 h-4 text-cyan-400 flex-shrink-0" />
          <h3 className="text-sm font-semibold text-zinc-100 whitespace-nowrap">
            Detected Calendar Events
          </h3>
          <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
            {events.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleIcsInputChange}
            className="hidden"
          />

          {existingEventsCount > 0 ? (
            <div className="flex-1 sm:flex-none flex items-center justify-center space-x-1.5 text-[11px] font-mono px-2.5 py-2 sm:py-1 rounded-lg bg-zinc-800/90 border border-zinc-700 text-zinc-300 whitespace-nowrap">
              <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span>{existingEventsCount} loaded</span>
              <button
                type="button"
                onClick={onClearExistingIcs}
                className="ml-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                title="Clear loaded calendar"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => icsInputRef.current?.click()}
              className="flex-1 sm:flex-none flex items-center justify-center space-x-1.5 text-xs font-medium px-2.5 py-2 sm:py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 border border-zinc-700/80 transition-all cursor-pointer whitespace-nowrap"
              title="Upload or drop your existing .ics calendar file locally to check schedule conflicts"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span>Check Conflicts (.ics)</span>
            </button>
          )}

          {events.length > 0 && (
            <button
              type="button"
              onClick={handleExportAll}
              className="flex-1 sm:flex-none flex items-center justify-center space-x-1.5 text-xs font-medium px-3 py-2 sm:py-1.5 rounded-lg bg-cyan-600/15 hover:bg-cyan-600/25 text-cyan-300 hover:text-cyan-200 border border-cyan-500/30 transition-all cursor-pointer shadow-sm whitespace-nowrap"
              title="Download all events into a single .ics calendar file"
            >
              <Download className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Export All (.ics)</span>
            </button>
          )}
        </div>
      </div>

      {events.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center border border-dashed border-zinc-800/80 rounded-lg bg-zinc-950/40">
          <CalendarDays className="w-8 h-8 text-zinc-600 mb-2" />
          <p className="text-xs text-zinc-400 font-medium">
            No dated events detected in these notes
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Action items are listed on the left.
          </p>
        </div>
      ) : (
        <div className="space-y-3 flex-1 overflow-y-auto pr-1">
          {events.map((event, idx) => {
            const { dateStr, timeStr } = formatEventDateTime(event);
            const isDeadline = event.type === "deadline" || event.title.startsWith("[Deadline]");
            const eventConflicts = conflicts[event.id] || [];
            const hasConflict = eventConflicts.length > 0;
            const isEditing = editingEventId === event.id;
            const showTimeline =
              !event.isAllDay &&
              existingEvents.length > 0 &&
              (hasConflict || resolvedEventIds.has(event.id));

            const cardKey = event.id || String(idx);
            const isMenuOpen = openMenuEventId === cardKey;
            const openUpwards = idx === events.length - 1 && events.length > 1;

            return (
              <div
                key={cardKey}
                className={`relative overflow-visible flex flex-col gap-2.5 p-3.5 rounded-lg border transition-all ${
                  hasConflict
                    ? "bg-amber-950/20 border-amber-500/50 hover:border-amber-400/70"
                    : isDeadline
                    ? "bg-zinc-950/80 border-rose-900/30 hover:border-rose-700/50"
                    : "bg-zinc-950/80 border-zinc-800 hover:border-zinc-700"
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2 p-2.5 rounded-lg bg-zinc-900/90 border border-zinc-700">
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={e => {
                        setDraftTitle(e.target.value);
                        applyEventUpdate(event, e.target.value, draftTime, draftDuration);
                      }}
                      placeholder="Event title"
                      className="w-full bg-zinc-950 border border-zinc-700 focus:border-cyan-500/60 rounded px-2.5 py-1 text-xs text-zinc-100 focus:outline-none"
                    />
                    {!event.isAllDay && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="time"
                          value={draftTime}
                          onChange={e => {
                            setDraftTime(e.target.value);
                            applyEventUpdate(event, draftTitle, e.target.value, draftDuration);
                          }}
                          className="bg-zinc-950 border border-zinc-700 focus:border-cyan-500/60 rounded px-2 py-1 text-[11px] font-mono text-zinc-100 focus:outline-none"
                        />
                        <div className="flex items-center space-x-1">
                          {DURATION_OPTIONS.map(mins => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                setDraftDuration(mins);
                                applyEventUpdate(event, draftTitle, draftTime, mins);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                                draftDuration === mins
                                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/50"
                                  : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                              }`}
                            >
                              {mins}m
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingEventId(null)}
                        className="inline-flex items-center space-x-1 text-[11px] font-medium px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Done</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Top Row: Title, Deadline Badge & Edit Button */}
                    <div className="flex items-start justify-between gap-2">
                      <div
                        onClick={() => startEditingEvent(event)}
                        title="Click to edit event"
                        className="flex-1 min-w-0 font-semibold text-sm sm:text-base text-zinc-100 cursor-text hover:text-white leading-snug"
                      >
                        {isDeadline ? event.title.replace(/^\[Deadline\]\s*/i, "") : event.title}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isDeadline && (
                          <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap leading-none">
                            DEADLINE
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => startEditingEvent(event)}
                          className="p-1.5 rounded-md border bg-zinc-900 text-zinc-400 hover:text-zinc-200 border-zinc-700/80 transition-colors cursor-pointer"
                          title="Edit event title, time, or duration"
                          aria-label="Edit event"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Middle Row: Date, Time & Duration */}
                    <div
                      onClick={() => startEditingEvent(event)}
                      title="Click to edit start time or duration"
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 font-mono cursor-pointer hover:text-zinc-300"
                    >
                      <span className="flex items-center space-x-1 text-cyan-300/90 whitespace-nowrap">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{dateStr}</span>
                      </span>

                      <span className="flex items-center space-x-1 text-zinc-400 whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{timeStr}</span>
                      </span>

                      <span className="px-1.5 py-0.5 rounded bg-zinc-850 text-zinc-400 text-[11px] whitespace-nowrap">
                        {event.isAllDay ? "All Day" : `${event.durationMinutes}m`}
                      </span>
                    </div>

                    {/* Description Row (Full-Width) */}
                    {event.description?.trim() && (
                      <p className="text-xs text-zinc-400 leading-relaxed break-words line-clamp-3">
                        {event.description}
                      </p>
                    )}
                  </>
                )}

                {event.location && (
                  <div className="flex items-center space-x-1 text-xs text-zinc-400">
                    <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span className="break-words">{event.location}</span>
                  </div>
                )}

                {hasConflict && (
                  <div className="p-2 rounded-md bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                    <div className="flex items-start space-x-1.5 text-[11px] text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                      <span>
                        Conflicts with:{" "}
                        <strong className="font-semibold">
                          {eventConflicts.map(c => c.summary).join(", ")}
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onMoveToNextFreeSlot(event.id)}
                      className="inline-flex items-center space-x-1 text-[11px] font-medium px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 transition-colors cursor-pointer"
                    >
                      <ArrowRightCircle className="w-3 h-3" />
                      <span>Move to Next Free Slot</span>
                    </button>
                  </div>
                )}

                {showTimeline && (
                  <ConflictMiniTimeline
                    event={event}
                    existingEvents={existingEvents}
                    hasConflict={hasConflict}
                  />
                )}

                {/* Bottom Row: Add to Calendar Dropdown */}
                <div className="pt-2.5 mt-0.5 border-t border-zinc-800/80 flex items-center sm:justify-end">
                  <div
                    ref={isMenuOpen ? menuContainerRef : undefined}
                    className="relative w-full sm:w-auto"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenMenuEventId(isMenuOpen ? null : cardKey)}
                      aria-expanded={isMenuOpen}
                      aria-haspopup="menu"
                      className="w-full sm:w-auto flex items-center justify-center space-x-2 text-xs font-medium text-zinc-100 hover:text-cyan-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 hover:border-cyan-500/40 px-3.5 py-2 sm:py-1.5 rounded-lg transition-all cursor-pointer shadow-sm whitespace-nowrap"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Add to Calendar</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                          isMenuOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className={`absolute right-0 ${
                          openUpwards ? "bottom-full mb-1.5" : "top-full mt-1.5"
                        } w-full sm:w-56 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-20 space-y-0.5`}
                      >
                        <a
                          role="menuitem"
                          href={buildGoogleCalendarUrl(event)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpenMenuEventId(null)}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-200 hover:text-cyan-300 hover:bg-zinc-800/90 transition-colors"
                        >
                          <span className="font-medium">Google Calendar</span>
                          <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                        </a>

                        <a
                          role="menuitem"
                          href={buildOutlookWebUrl(event)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpenMenuEventId(null)}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-200 hover:text-sky-300 hover:bg-zinc-800/90 transition-colors"
                        >
                          <span className="font-medium">Outlook Web</span>
                          <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                        </a>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuEventId(null);
                            handleDownloadSingle(event);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-200 hover:text-emerald-300 hover:bg-zinc-800/90 transition-colors cursor-pointer text-left"
                        >
                          <div>
                            <div className="font-medium">Download .ics</div>
                            <div className="text-[10px] text-zinc-400">
                              Apple / Outlook Desktop
                            </div>
                          </div>
                          <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

