#!/usr/bin/env node

import { parseArgs } from "node:util";
import { PlannerOrchestrator, PROVIDER, type AiProvider } from "@weekly-planner/sdk";
import {
  ConstraintAgent,
  BackwardPlannerAgent,
  DayLinkerAgent,
  writeWeekPlanToExcel,
} from "@weekly-planner/agents";
import {
  loadConfig,
  saveConfig,
  initializeConfig,
  isInitialized,
  getOutputPath,
  type PlannerConfig,
} from "./config-manager.js";

// ANSI colors
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  red: "\x1b[31m",
};

function printBanner(): void {
  console.log(`
${c.cyan}╔═══════════════════════════════════════╗
║     ${c.bold}Weekly Planner CLI${c.reset}${c.cyan}                 ║
║     AI-Powered Schedule Generator     ║
╚═══════════════════════════════════════╝${c.reset}
`);
}

function resolveProvider(input?: string): AiProvider {
  if (!input) return PROVIDER.CLAUDE;
  if (input === PROVIDER.CLAUDE || input === PROVIDER.CODEX) return input;

  console.error(`${c.red}Error: invalid provider '${input}'. Use 'claude' or 'codex'.${c.reset}`);
  process.exit(1);
}

async function initCommand(): Promise<void> {
  console.log(`${c.blue}Initializing Weekly Planner...${c.reset}\n`);

  if (isInitialized()) {
    console.log(`${c.yellow}Config already exists. Overwriting...${c.reset}`);
  }

  const config = initializeConfig();
  console.log(`${c.green}Created config at: ~/.weekly-planner/config.json${c.reset}`);
  console.log(`\nDefault settings:`);
  console.log(`  Provider: ${config.defaultProvider}`);
  console.log(`  Working hours: ${config.workingHours.start} - ${config.workingHours.end}`);
  console.log(`  Output directory: ${config.outputDir}`);
  console.log(`\n${c.green}Initialization complete!${c.reset}`);
  console.log(`\nNext steps:`);
  console.log(`  1. Set your API key: ${c.dim}export ANTHROPIC_API_KEY=your-key${c.reset}`);
  console.log(`  2. Create a plan: ${c.dim}planner plan "your weekly tasks..."${c.reset}`);
}

async function planCommand(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    options: {
      provider: { type: "string", short: "p" },
      model: { type: "string", short: "m" },
      output: { type: "string", short: "o" },
      verbose: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
    strict: false,
    allowPositionals: true,
  });

  if (values.help) {
    console.log(`
${c.bold}Usage:${c.reset} planner plan [options] "<prompt>"

${c.bold}Options:${c.reset}
  -p, --provider <provider>  AI provider (claude or codex)
  -m, --model <model>        Model to use
  -o, --output <file>        Output Excel file path
  -v, --verbose              Show detailed output
  -h, --help                 Show this help

${c.bold}Examples:${c.reset}
  planner plan "Finish report by Friday, daily standup at 9am"
  planner plan --provider codex --output myplan.xlsx "Project deadline March 15"
`);
    return;
  }

  const prompt = positionals.join(" ");
  if (!prompt) {
    console.error(`${c.red}Error: Please provide a planning prompt.${c.reset}`);
    console.log(`Example: planner plan "Your tasks and constraints here..."`);
    process.exit(1);
  }

  const config = loadConfig();
  const provider = resolveProvider(values.provider as string ?? config.defaultProvider);
  const model = values.model as string | undefined;
  const outputPath = (values.output as string) ?? getOutputPath();
  const verbose = values.verbose as boolean ?? false;

  console.log(`${c.blue}Creating weekly plan...${c.reset}\n`);
  console.log(`${c.dim}Provider: ${provider}${c.reset}`);
  console.log(`${c.dim}Output: ${outputPath}${c.reset}\n`);

  // Create orchestrator
  const orchestrator = new PlannerOrchestrator({
    provider,
    model,
    verbose,
  });

  // Register agents
  const runner = orchestrator.getRunner();
  orchestrator.registerAgent(new ConstraintAgent(runner));
  orchestrator.registerAgent(new BackwardPlannerAgent(runner));
  orchestrator.registerAgent(new DayLinkerAgent(runner));

  // Set up event listeners
  orchestrator.on("started", () => {
    console.log(`${c.magenta}[STARTED]${c.reset} Processing request...`);
  });

  orchestrator.on("agent:started", (data) => {
    console.log(`${c.cyan}[AGENT]${c.reset} ${data.agentName} (${data.phase})`);
  });

  orchestrator.on("agent:completed", (data) => {
    console.log(`${c.green}[DONE]${c.reset} ${data.agentName}`);
  });

  orchestrator.on("agent:error", (data) => {
    console.log(`${c.red}[ERROR]${c.reset} ${data.agentName}: ${data.error}`);
  });

  orchestrator.on("completed", async (data) => {
    console.log(`\n${c.green}[COMPLETED]${c.reset} Plan generated successfully!`);
    console.log(`\n${c.bold}Statistics:${c.reset}`);
    const stats = data.statistics as Record<string, unknown>;
    console.log(`  Total tasks: ${stats.totalTasks}`);
    console.log(`  Scheduled: ${stats.scheduledTasks}`);
    console.log(`  Unscheduled: ${stats.unscheduledTasks}`);
    console.log(`  Occupancy: ${stats.occupancyRate}%`);
  });

  // Handle graceful shutdown
  const handleSignal = async (signal: string) => {
    console.log(`\n${c.yellow}Received ${signal}. Stopping...${c.reset}`);
    process.exit(0);
  };

  process.on("SIGINT", () => handleSignal("SIGINT"));
  process.on("SIGTERM", () => handleSignal("SIGTERM"));

  try {
    // Run the orchestrator
    const state = await orchestrator.run(prompt);

    // Write to Excel
    if (state.weekPlan) {
      console.log(`\n${c.blue}Writing Excel file...${c.reset}`);
      await writeWeekPlanToExcel(state.weekPlan, outputPath);
      console.log(`${c.green}Excel file saved: ${outputPath}${c.reset}`);
    } else {
      console.error(`${c.red}Error: No week plan generated.${c.reset}`);
      process.exit(1);
    }
  } catch (error) {
    console.error(`${c.red}Error: ${error instanceof Error ? error.message : error}${c.reset}`);
    process.exit(1);
  }
}

