import { z } from "zod";
import type { PlanTask, ScheduleEntry } from "./task.js";
import type { Constraint } from "./constraint.js";

export const DayNameSchema = z.enum([
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]);

export type DayName = z.infer<typeof DayNameSchema>;

export const DAY_NAMES: DayName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const DayPlanSchema = z.object({
  dayIndex: z.number().min(0).max(6),
  dayName: DayNameSchema,
  date: z.string(),
  entries: z.array(z.any()), // ScheduleEntry
  carryOver: z.array(z.string()).default([]), // task IDs from previous day
  totalMinutes: z.number().default(0),
  availableMinutes: z.number().default(0),
});

export type DayPlan = z.infer<typeof DayPlanSchema>;

export const WeekPlanSchema = z.object({
  id: z.string(),
  weekStart: z.string(), // ISO date
  weekEnd: z.string(), // ISO date
  days: z.array(DayPlanSchema),
  tasks: z.array(z.any()), // PlanTask[]
  constraints: z.array(z.any()), // Constraint[]
  createdAt: z.string().datetime(),
  statistics: z.object({
    totalTasks: z.number(),
    scheduledTasks: z.number(),
    unscheduledTasks: z.number(),
    totalMinutes: z.number(),
    scheduledMinutes: z.number(),
    occupancyRate: z.number(),
  }),
});

export type WeekPlan = z.infer<typeof WeekPlanSchema>;

export function getWeekDates(startDate: Date = new Date()): { start: Date; end: Date } {
  const day = startDate.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Adjust to Monday
  const monday = new Date(startDate);
  monday.setDate(startDate.getDate() + diff);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return { start: monday, end: sunday };
}

export function createEmptyWeekPlan(startDate: Date = new Date()): WeekPlan {
  const { start, end } = getWeekDates(startDate);
  const days: DayPlan[] = [];

  for (let i = 0; i < 7; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    days.push({
      dayIndex: i,
      dayName: DAY_NAMES[i],
      date: date.toISOString().split("T")[0],
      entries: [],
      carryOver: [],
      totalMinutes: 0,
      availableMinutes: 480, // 8 hours default
    });
  }

  return {
    id: `week-${Date.now()}`,
    weekStart: start.toISOString().split("T")[0],
    weekEnd: end.toISOString().split("T")[0],
    days,
    tasks: [],
    constraints: [],
    createdAt: new Date().toISOString(),
    statistics: {
      totalTasks: 0,
      scheduledTasks: 0,
      unscheduledTasks: 0,
      totalMinutes: 0,
      scheduledMinutes: 0,
      occupancyRate: 0,
    },
  };
}

export function calculateStatistics(
  tasks: PlanTask[],
  scheduleEntries: ScheduleEntry[]
): WeekPlan["statistics"] {
  const scheduledTaskIds = new Set(scheduleEntries.map((e) => e.taskId));
  const scheduledTasks = tasks.filter((t) => scheduledTaskIds.has(t.id));
  const unscheduledTasks = tasks.filter((t) => !scheduledTaskIds.has(t.id));

  const totalMinutes = tasks.reduce((sum, t) => sum + t.duration, 0);
  const scheduledMinutes = scheduledTasks.reduce((sum, t) => sum + t.duration, 0);

  return {
    totalTasks: tasks.length,
    scheduledTasks: scheduledTasks.length,
    unscheduledTasks: unscheduledTasks.length,
    totalMinutes,
    scheduledMinutes,
    occupancyRate: totalMinutes > 0 ? Math.round((scheduledMinutes / totalMinutes) * 100) : 0,
  };
}
