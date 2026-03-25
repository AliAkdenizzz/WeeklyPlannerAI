import { z } from "zod";

export const TimeRangeSchema = z.object({
  start: z.string(), // HH:mm format
  end: z.string(), // HH:mm format
});

export type TimeRange = z.infer<typeof TimeRangeSchema>;

export const ConstraintTypeSchema = z.enum([
  "WORKING_HOURS",
  "BLOCKED_TIME",
  "RECURRING_EVENT",
  "DEADLINE",
  "BREAK",
]);

export type ConstraintType = z.infer<typeof ConstraintTypeSchema>;

export const ConstraintSchema = z.object({
  id: z.string(),
  type: ConstraintTypeSchema,
  title: z.string(),
  description: z.string().optional(),
  timeRange: TimeRangeSchema.optional(),
  days: z.array(z.number().min(0).max(6)).default([0, 1, 2, 3, 4]), // weekdays by default
  deadline: z.string().datetime().optional(),
  isRecurring: z.boolean().default(false),
});

export type Constraint = z.infer<typeof ConstraintSchema>;

export function createConstraint(
  type: ConstraintType,
  title: string,
  options: Partial<Omit<Constraint, "id" | "type" | "title">> = {}
): Constraint {
  return ConstraintSchema.parse({
    id: `constraint-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    title,
    ...options,
  });
}

export function createWorkingHours(start: string, end: string, days?: number[]): Constraint {
  return createConstraint("WORKING_HOURS", "Working Hours", {
    timeRange: { start, end },
    days: days ?? [0, 1, 2, 3, 4],
    isRecurring: true,
  });
}

export function createBlockedTime(
  title: string,
  start: string,
  end: string,
  days: number[]
): Constraint {
  return createConstraint("BLOCKED_TIME", title, {
    timeRange: { start, end },
    days,
    isRecurring: true,
  });
}

export function createDeadlineConstraint(title: string, deadline: string): Constraint {
  return createConstraint("DEADLINE", title, {
    deadline,
  });
}
