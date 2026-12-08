import { ActionTask } from "../types";

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;

/**
 * Extracts the first email address found in a task's title or reasoning notes.
 */
export function extractEmailFromTask(
  task: Pick<ActionTask, "title" | "reasoning">
): string | null {
  const combined = `${task.title} ${task.reasoning || ""}`;
  const match = combined.match(EMAIL_RE);
  return match ? match[0] : null;
}

/**
 * Builds a mailto: URI prefilled with task subject and context summary.
 */
export function buildTaskMailtoUrl(task: ActionTask, email: string): string {
  const lines = [
    `Hi,`,
    "",
    `Regarding: ${task.title}`,
    ...(task.reasoning?.trim() ? [`Context: ${task.reasoning.trim()}`] : []),
    `Priority: ${task.priority}`
  ];
  const subject = encodeURIComponent(task.title);
  const body = encodeURIComponent(lines.join("\n"));
  return `mailto:${email}?subject=${subject}&body=${body}`;
}

/**
 * Formats an optional ISO dueAt timestamp into a compact display string (e.g. "Fri, Dec 11, 5:00 PM").
 */
export function formatTaskDueLabel(dueAt?: string): string | null {
  if (!dueAt) return null;
  const date = new Date(dueAt);
  if (isNaN(date.getTime())) return null;
  const datePart = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit"
  });
  return `${datePart}, ${timePart}`;
}

/**
 * Formats tasks as a GitHub/Notion/Obsidian-compatible Markdown checklist.
 */
export function formatTasksMarkdown(tasks: ActionTask[]): string {
  return tasks
    .map(task => {
      const check = task.completed ? "x" : " ";
      const due = formatTaskDueLabel(task.dueAt);
      const dueSuffix = due ? ` *(Due: ${due})*` : "";
      const line = `- [${check}] **[${task.priority}]** ${task.title}${dueSuffix}`;
      if (task.reasoning?.trim()) {
        return `${line}\n  - ${task.reasoning.trim()}`;
      }
      return line;
    })
    .join("\n");
}

/**
 * Formats tasks as clean plain text suitable for Slack or WhatsApp without raw Markdown syntax.
 */
export function formatTasksPlainText(tasks: ActionTask[]): string {
  const priorityIcon: Record<ActionTask["priority"], string> = {
    High: "🔴",
    Medium: "🟡",
    Low: "🔵"
  };

  return tasks
    .map(task => {
      const due = formatTaskDueLabel(task.dueAt);
      const dueSuffix = due ? ` (Due: ${due})` : "";
      const line = task.completed
        ? `✅ ~[${task.priority}] ${task.title}${dueSuffix}~`
        : `${priorityIcon[task.priority]} [${task.priority}] ${task.title}${dueSuffix}`;
      if (task.reasoning?.trim()) {
        return `${line}\n   • ${task.reasoning.trim()}`;
      }
      return line;
    })
    .join("\n");
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Builds an RFC 4180 compliant CSV string with header Task,Priority,Status,Due,Notes.
 */
export function buildTasksCsv(tasks: ActionTask[]): string {
  const header = "Task,Priority,Status,Due,Notes";
  const rows = tasks.map(task => {
    const status = task.completed ? "Done" : "Open";
    const due = formatTaskDueLabel(task.dueAt) || "";
    const notes = task.reasoning?.trim() || "";
    return [
      escapeCsvField(task.title),
      escapeCsvField(task.priority),
      escapeCsvField(status),
      escapeCsvField(due),
      escapeCsvField(notes)
    ].join(",");
  });
  return [header, ...rows].join("\r\n");
}

/**
 * Triggers a client-side CSV download in the browser.
 */
export function downloadTasksCsv(
  filename: string,
  tasks: ActionTask[]
): void {
  const csvContent = buildTasksCsv(tasks);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
