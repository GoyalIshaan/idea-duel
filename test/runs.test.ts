import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnRequest } from "@/lib/types";

const outputs: string[] = [];

vi.mock("@/lib/providers", () => ({
  streamProviderTurn: async function* (_request: TurnRequest) {
    void _request;
    const next = outputs.shift() ?? "";
    yield next;
  }
}));

describe("executeRun", () => {
  beforeEach(() => {
    outputs.length = 0;
  });

  it("stops when the critic approves", async () => {
    const { createRun, executeRun, getRun } = await import("@/lib/runs");
    outputs.push("Sharper concept", "APPROVED: This is now strong.");

    const created = createRun(baseConfig());
    const run = getRun(created.id);
    expect(run).toBeDefined();

    const events = [];
    for await (const event of executeRun(run!)) {
      events.push(event);
    }

    expect(events.some((event) => event.type === "verdict" && event.status === "approved")).toBe(true);
    expect(run!.messages).toHaveLength(2);
  });

  it("stops at max rounds without approval", async () => {
    const { createRun, executeRun, getRun } = await import("@/lib/runs");
    outputs.push("First build", "Still weak", "Second build", "Still weak");

    const created = createRun(baseConfig({ maxRounds: 2 }));
    const run = getRun(created.id);
    expect(run).toBeDefined();

    const events = [];
    for await (const event of executeRun(run!)) {
      events.push(event);
    }

    expect(events.some((event) => event.type === "verdict" && event.status === "max_rounds")).toBe(true);
    expect(run!.messages).toHaveLength(4);
  });
});

function baseConfig(overrides = {}) {
  return {
    userId: "user-test",
    concept: "A founder concept debate tool",
    openaiKey: "openai-test-key",
    anthropicKey: "anthropic-test-key",
    geminiKey: "gemini-test-key",
    builderProvider: "openai" as const,
    criticProvider: "anthropic" as const,
    maxRounds: 8,
    openaiModel: "gpt-5.1-mini",
    anthropicModel: "claude-sonnet-4-5",
    geminiModel: "gemini-2.5-flash",
    ...overrides
  };
}
