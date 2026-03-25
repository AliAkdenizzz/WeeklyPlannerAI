import type { AiRunner, LogFn } from "./runner.js";

export class CodexRunner implements AiRunner {
  private model: string;
  private log: LogFn;

  constructor(model: string, log?: LogFn) {
    this.model = model;
    this.log = log ?? console.log;
  }

  async run(prompt: string, _isPlanning?: boolean): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY environment variable is not set");
    }

    this.log(`[Codex] Running with model: ${this.model}`);

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        input: prompt,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Codex API error: ${response.status} - ${error}`);
    }

    const data = (await response.json()) as {
      output_text?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.output_text ?? data.choices?.[0]?.message?.content ?? "";
  }
}
