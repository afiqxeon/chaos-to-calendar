import { describe, it, expect } from "bun:test";
import {
  buildTaskMailtoUrl,
  buildTasksCsv,
  extractEmailFromTask,
  formatTaskDueLabel,
  formatTasksMarkdown,
  formatTasksPlainText
} from "../src/lib/taskExport";
import { ActionTask } from "../src/types";

const SAMPLE_TASKS: ActionTask[] = [
  {
    id: "t1",
    title: 'Send "Q4" proposal, SOW to alex.rivera@acme.test',
    priority: "High",
    reasoning: "Client requested pricing\nInclude discount tier",
    dueAt: "2026-12-11T17:00:00.000Z",
    completed: false
  },
  {
    id: "t2",
    title: "Update internal wiki",
    priority: "Low",
    completed: true
  }
];

describe("Task Export & Smart Email Extraction Verification", () => {
  const expectedDue = formatTaskDueLabel(SAMPLE_TASKS[0].dueAt)!;

  it("formats tasks as Markdown checklist with indented notes and Due label", () => {
    const md = formatTasksMarkdown(SAMPLE_TASKS);
    expect(md).toContain(
      `- [ ] **[High]** Send "Q4" proposal, SOW to alex.rivera@acme.test *(Due: ${expectedDue})*`
    );
    expect(md).toContain("  - Client requested pricing\nInclude discount tier");
    expect(md).toContain("- [x] **[Low]** Update internal wiki");
  });

  it("formats tasks as clean plain text for Slack / WhatsApp without raw markdown", () => {
    const plain = formatTasksPlainText(SAMPLE_TASKS);
    expect(plain).toContain(
      `🔴 [High] Send "Q4" proposal, SOW to alex.rivera@acme.test (Due: ${expectedDue})`
    );
    expect(plain).toContain("✅ ~[Low] Update internal wiki~");
    expect(plain).not.toContain("**[High]**");
  });

  it("builds RFC 4180 compliant CSV escaping commas, double quotes, and newlines with Due column", () => {
    const csv = buildTasksCsv(SAMPLE_TASKS);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Task,Priority,Status,Due,Notes");
    expect(csv).toContain(
      `"Send ""Q4"" proposal, SOW to alex.rivera@acme.test",High,Open,"${expectedDue}","Client requested pricing\nInclude discount tier"`
    );
    expect(csv).toContain("Update internal wiki,Low,Done,,");
  });

  it("extracts email addresses from task title or notes and builds mailto URL", () => {
    expect(extractEmailFromTask(SAMPLE_TASKS[0])).toBe("alex.rivera@acme.test");
    expect(extractEmailFromTask(SAMPLE_TASKS[1])).toBeNull();

    const mailto = buildTaskMailtoUrl(SAMPLE_TASKS[0], "alex.rivera@acme.test");
    expect(mailto.startsWith("mailto:alex.rivera@acme.test?subject=")).toBe(true);
    expect(mailto).toContain("body=");
    expect(mailto).toContain(encodeURIComponent("Priority: High"));
  });
});