async function configCommand(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    options: {
      set: { type: "string", short: "s" },
      help: { type: "boolean", short: "h" },
    },
    strict: false,
    allowPositionals: true,
  });

  if (values.help) {
    console.log(`
${c.bold}Usage:${c.reset} planner config [options]

${c.bold}Options:${c.reset}
  --set <key=value>  Set a configuration value
  -h, --help         Show this help

${c.bold}Examples:${c.reset}
  planner config                         Show current config
  planner config --set provider=codex    Set default provider
  planner config --set outputDir=./plans Set output directory
`);
    return;
  }

  const config = loadConfig();

  if (values.set) {
    const [key, value] = (values.set as string).split("=");
    if (!key || value === undefined) {
      console.error(`${c.red}Error: Invalid format. Use --set key=value${c.reset}`);
      process.exit(1);
    }

    if (key === "provider" || key === "defaultProvider") {
      config.defaultProvider = resolveProvider(value);
    } else if (key === "outputDir") {
      config.outputDir = value;
    } else if (key === "model" || key === "defaultModel") {
      config.defaultModel = value;
    } else {
      console.error(`${c.red}Error: Unknown config key '${key}'${c.reset}`);
      process.exit(1);
    }

    saveConfig(config);
    console.log(`${c.green}Config updated: ${key} = ${value}${c.reset}`);
  } else {
    console.log(`${c.bold}Current configuration:${c.reset}\n`);
    console.log(JSON.stringify(config, null, 2));
  }
}

function showHelp(): void {
  console.log(`
${c.bold}Usage:${c.reset} planner <command> [options]

${c.bold}Commands:${c.reset}
  init              Initialize configuration
  plan <prompt>     Create a weekly plan from prompt
  config            View or modify configuration

${c.bold}Options:${c.reset}
  -h, --help        Show help for a command

${c.bold}Examples:${c.reset}
  planner init
  planner plan "Complete project by Friday, standup every day at 9am"
  planner plan --provider codex --output week.xlsx "Sprint tasks..."
  planner config --set provider=codex

${c.bold}Environment:${c.reset}
  ANTHROPIC_API_KEY   Required for Claude provider
  OPENAI_API_KEY      Required for Codex provider
`);
}

async function main(): Promise<void> {
  printBanner();

  const command = process.argv[2];
  const args = process.argv.slice(3);

  switch (command) {
    case "init":
      await initCommand();
      break;
    case "plan":
      await planCommand(args);
      break;
    case "config":
      await configCommand(args);
      break;
    case "help":
    case "--help":
    case "-h":
      showHelp();
      break;
    default:
      if (command) {
        console.error(`${c.red}Unknown command: ${command}${c.reset}\n`);
      }
      showHelp();
      process.exit(command ? 1 : 0);
  }
}

main().catch((err) => {
  console.error(`${c.red}Fatal error: ${err.message}${c.reset}`);
  process.exit(1);
});
