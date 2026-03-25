import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { homedir } from "os";

export interface PlannerConfig {
  defaultProvider: "claude" | "codex";
  defaultModel?: string;
  outputDir: string;
  workingHours: {
    start: string;
    end: string;
    days: number[];
  };
}

const DEFAULT_CONFIG: PlannerConfig = {
  defaultProvider: "claude",
  outputDir: ".",
  workingHours: {
    start: "09:00",
    end: "17:00",
    days: [0, 1, 2, 3, 4], // Monday to Friday
  },
};

export function getConfigPath(): string {
  return join(homedir(), ".weekly-planner", "config.json");
}

export function isInitialized(): boolean {
  return existsSync(getConfigPath());
}

export function loadConfig(): PlannerConfig {
  const configPath = getConfigPath();

  if (!existsSync(configPath)) {
    return DEFAULT_CONFIG;
  }

  try {
    const content = readFileSync(configPath, "utf-8");
    return { ...DEFAULT_CONFIG, ...JSON.parse(content) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: PlannerConfig): void {
  const configPath = getConfigPath();
  const configDir = dirname(configPath);

  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true });
  }

  writeFileSync(configPath, JSON.stringify(config, null, 2));
}

export function initializeConfig(): PlannerConfig {
  const config = DEFAULT_CONFIG;
  saveConfig(config);
  return config;
}

export function getOutputPath(filename?: string): string {
  const config = loadConfig();
  const name = filename ?? `week-plan-${new Date().toISOString().split("T")[0]}.xlsx`;
  return join(config.outputDir, name);
}
