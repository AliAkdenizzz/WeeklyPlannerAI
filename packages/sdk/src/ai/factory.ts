import type { AiRunner, AiProvider, LogFn } from "./runner.js";
import { PROVIDER, DEFAULT_MODEL } from "./runner.js";
import { ClaudeRunner } from "./claude-runner.js";
import { CodexRunner } from "./codex-runner.js";

export interface AiRunnerConfig {
  model?: string;
  log?: LogFn;
}

export function createAiRunner(
  provider: AiProvider | undefined,
  config: AiRunnerConfig = {}
): AiRunner {
  const resolvedProvider = provider ?? PROVIDER.CLAUDE;
  const model = config.model ?? DEFAULT_MODEL[resolvedProvider];

  switch (resolvedProvider) {
    case PROVIDER.CODEX:
      return new CodexRunner(model, config.log);
    default:
      return new ClaudeRunner(model, config.log);
  }
}
