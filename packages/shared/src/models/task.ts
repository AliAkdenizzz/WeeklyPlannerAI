import { z } from "zod";

export const TaskPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export type TaskPriority = z.infer<typeof TaskPrioritySchema>;

export const TaskStatusSchema = z.enum([
  "PENDING",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const PlanTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  duration: z.number().min(15), // minutes
  deadline: z.string().datetime().optional(),
  priority: TaskPrioritySchema.default("MEDIUM"),
  status: TaskStatusSchema.default("PENDING"),
  dependencies: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
});

export type PlanTask = z.infer<typeof PlanTaskSchema>;

export const ScheduleEntrySchema = z.object({
  taskId: z.string(),
  dayIndex: z.number().min(0).max(6), // 0 = Monday
  startTime: z.string(), // HH:mm format
  endTime: z.string(), // HH:mm format
  isFixed: z.boolean().default(false),
});

export type ScheduleEntry = z.infer<typeof ScheduleEntrySchema>;

export function createTask(
  title: string,
  duration: number,
  options: Partial<Omit<PlanTask, "id" | "title" | "duration">> = {}
): PlanTask {
  return PlanTaskSchema.parse({
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    duration,
    ...options,
  });
}
