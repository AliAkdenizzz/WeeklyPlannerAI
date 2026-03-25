import type {
  BaseAgent,
  AgentContext,
  AgentResponse,
  Constraint,
  PlanTask,
} from "@weekly-planner/shared";
import {
  createWorkingHours,
  createBlockedTime,
  createDeadlineConstraint,
  createTask,
} from "@weekly-planner/shared";
import type { AiRunner } from "@weekly-planner/sdk";

const CONSTRAINT_PROMPT = `You are a constraint extraction agent. Analyze the user's planning request and extract:

1. Working hours (e.g., "9-17", "9am to 5pm")
2. Blocked times/meetings (e.g., "standup at 9am", "lunch 12-13")
3. Deadlines (e.g., "by Friday", "due March 15")
4. Tasks with their estimated durations

Respond ONLY in valid JSON format:
{
  "workingHours": { "start": "09:00", "end": "17:00", "days": [0,1,2,3,4] },
  "blockedTimes": [
    { "title": "Daily Standup", "start": "09:00", "end": "09:30", "days": [0,1,2,3,4] }
  ],
  "deadlines": [
    { "title": "Project submission", "deadline": "2024-03-15T17:00:00Z" }
  ],
  "tasks": [
    { "title": "Complete project", "duration": 480, "priority": "HIGH", "deadline": "2024-03-15T17:00:00Z" }
  ]
}

Duration is in minutes. Days are 0=Monday to 6=Sunday.
If a value is not specified, use sensible defaults (9-17 work hours, weekdays only).

User request: `;

interface ConstraintExtractionResult {
  workingHours?: { start: string; end: string; days?: number[] };
  blockedTimes?: Array<{ title: string; start: string; end: string; days: number[] }>;
  deadlines?: Array<{ title: string; deadline: string }>;
  tasks?: Array<{
    title: string;
    duration: number;
    priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    deadline?: string;
    description?: string;
  }>;
}

export class ConstraintAgent implements BaseAgent {
  name = "ConstraintAgent";
  phase = "CONSTRAINT" as const;
  private runner: AiRunner;

  constructor(runner: AiRunner) {
    this.runner = runner;
  }

  canHandle(_context: AgentContext): boolean {
    return true; // Always runs first
  }

  async execute(context: AgentContext): Promise<AgentResponse> {
    try {
      const response = await this.runner.run(CONSTRAINT_PROMPT + context.prompt);

      // Parse JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("Failed to extract JSON from AI response");
      }

      const result: ConstraintExtractionResult = JSON.parse(jsonMatch[0]);

      const constraints: Constraint[] = [];
      const tasks: PlanTask[] = [];

      // Process working hours
      if (result.workingHours) {
        constraints.push(
          createWorkingHours(
            result.workingHours.start,
            result.workingHours.end,
            result.workingHours.days
          )
        );
      } else {
        // Default working hours
        constraints.push(createWorkingHours("09:00", "17:00"));
      }

      // Process blocked times
      if (result.blockedTimes) {
        for (const blocked of result.blockedTimes) {
          constraints.push(
            createBlockedTime(blocked.title, blocked.start, blocked.end, blocked.days)
          );
        }
      }

      // Process deadlines
      if (result.deadlines) {
        for (const deadline of result.deadlines) {
          constraints.push(createDeadlineConstraint(deadline.title, deadline.deadline));
        }
      }

      // Process tasks
      if (result.tasks) {
        for (const task of result.tasks) {
          tasks.push(
            createTask(task.title, task.duration, {
              priority: task.priority ?? "MEDIUM",
              deadline: task.deadline,
              description: task.description,
            })
          );
        }
      }

      // Update state
      context.state.constraints = constraints;
      context.state.tasks = tasks;

      return {
        agentName: this.name,
        phase: this.phase,
        success: true,
        data: { constraints, tasks },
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
