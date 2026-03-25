// Models
export * from "./models/task.js";
export * from "./models/constraint.js";
export * from "./models/week.js";

// Agent types
export type AgentPhase = "CONSTRAINT" | "BACKWARD" | "LINKING";

export interface AgentContext {
  prompt: string;
  state: SharedState;
  previousResults?: AgentResponse[];
}

export interface AgentResponse {
  agentName: string;
  phase: AgentPhase;
  success: boolean;
  data: unknown;
  error?: string;
}

export interface SharedState {
  constraints: import("./models/constraint.js").Constraint[];
  tasks: import("./models/task.js").PlanTask[];
  scheduleEntries: import("./models/task.js").ScheduleEntry[];
  dayPlans: import("./models/week.js").DayPlan[];
  weekPlan?: import("./models/week.js").WeekPlan;
}

export function createInitialState(): SharedState {
  return {
    constraints: [],
    tasks: [],
    scheduleEntries: [],
    dayPlans: [],
    weekPlan: undefined,
  };
}

// Base Agent interface
export interface BaseAgent {
  name: string;
  phase: AgentPhase;
  canHandle(context: AgentContext): boolean;
  execute(context: AgentContext): Promise<AgentResponse>;
}
