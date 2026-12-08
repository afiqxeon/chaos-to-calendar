import React, { useEffect, useRef, useState } from "react";
import {
  CheckSquare,
  Check,
  ListFilter,
  Download,
  ChevronDown,
  Copy,
  Pencil,
  Trash2,
  Plus,
  CalendarPlus,
  Mail,
  X,
  Clock
} from "lucide-react";
import { ActionTask } from "../types";
import { formatDueAtBadge } from "../utils/extraction";
import {
  buildTaskMailtoUrl,
  downloadTasksCsv,
  extractEmailFromTask,
  formatTasksMarkdown,
  formatTasksPlainText
} from "../lib/taskExport";

interface ActionItemsListProps {
  tasks: ActionTask[];
  scheduledEventIds?: Set<string>;
  onToggleTask?: (id: string) => void;
  onUpdateTask?: (
    id: string,
    updates: Partial<Pick<ActionTask, "title" | "priority" | "reasoning">>
  ) => void;
  onDeleteTask?: (id: string) => void;
  onAddTask?: (title: string, reasoning?: string) => void;
  onTimeboxTask?: (id: string) => void;
}

const PRIORITY_CYCLE: ActionTask["priority"][] = ["High", "Medium", "Low"];

export const ActionItemsList: React.FC<ActionItemsListProps> = ({
  tasks,
  scheduledEventIds,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onAddTask,
  onTimeboxTask
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const [copiedType, setCopiedType] = useState<"markdown" | "plain" | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>("");
  const [draftReasoning, setDraftReasoning] = useState<string>("");
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskNotes, setNewTaskNotes] = useState("");
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExportOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportOpen]);

  const startEditing = (e: React.MouseEvent, task: ActionTask) => {
    e.stopPropagation();
    setEditingTaskId(task.id);
    setDraftTitle(task.title);
    setDraftReasoning(task.reasoning || "");
  };

  const commitEdit = (task: ActionTask) => {
    const cleanTitle = draftTitle.trim();
    const cleanReasoning = draftReasoning.trim();
    if (cleanTitle) {
      onUpdateTask?.(task.id, {
        title: cleanTitle,
        reasoning: cleanReasoning || undefined
      });
    }
    setEditingTaskId(null);
  };

  const handleCyclePriority = (e: React.MouseEvent, task: ActionTask) => {
    e.stopPropagation();
    const idx = PRIORITY_CYCLE.indexOf(task.priority);
    const nextPriority = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    onUpdateTask?.(task.id, { priority: nextPriority });
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTaskTitle.trim();
    if (!cleanTitle) return;
    onAddTask?.(cleanTitle, newTaskNotes.trim() || undefined);
    setNewTaskTitle("");
    setNewTaskNotes("");
    setIsAddingTask(false);
  };

  const handleCopy = async (type: "markdown" | "plain") => {
    if (tasks.length === 0) return;
    const text =
      type === "markdown" ? formatTasksMarkdown(tasks) : formatTasksPlainText(tasks);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => {
        setCopiedType(null);
        setExportOpen(false);
      }, 900);
    } catch (err) {
      console.error("Clipboard copy failed:", err);
      setExportOpen(false);
    }
  };

  const handleDownloadCsv = () => {
    if (tasks.length === 0) return;
    downloadTasksCsv("chaos-to-calendar-tasks.csv", tasks);
    setExportOpen(false);
  };

  const completedCount = tasks.filter(t => t.completed).length;

  const getPriorityBadge = (priority: ActionTask["priority"]) => {
    switch (priority) {
      case "High":
        return "bg-rose-500/15 text-rose-400 border-rose-500/30";
      case "Medium":
        return "bg-amber-500/15 text-amber-400 border-amber-500/30";
      case "Low":
      default:
        return "bg-sky-500/15 text-sky-400 border-sky-500/30";
    }
  };

  return (
    <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-5 shadow-xl flex flex-col h-full overflow-visible">
      <div className="flex items-center justify-between gap-2 pb-3.5 mb-3.5 border-b border-zinc-800/70">
        <div className="flex items-center space-x-2 min-w-0">
          <CheckSquare className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <h3 className="text-sm font-semibold text-zinc-100 truncate">
            Prioritized Action Items
          </h3>
          <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 whitespace-nowrap">
            {completedCount > 0 ? `${completedCount}/${tasks.length} done` : tasks.length}
          </span>
        </div>

        {tasks.length > 0 && (
          <div ref={exportMenuRef} className="relative flex-shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen(prev => !prev)}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              className="flex items-center space-x-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-750 text-zinc-200 hover:text-emerald-300 border border-zinc-700/70 transition-all cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export Tasks</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                  exportOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {exportOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 w-60 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-1.5 z-20 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCopy("markdown")}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-200 hover:text-emerald-300 hover:bg-zinc-800/90 transition-colors cursor-pointer text-left"
                >
                  <div>
                    <div className="font-medium">
                      {copiedType === "markdown" ? "Copied!" : "Copy Markdown"}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      Notion / Obsidian / GitHub
                    </div>
                  </div>
                  {copiedType === "markdown" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCopy("plain")}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-200 hover:text-cyan-300 hover:bg-zinc-800/90 transition-colors cursor-pointer text-left"
                >
                  <div>
                    <div className="font-medium">
                      {copiedType === "plain" ? "Copied!" : "Copy for Slack / WhatsApp"}
                    </div>
                    <div className="text-[10px] text-zinc-400">Clean plain text</div>
                  </div>
                  {copiedType === "plain" ? (
                    <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDownloadCsv}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-200 hover:text-amber-300 hover:bg-zinc-800/90 transition-colors cursor-pointer text-left"
                >
                  <div>
                    <div className="font-medium">Download .csv</div>
                    <div className="text-[10px] text-zinc-400">Trello / Asana / Sheets</div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {tasks.length === 0 && !isAddingTask ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center border border-dashed border-zinc-800/80 rounded-lg bg-zinc-950/40">
          <ListFilter className="w-8 h-8 text-zinc-600 mb-2" />
          <p className="text-xs text-zinc-400 font-medium">No standalone tasks detected</p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Dated calendar events are listed on the right.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5 flex-1 overflow-y-auto pr-1">
          {tasks.map((task, idx) => {
            const isCompleted = !!task.completed;
            const isEditing = editingTaskId === task.id;
            const email = extractEmailFromTask(task);
            const dueBadge = formatDueAtBadge(task.dueAt);
            const isScheduled = Boolean(
              task.scheduledEventId &&
                (!scheduledEventIds || scheduledEventIds.has(task.scheduledEventId))
            );

            return (
              <li
                key={task.id || idx}
                className={`group p-3.5 rounded-lg border transition-all ${
                  isCompleted
                    ? "bg-zinc-950/30 border-zinc-900 opacity-65"
                    : "bg-zinc-950/60 border-zinc-800 hover:border-zinc-700/80"
                }`}
              >
                {isEditing ? (
                  <div
                    onClick={e => e.stopPropagation()}
                    className="space-y-2 p-2.5 rounded-lg bg-zinc-900/90 border border-zinc-700"
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      autoFocus
                      onChange={e => setDraftTitle(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitEdit(task);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setEditingTaskId(null);
                        }
                      }}
                      placeholder="Task title"
                      className="w-full bg-zinc-950 border border-zinc-700 focus:border-emerald-500/60 rounded px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draftReasoning}
                      onChange={e => setDraftReasoning(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitEdit(task);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setEditingTaskId(null);
                        }
                      }}
                      placeholder="Optional context / notes"
                      className="w-full bg-zinc-950 border border-zinc-700 focus:border-emerald-500/60 rounded px-2.5 py-1 text-[11px] text-zinc-200 placeholder-zinc-600 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        className="inline-flex items-center space-x-1 text-[11px] font-medium px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => commitEdit(task)}
                        className="inline-flex items-center space-x-1 text-[11px] font-medium px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2.5">
                      <div
                        onClick={() => onToggleTask?.(task.id)}
                        className="flex items-start space-x-2.5 flex-1 min-w-0 cursor-pointer select-none"
                      >
                        <button
                          type="button"
                          aria-label={isCompleted ? "Mark task incomplete" : "Mark task complete"}
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer ${
                            isCompleted
                              ? "bg-emerald-600 border-emerald-500 text-white"
                              : "border-zinc-700 bg-zinc-900 group-hover:border-zinc-500"
                          }`}
                        >
                          {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>

                        <div className="flex-1 min-w-0">
                          <span
                            className={`text-xs leading-relaxed font-medium block transition-all ${
                              isCompleted ? "line-through text-zinc-500" : "text-zinc-200"
                            }`}
                          >
                            {task.title}
                          </span>
                          {task.reasoning && (
                            <span
                              className={`block text-[11px] font-normal mt-0.5 break-words transition-all ${
                                isCompleted ? "text-zinc-600 line-through" : "text-zinc-400"
                              }`}
                            >
                              {task.reasoning}
                            </span>
                          )}
                          {dueBadge && (
                            <span
                              className={`mt-1.5 inline-flex items-center space-x-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/25 ${
                                isCompleted ? "opacity-50" : ""
                              }`}
                            >
                              <Clock className="w-2.5 h-2.5 text-rose-400" />
                              <span>Due {dueBadge}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={e => handleCyclePriority(e, task)}
                        title="Click to change priority"
                        className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border flex-shrink-0 transition-opacity cursor-pointer hover:brightness-125 ${
                          isCompleted ? "opacity-40" : ""
                        } ${getPriorityBadge(task.priority)}`}
                      >
                        {task.priority}
                      </button>
                    </div>

                    <div className="pt-2 mt-2.5 border-t border-zinc-800/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            if (!isScheduled) {
                              onTimeboxTask?.(task.id);
                            }
                          }}
                          disabled={isScheduled}
                          className={`inline-flex items-center space-x-1 text-[11px] font-medium px-2 py-1 rounded-md border transition-colors ${
                            isScheduled
                              ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30 cursor-default"
                              : "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-cyan-300 border-zinc-700/80 hover:border-cyan-500/40 cursor-pointer"
                          }`}
                          title={
                            isScheduled
                              ? "Scheduled as a 30m focus block in Detected Calendar Events"
                              : "Schedule a 30m focus block in the next free workday slot"
                          }
                        >
                          {isScheduled ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <CalendarPlus className="w-3 h-3 text-cyan-400" />
                          )}
                          <span>{isScheduled ? "Scheduled ✓" : "Timebox"}</span>
                        </button>

                        {email && (
                          <a
                            href={buildTaskMailtoUrl(task, email)}
                            onClick={e => e.stopPropagation()}
                            className="inline-flex items-center space-x-1 text-[11px] font-medium px-2 py-1 rounded-md border bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-emerald-300 border-zinc-700/80 hover:border-emerald-500/40 transition-colors"
                            title={`Draft email to ${email}`}
                          >
                            <Mail className="w-3 h-3 text-emerald-400" />
                            <span>Draft Email</span>
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={e => startEditing(e, task)}
                          aria-label="Edit task"
                          title="Edit task title and notes"
                          className="p-1.5 rounded-md border bg-zinc-900 text-zinc-400 hover:text-zinc-100 border-zinc-700/80 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onDeleteTask?.(task.id);
                          }}
                          aria-label="Delete task"
                          title="Delete task"
                          className="p-1.5 rounded-md border bg-zinc-900 text-zinc-400 hover:text-rose-400 border-zinc-700/80 hover:border-rose-500/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {isAddingTask ? (
        <form
          onSubmit={handleAddTaskSubmit}
          className="mt-3 p-3 rounded-lg bg-zinc-950/80 border border-emerald-500/30 space-y-2"
        >
          <input
            type="text"
            value={newTaskTitle}
            onChange={e => setNewTaskTitle(e.target.value)}
            placeholder="New action item..."
            autoFocus
            className="w-full bg-zinc-900 border border-zinc-700 focus:border-emerald-500/60 rounded px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
          />
          <input
            type="text"
            value={newTaskNotes}
            onChange={e => setNewTaskNotes(e.target.value)}
            placeholder="Optional context / email / notes"
            className="w-full bg-zinc-900 border border-zinc-700 focus:border-emerald-500/60 rounded px-2.5 py-1 text-[11px] text-zinc-200 placeholder-zinc-600 focus:outline-none"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsAddingTask(false);
                setNewTaskTitle("");
                setNewTaskNotes("");
              }}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newTaskTitle.trim()}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
            >
              Add Task
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setIsAddingTask(true)}
          className="mt-3 w-full inline-flex items-center justify-center space-x-1.5 text-xs font-medium py-2 rounded-lg border border-dashed border-zinc-800 hover:border-emerald-500/40 text-zinc-400 hover:text-emerald-300 bg-zinc-950/30 hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Task</span>
        </button>
      )}
    </div>
  );
};
