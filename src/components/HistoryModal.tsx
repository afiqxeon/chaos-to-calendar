import React, { useEffect } from "react";
import { History, X, Trash2, Sparkles, Cpu, ShieldCheck, CheckSquare, Calendar, Clock } from "lucide-react";
import { HistoryEntry } from "../lib/history";

interface HistoryModalProps {
  isOpen: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onSelectEntry: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearHistory: () => void;
}

function formatRelativeTime(iso: string): string {
  const timestamp = new Date(iso).getTime();
  if (isNaN(timestamp)) return "";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  entries,
  onClose,
  onSelectEntry,
  onDeleteEntry,
  onClearHistory
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] flex flex-col bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center space-x-2 pr-2">
            <History className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <h2 className="text-sm font-semibold text-zinc-100 leading-snug">
              Local Extraction History
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
              {entries.length}/10
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="text-zinc-400 hover:text-zinc-200 p-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-2.5">
          {entries.length === 0 ? (
            <div className="py-10 px-4 text-center border border-dashed border-zinc-800 rounded-xl bg-zinc-950/40">
              <History className="w-8 h-8 text-zinc-600 mx-auto mb-2.5" />
              <p className="text-xs font-medium text-zinc-300">No extraction history yet</p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Processed notes are saved locally in your browser (up to 10 recent entries).
              </p>
            </div>
          ) : (
            entries.map(entry => (
              <div
                key={entry.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectEntry(entry)}
                onKeyDown={e => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectEntry(entry);
                  }
                }}
                className="group p-3.5 rounded-xl bg-zinc-950/70 hover:bg-zinc-800/60 border border-zinc-800 hover:border-emerald-500/40 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-xs font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors truncate">
                      {entry.title}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-400 font-mono">
                      <span className="inline-flex items-center space-x-1 text-zinc-400">
                        <Clock className="w-3 h-3" />
                        <span>
                          {formatRelativeTime(entry.createdAt)}
                          {entry.updatedAt ? ` • Edited ${formatRelativeTime(entry.updatedAt)}` : ""}
                        </span>
                      </span>

                      <span className="inline-flex items-center space-x-1 text-emerald-400/90">
                        <CheckSquare className="w-3 h-3" />
                        <span>{entry.result.tasks.length} tasks</span>
                      </span>

                      <span className="inline-flex items-center space-x-1 text-cyan-400/90">
                        <Calendar className="w-3 h-3" />
                        <span>{entry.result.events.length} events</span>
                      </span>

                      {entry.mode === "ai" ? (
                        <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-[10px]">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>AI</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700 text-[10px]">
                          <Cpu className="w-2.5 h-2.5" />
                          <span>Offline</span>
                        </span>
                      )}

                      {entry.piiCount > 0 && (
                        <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-[10px]">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          <span>{entry.piiCount} PII</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      onDeleteEntry(entry.id);
                    }}
                    aria-label="Delete history entry"
                    title="Delete this entry"
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="shrink-0 flex items-center justify-between gap-2 px-5 py-3.5 border-t border-zinc-800 bg-zinc-950/60">
          <span className="hidden sm:block text-[11px] text-zinc-500">
            Stored 100% locally in your browser
          </span>
          <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
