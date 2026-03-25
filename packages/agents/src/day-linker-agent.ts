import type {
  BaseAgent,
  AgentContext,
  AgentResponse,
  DayPlan,
  ScheduleEntry,
} from "@weekly-planner/shared";
import { DAY_NAMES, getWeekDates } from "@weekly-planner/shared";
import type { AiRunner } from "@weekly-planner/sdk";

const DAY_LINKING_PROMPT = `You are a day linking agent that creates continuity between days in a weekly plan.

Your job is to:
1. Organize scheduled entries into a 7-day structure
2. Handle task overflow from one day to the next
3. Add transitions and carryover items
4. Ensure each day is balanced

Current Schedule:
{SCHEDULE}

Tasks:
{TASKS}

Week Start Date: {WEEK_START}

Respond ONLY in valid JSON format:
{
  "dayPlans": [
    {
      "dayIndex": 0,
      "dayName": "Monday",
      "date": "2024-03-11",
      "entries": [
        { "taskId": "task-123", "startTime": "09:00", "endTime": "11:00" }
      ],
      "carryOver": [],
      "notes": "Start of the week"
    }
  ],
  "overflow": [
    { "taskId": "task-456", "reason": "Not enough time on Friday" }
  ]
}

Ensure all 7 days are included, even if empty.
`;

interface DayLinkingResult {
  dayPlans: Array<{
    dayIndex: number;
    dayName: string;
    date: string;
    entries: Array<{
      taskId: string;
      startTime: string;
      endTime: string;
    }>;
    carryOver?: string[];
    notes?: string;
  }>;
  overflow?: Array<{
    taskId: string;
    reason: string;
  }>;
}

export class DayLinkerAgent implements BaseAgent {
  name = "DayLinkerAgent";
  phase = "LINKING" as const;
  private runner: AiRunner;

  constructor(runner: AiRunner) {
    this.runner = runner;
  }

  canHandle(context: AgentContext): boolean {
    return context.state.scheduleEntries.length > 0;
  }

  async execute(context: AgentContext): Promise<AgentResponse> {
    try {
      const { start } = getWeekDates();

      const prompt = DAY_LINKING_PROMPT
        .replace("{SCHEDULE}", JSON.stringify(context.state.scheduleEntries, null, 2))
        .replace("{TASKS}", JSON.stringify(context.state.tasks, null, 2))
        .replace("{WEEK_START}", start.toISOString().split("T")[0]);

      const response = await this.runner.run(prompt);

      // Parse JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("Failed to extract JSON from AI response");
      }

      const result: DayLinkingResult = JSON.parse(jsonMatch[0]);

      // Convert to DayPlan format and ensure all 7 days exist
      const dayPlans: DayPlan[] = [];

      for (let i = 0; i < 7; i++) {
        const aiDayPlan = result.dayPlans.find((d) => d.dayIndex === i);
        const date = new Date(start);
        date.setDate(start.getDate() + i);

        const entries: ScheduleEntry[] = aiDayPlan?.entries.map((e) => ({
          taskId: e.taskId,
          dayIndex: i,
          startTime: e.startTime,
          endTime: e.endTime,
          isFixed: false,
        })) ?? [];

        // Calculate total scheduled minutes
        const totalMinutes = entries.reduce((sum, entry) => {
          const [startH, startM] = entry.startTime.split(":").map(Number);
          const [endH, endM] = entry.endTime.split(":").map(Number);
          return sum + (endH * 60 + endM) - (startH * 60 + startM);
        }, 0);

        dayPlans.push({
          dayIndex: i,
          dayName: DAY_NAMES[i],
          date: date.toISOString().split("T")[0],
          entries,
          carryOver: aiDayPlan?.carryOver ?? [],
          totalMinutes,
          availableMinutes: 480 - totalMinutes, // 8 hours default
        });
      }

      // Update state
      context.state.dayPlans = dayPlans;

      // Update schedule entries from day plans
      const allEntries: ScheduleEntry[] = [];
      for (const day of dayPlans) {
        allEntries.push(...day.entries);
      }
      context.state.scheduleEntries = allEntries;

      return {
        agentName: this.name,
        phase: this.phase,
        success: true,
        data: {
          dayPlans,
          overflow: result.overflow,
        },
      };
    } catch (error) {
      return {
        agentName: this.name,
        phase: this.phase,
        success: false,
        data: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
