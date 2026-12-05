import { describe, it, expect } from "bun:test";
import { scrubPii, restorePii } from "../src/utils/privacy";

describe("On-Device PII Scrubber Verification", () => {
  it("masks emails, phone numbers, and API tokens deterministically and counts them", () => {
    const raw =
      "Email alice@example.com or bob.smith@acme.co.id, call +62 812-3456-7890 or (555) 123-4567, and rotate sk-proj1234567890 and Bearer mySecretToken123.";

    const { scrubbedText, map, count } = scrubPii(raw);

    expect(count).toBe(6);
    expect(scrubbedText).toContain("[EMAIL_1]");
    expect(scrubbedText).toContain("[EMAIL_2]");
    expect(scrubbedText).toContain("[PHONE_1]");
    expect(scrubbedText).toContain("[PHONE_2]");
    expect(scrubbedText).toContain("[SECRET_1]");
    expect(scrubbedText).toContain("[SECRET_2]");

    expect(scrubbedText).not.toContain("alice@example.com");
    expect(scrubbedText).not.toContain("+62 812-3456-7890");
    expect(scrubbedText).not.toContain("sk-proj1234567890");
    expect(map["[EMAIL_1]"]).toBe("alice@example.com");
  });

  it("does not misclassify ISO dates as phone numbers", () => {
    const raw = "Meeting scheduled on 2026-12-06 at 10:00 AM.";
    const { scrubbedText, count } = scrubPii(raw);

    expect(count).toBe(0);
    expect(scrubbedText).toBe(raw);
  });

  it("recursively restores PII placeholders in tasks and events", () => {
    const raw = "Sync with alice@example.com on +62 812-3456-7890 regarding ghp_abcdef123456.";
    const { map } = scrubPii(raw);

    const apiResponse = {
      tasks: [
        {
          id: "t1",
          title: "Email [EMAIL_1] and call [PHONE_1]",
          priority: "High" as const,
          reasoning: "Rotate [SECRET_1]"
        }
      ],
      events: [
        {
          id: "e1",
          title: "Call [EMAIL_1]",
          startIso: "2026-12-07T09:00:00.000Z",
          endIso: "2026-12-07T09:30:00.000Z",
          isAllDay: false,
          durationMinutes: 30,
          description: "Contact: [PHONE_1]",
          type: "meeting" as const
        }
      ]
    };

    const restored = restorePii(apiResponse, map);

    expect(restored.tasks[0].title).toBe("Email alice@example.com and call +62 812-3456-7890");
    expect(restored.tasks[0].reasoning).toBe("Rotate ghp_abcdef123456");
    expect(restored.events[0].title).toBe("Call alice@example.com");
    expect(restored.events[0].description).toBe("Contact: +62 812-3456-7890");
  });
});
