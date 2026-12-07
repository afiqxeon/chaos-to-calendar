import { z } from "zod";

export const ActionTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  priority: z.enum(["High", "Medium", "Low"]),
  reasoning: z.string().optional(),
  completed: z.boolean().optional()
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
  description: z.string().optional(),
  location: z.string().optional(),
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

