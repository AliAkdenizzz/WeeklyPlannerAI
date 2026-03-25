export interface AiRunner {
  run(prompt: string, isPlanning?: boolean): Promise<string>;
}

export type AiProvider = "claude" | "codex";

export const PROVIDER = {
  CLAUDE: "claude" as const,
  CODEX: "codex" as const,
};

export const DEFAULT_MODEL: Record<AiProvider, string> = {
  claude: "claude-sonnet-4-20250514",
  codex: "codex-mini-latest",
};

export type LogFn = (message: string) => void;
