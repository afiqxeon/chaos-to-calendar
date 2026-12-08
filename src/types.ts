import { z } from "zod";

const OptionalNullableString = z
  .string()
  .nullish()
  .transform(v => {
    if (v === null || v === undefined) return undefined;
    const trimmed = v.trim();
    if (!trimmed || trimmed.toLowerCase() === "null") return undefined;
    return trimmed;
  });

export const ActionTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  priority: z.enum(["High", "Medium", "Low"]),
  reasoning: OptionalNullableString,
  completed: z.boolean().optional(),
  scheduledEventId: z.string().optional(),
  dueAt: OptionalNullableString
});

export const ExportActionSchema = z.enum(["google", "outlook", "ics"]);
export type ExportAction = z.infer<typeof ExportActionSchema>;

export const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startIso: z.string(),
  endIso: z.string(),
  isAllDay: z.boolean(),
  durationMinutes: z.number(),
  description: OptionalNullableString,
  location: OptionalNullableString,
  type: z.enum(["meeting", "deadline", "event"]),
  addedToCalendar: z.boolean().optional(),
  lastExportAction: ExportActionSchema.optional()
});

export const ExtractionResponseSchema = z.object({
  tasks: z.array(ActionTaskSchema),
  events: z.array(CalendarEventSchema)
});

export type ActionTask = z.infer<typeof ActionTaskSchema>;
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;
export type ExtractionResponse = z.infer<typeof ExtractionResponseSchema>;

