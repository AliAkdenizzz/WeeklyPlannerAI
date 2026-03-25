import { EventEmitter } from "events";
import type {
  BaseAgent,
  AgentContext,
  AgentResponse,
  SharedState,
} from "@weekly-planner/shared";
import { createInitialState, createEmptyWeekPlan, calculateStatistics } from "@weekly-planner/shared";
import type { AiRunner, AiProvider } from "./ai/runner.js";
import { createAiRunner } from "./ai/factory.js";

export interface OrchestratorConfig {
  provider?: AiProvider;
  model?: string;
  verbose?: boolean;
}

export interface OrchestratorEvents {
  started: { timestamp: Date };
  "agent:started": { agentName: string; phase: string };
  "agent:completed": { agentName: string; success: boolean };
  "agent:error": { agentName: string; error: string };
  completed: { weekPlan: SharedState["weekPlan"]; statistics: object };
  error: Error;
  stopped: { timestamp: Date };
}

export class PlannerOrchestrator extends EventEmitter {
  private config: OrchestratorConfig;
  private agents: BaseAgent[] = [];
  private state: SharedState;
  private runner: AiRunner;
  private isRunning = false;

  constructor(config: OrchestratorConfig = {}) {
    super();
    this.config = config;
    this.state = createInitialState();
    this.runner = createAiRunner(config.provider, {
      model: config.model,
      log: config.verbose ? console.log : undefined,
    });
  }

  registerAgent(agent: BaseAgent): void {
    this.agents.push(agent);
    // Sort agents by phase order
    const phaseOrder = { CONSTRAINT: 0, BACKWARD: 1, LINKING: 2 };
    this.agents.sort((a, b) => phaseOrder[a.phase] - phaseOrder[b.phase]);
  }

  getRunner(): AiRunner {
    return this.runner;
  }

  async run(prompt: string): Promise<SharedState> {
    if (this.isRunning) {
      throw new Error("Orchestrator is already running");
    }

    this.isRunning = true;
    this.emit("started", { timestamp: new Date() });

    try {
      const results: AgentResponse[] = [];

      for (const agent of this.agents) {
        const context: AgentContext = {
          prompt,
          state: this.state,
          previousResults: results,
        };

        if (!agent.canHandle(context)) {
          continue;
        }

        this.emit("agent:started", {
          agentName: agent.name,
          phase: agent.phase,
        });

        try {
          const response = await agent.execute(context);
          results.push(response);

          if (response.success) {
            this.emit("agent:completed", {
              agentName: agent.name,
              success: true,
            });
          } else {
            this.emit("agent:error", {
              agentName: agent.name,
              error: response.error ?? "Unknown error",
            });
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          this.emit("agent:error", {
            agentName: agent.name,
            error: errorMessage,
          });
          results.push({
            agentName: agent.name,
            phase: agent.phase,
            success: false,
            data: null,
            error: errorMessage,
          });
        }
      }

      // Finalize week plan
      this.state.weekPlan = createEmptyWeekPlan();
      this.state.weekPlan.tasks = this.state.tasks;
      this.state.weekPlan.constraints = this.state.constraints;
      this.state.weekPlan.days = this.state.dayPlans.length > 0
        ? this.state.dayPlans
        : this.state.weekPlan.days;
      this.state.weekPlan.statistics = calculateStatistics(
        this.state.tasks,
        this.state.scheduleEntries
      );

      this.emit("completed", {
        weekPlan: this.state.weekPlan,
        statistics: this.state.weekPlan.statistics,
      });

      return this.state;
    } catch (error) {
      this.emit("error", error instanceof Error ? error : new Error(String(error)));
      throw error;
    } finally {
      this.isRunning = false;
      this.emit("stopped", { timestamp: new Date() });
    }
  }

  getState(): SharedState {
    return this.state;
  }

  reset(): void {
    this.state = createInitialState();
  }
}
