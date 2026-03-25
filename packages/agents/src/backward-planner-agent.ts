import type {
  BaseAgent,
  AgentContext,
  AgentResponse,
  PlanTask,
  ScheduleEntry,
  Constraint,
} from "@weekly-planner/shared";
import type { AiRunner } from "@weekly-planner/sdk";

const BACKWARD_PLANNING_PROMPT = `You are a backward planning agent using critical path analysis.

Given constraints and tasks with deadlines, calculate the LATEST possible start time for each task
while ensuring all deadlines are met.

Work backwards from deadlines:
1. Identify tasks with hard deadlines
2. Calculate buffer time needed
3. Determine latest start time for each task
4. Account for dependencies between tasks

Constraints:
{CONSTRAINTS}

Tasks:
{TASKS}

Respond ONLY in valid JSON format:
{
  "schedule": [
    {
      "taskId": "task-123",
      "dayIndex": 2,
      "startTime": "10:00",
      "endTime": "12:00",
      "latestStart": "14:00",
      "buffer": 240
    }
  ],
  "criticalPath": ["task-123", "task-456"],
  "warnings": ["Task X has very tight deadline"]
}

dayIndex: 0=Monday to 6=Sunday
buffer: minutes of slack time
`;

interface BackwardPlanningResult {
  schedule: Array<{
    taskId: string;
    dayIndex: number;
    startTime: string;
    endTime: string;
    latestStart?: string;
    buffer?: number;
  }>;
  criticalPath?: string[];
  warnings?: string[];
}

export class BackwardPlannerAgent implements BaseAgent {
  name = "BackwardPlannerAgent";
  phase = "BACKWARD" as const;
  private runner: AiRunner;

  constructor(runner: AiRunner) {
    this.runner = runner;
  }

  canHandle(context: AgentContext): boolean {
    return context.state.tasks.length > 0;
  }

  async execute(context: AgentContext): Promise<AgentResponse> {
    try {
      const prompt = BACKWARD_PLANNING_PROMPT
        .replace("{CONSTRAINTS}", JSON.stringify(context.state.constraints, null, 2))
        .replace("{TASKS}", JSON.stringify(context.state.tasks, null, 2));

      const response = await this.runner.run(prompt);

      // Parse JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("Failed to extract JSON from AI response");
      }

      const result: BackwardPlanningResult = JSON.parse(jsonMatch[0]);

      // Convert to ScheduleEntry format
      const scheduleEntries: ScheduleEntry[] = result.schedule.map((item) => ({
        taskId: item.taskId,
        dayIndex: item.dayIndex,
        startTime: item.startTime,
        endTime: item.endTime,
        isFixed: false,
      }));

      // Validate and fix any invalid task IDs
      const validTaskIds = new Set(context.state.tasks.map((t) => t.id));
      const validEntries = scheduleEntries.filter((entry) => {
        if (!validTaskIds.has(entry.taskId)) {
          // Try to match by index if AI used sequential IDs
          const index = parseInt(entry.taskId.replace(/\D/g, "")) - 1;
          if (index >= 0 && index < context.state.tasks.length) {
            entry.taskId = context.state.tasks[index].id;
            return true;
          }
          return false;
        }
        return true;
      });

      // Update state
      context.state.scheduleEntries = validEntries;

      return {
        agentName: this.name,
        phase: this.phase,
        success: true,
        data: {
          scheduleEntries: validEntries,
          criticalPath: result.criticalPath,
          warnings: result.warnings,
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

// Helper function to get working hours from constraints
export function getWorkingHours(constraints: Constraint[]): { start: string; end: string } {
  const workingHours = constraints.find((c) => c.type === "WORKING_HOURS");
  if (workingHours?.timeRange) {
    return workingHours.timeRange;
  }
  return { start: "09:00", end: "17:00" };
}

// Helper function to calculate end time
export function calculateEndTime(startTime: string, durationMinutes: number): string {
  const [hours, minutes] = startTime.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + durationMinutes;
  const endHours = Math.floor(totalMinutes / 60);
  const endMinutes = totalMinutes % 60;
  return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`;
}
