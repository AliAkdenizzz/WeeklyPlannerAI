# Weekly Planner

An AI-powered weekly schedule generator that transforms natural language descriptions into structured, optimized weekly plans — exported as formatted Excel spreadsheets.

## Overview

Weekly Planner takes a plain-text description of your tasks, deadlines, meetings, and constraints, then uses AI (Claude or OpenAI) to automatically build a complete weekly schedule. It applies critical path analysis to schedule tasks backward from deadlines, respects working hours and blocked times, and outputs a ready-to-use Excel file.

```
"Complete project by Friday, daily standup at 9am, 3 hours for design work"
                                    ↓
              📊 Optimized weekly Excel schedule
```

## Features

- **Natural Language Input** — describe your week in plain text; the AI figures out the rest
- **Multi-Agent Pipeline** — three specialized agents handle constraint extraction, critical path scheduling, and day-by-day organization
- **Deadline-Aware Scheduling** — tasks are scheduled backward from their deadlines using critical path analysis
- **Working Hours & Blocked Times** — respects your configured schedule and any one-off blocked slots
- **Carry-over Handling** — tasks that don't fit a day are automatically moved forward
- **Excel Export** — generates a formatted `.xlsx` file with a weekly view, task details, and statistics
- **Multiple AI Providers** — works with Anthropic Claude (default) or OpenAI

## Tech Stack

| Layer | Technology |
|---|---|
| Language | TypeScript (ES2022) |
| Runtime | Node.js (ESM) |
| Monorepo | Turborepo |
| Schema Validation | Zod |
| Excel Generation | ExcelJS |
| AI Providers | Anthropic Claude, OpenAI |

## Project Structure

```
weekly-planner/
├── apps/
│   └── cli/                        # CLI entry point
│       └── src/
│           ├── cli.ts              # Commands: init, plan, config
│           └── config-manager.ts   # ~/.weekly-planner/config.json
│
├── packages/
│   ├── shared/                     # Shared Zod schemas & types
│   │   └── src/models/
│   │       ├── task.ts             # PlanTask, ScheduleEntry
│   │       ├── constraint.ts       # Working hours, blocked times, deadlines
│   │       └── week.ts             # WeekPlan, DayPlan, Statistics
│   │
│   ├── sdk/                        # Orchestration & AI runners
│   │   └── src/
│   │       ├── orchestrator.ts     # Coordinates the agent pipeline
│   │       └── ai/                 # Claude & OpenAI runner implementations
│   │
│   └── agents/                     # Planning agents & Excel writer
│       └── src/
│           ├── constraint-agent.ts          # Extracts tasks/constraints from prompt
│           ├── backward-planner-agent.ts    # Critical path scheduling
│           ├── day-linker-agent.ts          # Builds 7-day structure
│           └── excel-writer.ts             # Generates Excel output
│
├── turbo.json
├── tsconfig.base.json
└── package.json
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm 10+
- An Anthropic or OpenAI API key

### Installation

```bash
git clone https://github.com/your-username/weekly-planner.git
cd weekly-planner
npm install
npm run build
```

### Set Your API Key

```bash
# For Claude (default)
export ANTHROPIC_API_KEY=your_api_key_here

# For OpenAI
export OPENAI_API_KEY=your_api_key_here
```

### Initialize Config

```bash
node apps/cli/dist/cli.js init
```

This creates `~/.weekly-planner/config.json` with default settings.

## Usage

### Generate a Weekly Plan

```bash
node apps/cli/dist/cli.js plan "your prompt here"
```

**Example:**

```bash
node apps/cli/dist/cli.js plan "
  Finish the API integration by Thursday.
  Daily standup at 9:00am (30 min).
  Code review session Wednesday 2pm (1 hour).
  Tasks: backend endpoints (4h), write tests (2h), update docs (1h), deploy (1h).
"
```

This outputs a `.xlsx` file in your configured output directory.

### View or Update Config

```bash
# View current config
node apps/cli/dist/cli.js config

# Change AI provider
node apps/cli/dist/cli.js config --set provider=codex

# Change output directory
node apps/cli/dist/cli.js config --set outputDir=~/schedules
```

## Configuration

Config is stored at `~/.weekly-planner/config.json`.

| Key | Default | Description |
|---|---|---|
| `defaultProvider` | `"claude"` | AI provider: `"claude"` or `"codex"` |
| `defaultModel` | `null` | Override the model (uses provider default if null) |
| `outputDir` | `"."` | Directory where Excel files are saved |
| `workingHours.start` | `"09:00"` | Work day start time |
| `workingHours.end` | `"17:00"` | Work day end time |
| `workingHours.days` | `[0,1,2,3,4]` | Working days (0=Mon … 6=Sun) |

## How It Works

The planner runs a three-stage AI agent pipeline:

```
User Prompt
    │
    ▼
┌─────────────────────┐
│  Constraint Agent   │  Extracts tasks, working hours,
│  (CONSTRAINT phase) │  blocked times, and deadlines
└────────┬────────────┘
         │
         ▼
┌─────────────────────────┐
│  Backward Planner Agent │  Schedules tasks using critical
│  (BACKWARD phase)       │  path analysis from deadlines
└────────┬────────────────┘
         │
         ▼
┌─────────────────┐
│  Day Linker     │  Organizes entries into a 7-day
│  (LINKING phase)│  view with carry-over handling
└────────┬────────┘
         │
         ▼
┌──────────────┐
│  Excel Writer │  Generates formatted .xlsx output
└──────────────┘
```

Each agent receives a shared `AgentContext` (tasks, constraints, scheduled entries) and updates it before passing to the next stage. The orchestrator emits lifecycle events (`started`, `agent:completed`, `error`, etc.) throughout the run.

## Data Models

**PlanTask**
```ts
{
  id: string
  title: string
  durationMinutes: number
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  status: "PENDING" | "SCHEDULED" | "DONE"
  dependencies: string[]        // task IDs
  tags: string[]
  deadline?: string             // ISO date
}
```

**Constraint**
```ts
{
  type: "WORKING_HOURS" | "BLOCKED_TIME" | "RECURRING_EVENT" | "DEADLINE" | "BREAK"
  timeRange: { start: string, end: string }
  recurring?: boolean
  days?: number[]
}
```

**WeekPlan**
```ts
{
  days: DayPlan[]               // 7 days
  allTasks: PlanTask[]
  allConstraints: Constraint[]
  statistics: {
    totalTasks: number
    scheduledTasks: number
    unscheduledTasks: number
    occupancyRate: number
  }
}
```

## Scripts

```bash
npm run build       # Build all packages
npm run dev         # Watch mode (tsc --watch)
npm run typecheck   # Type-check without emitting
npm run clean       # Remove all dist/ directories
npm run lint        # Lint check
```

## Excel Output

The generated `.xlsx` includes:

- **Weekly View** — color-coded schedule across all 7 days
- **Task Details** — full task list with priority, duration, status, and deadline
- **Statistics** — occupancy rate, scheduled vs. unscheduled task counts

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | When using Claude | Anthropic API key |
| `OPENAI_API_KEY` | When using Codex | OpenAI API key |

## License

MIT
