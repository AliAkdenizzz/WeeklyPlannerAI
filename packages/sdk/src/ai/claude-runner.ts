import type { AiRunner, LogFn } from "./runner.js";

export class ClaudeRunner implements AiRunner {
  private model: string;
  private log: LogFn;

  constructor(model: string, log?: LogFn) {
    this.model = model;
    this.log = log ?? console.log;
  }

  async run(prompt: string, _isPlanning?: boolean): Promise<string> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY environment variable is not set");
    }

    this.log(`[Claude] Running with model: ${this.model}`);

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Claude API error: ${response.status} - ${error}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const content = data.content?.[0];

    if (content?.type === "text" && content.text) {
      return content.text;
    }

    throw new Error("Unexpected response format from Claude API");
  }
}
