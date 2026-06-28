import { firstBuilderPrompt, isApproved, nextTurnPrompt, systemPromptFor } from "./prompts";
import { streamProviderTurn } from "./providers";
import type {
  DebateMessage,
  ImageAttachment,
  ProviderMessage,
  RoleName,
  RunConfig,
  RunEvent,
  RunStatus,
  StoredRun
} from "./types";

const runs = new Map<string, StoredRun>();

export function createRun(config: RunConfig): StoredRun {
  const id = crypto.randomUUID();
  const run: StoredRun = {
    id,
    userId: config.userId,
    config: {
      ...config,
      attachments: config.attachments ?? [],
      simulate: config.simulate ?? false
    },
    messages: [],
    status: "idle",
    stopRequested: false,
    createdAt: Date.now()
  };

  runs.set(id, run);
  return sanitizeRun(run);
}

export function getRun(id: string): StoredRun | undefined {
  return runs.get(id);
}

export function stopRun(id: string): boolean {
  const run = runs.get(id);
  if (!run) return false;
  run.stopRequested = true;
  run.status = run.status === "running" ? "stopped" : run.status;
  return true;
}

export async function* executeRun(run: StoredRun, signal?: AbortSignal): AsyncGenerator<RunEvent> {
  if (run.status !== "idle") {
    yield { type: "error", message: "This run has already started." };
    return;
  }

  run.status = "running";
  run.startedAt = Date.now();
  yield { type: "run_started", runId: run.id, concept: run.config.concept, maxRounds: run.config.maxRounds };
  yield {
    type: "system_prompts",
    builder: systemPromptFor("builder", run.config.maxRounds),
    critic: systemPromptFor("critic", run.config.maxRounds)
  };

  try {
    for (let round = 1; run.config.maxRounds === null || round <= run.config.maxRounds; round += 1) {
      if (shouldStop(run, signal)) {
        yield* complete(run, "stopped", "Stopped by user.");
        return;
      }

      yield* runTurn(run, "builder", round, signal);

      if (shouldStop(run, signal)) {
        yield* complete(run, "stopped", "Stopped by user.");
        return;
      }

      const criticMessage = yield* runTurn(run, "critic", round, signal);
      if (isApproved(criticMessage.text)) {
        yield* complete(run, "approved", "Adversary approved the current version.");
        return;
      }
    }

    yield* complete(run, "max_rounds", "Reached the maximum debate rounds.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "The debate failed.";
    run.status = "error";
    run.completedAt = Date.now();
    yield { type: "error", message };
    yield { type: "run_completed", status: "error" };
  }
}

function shouldStop(run: StoredRun, signal?: AbortSignal): boolean {
  return run.stopRequested || signal?.aborted === true;
}

async function* runTurn(
  run: StoredRun,
  role: RoleName,
  round: number,
  signal?: AbortSignal
): AsyncGenerator<RunEvent, DebateMessage, unknown> {
  const messageId = crypto.randomUUID();
  const provider = role === "builder" ? run.config.builderProvider : run.config.criticProvider;
  const apiKey = apiKeyFor(run.config, provider);
  const model = modelFor(run.config, provider);
  let text = "";

  yield { type: "turn_started", messageId, role, provider, round };

  const isFirstBuilderTurn = role === "builder" && run.messages.length === 0;
  const prompt = isFirstBuilderTurn
    ? firstBuilderPrompt(run.config.concept)
    : nextTurnPrompt(role, run.config.concept, run.messages);

  const messages: ProviderMessage[] = [
    {
      role: "user",
      content: promptWithAttachments(prompt, isFirstBuilderTurn ? run.config.attachments : [])
    }
  ];

  const stream = run.config.simulate
    ? streamSimulatedTurn(run, role, round)
    : streamProviderTurn({
        provider,
        apiKey,
        model,
        systemPrompt: systemPromptFor(role, run.config.maxRounds),
        messages,
        signal
      });

  for await (const delta of stream) {
    if (shouldStop(run, signal)) break;
    text += delta;
    yield { type: "token_delta", messageId, role, delta };
  }

  const finalText = text.trim();
  if (!finalText && !shouldStop(run, signal)) {
    throw new Error(`${providerMeta(provider)} returned an empty response.`);
  }

  const message: DebateMessage = {
    id: messageId,
    role,
    provider,
    round,
    text: finalText
  };

  run.messages.push(message);
  yield { type: "turn_completed", message, approved: role === "critic" && isApproved(message.text) };
  return message;
}

async function* streamSimulatedTurn(run: StoredRun, role: RoleName, round: number): AsyncGenerator<string> {
  const concept = run.config.concept.replace(/\s+/g, " ").trim();
  const approvedRound = run.config.maxRounds === null ? 3 : Math.min(3, run.config.maxRounds);
  const text =
    role === "builder"
      ? simulatedBuilderTurn(concept, round)
      : simulatedCriticTurn(concept, round, approvedRound);

  for (const chunk of chunkText(text)) {
    await delay(55);
    yield chunk;
  }
}

function simulatedBuilderTurn(concept: string, round: number) {
  if (round === 1) {
    return [
      `I would frame the topic this way: ${concept}.`,
      "The strongest version should first define what is being claimed or explored, then separate what is known, what is assumed, and what remains uncertain.",
      "That gives the Adversary a real structure to test instead of turning the prompt into a generic pitch."
    ].join("\n\n");
  }

  return [
    `Revision ${round}: tighten the position around the most important weakness from the previous critique.`,
    "The improved version should preserve the user's topic, make the key assumption explicit, and answer the strongest objection directly.",
    "That keeps the duel focused on reasoning quality rather than drifting into an unrelated business framing."
  ].join("\n\n");
}

function simulatedCriticTurn(concept: string, round: number, approvedRound: number) {
  if (round >= approvedRound) {
    return [
      "APPROVED: The current version is clear enough to stand.",
      "It preserves the user's topic, states its assumptions, answers the strongest objections, and no longer has a major unresolved gap worth another round."
    ].join("\n\n");
  }

  return [
    `Critique ${round}: the current version of "${concept}" still has an unresolved gap.`,
    "It needs sharper definitions, clearer evidence, and a better answer to the strongest counterexample.",
    "Force the next Generator turn to improve the reasoning itself, not reframe the topic as a product or business pitch."
  ].join("\n\n");
}

function chunkText(text: string) {
  const chunks = text.match(/.{1,72}(\s|$)/g);
  return chunks?.map((chunk) => chunk) ?? [text];
}

function promptWithAttachments(prompt: string, attachments: ImageAttachment[]): ProviderMessage["content"] {
  if (attachments.length === 0) return prompt;
  return [
    { type: "text", text: prompt },
    ...attachments.map((image) => ({
      type: "image" as const,
      image
    }))
  ];
}

async function* complete(run: StoredRun, status: RunStatus, reason: string): AsyncGenerator<RunEvent> {
  run.status = status;
  run.completedAt = Date.now();
  yield { type: "verdict", status, reason };
  yield { type: "run_completed", status };
}

function sanitizeRun(run: StoredRun): StoredRun {
  return {
    ...run,
    config: {
      ...run.config,
      openaiKey: "",
      anthropicKey: "",
      geminiKey: ""
    }
  };
}

function apiKeyFor(config: RunConfig, provider: StoredRun["config"]["builderProvider"]): string {
  if (provider === "openai") return config.openaiKey;
  if (provider === "anthropic") return config.anthropicKey;
  return config.geminiKey;
}

function modelFor(config: RunConfig, provider: StoredRun["config"]["builderProvider"]): string {
  if (provider === "openai") return config.openaiModel;
  if (provider === "anthropic") return config.anthropicModel;
  return config.geminiModel;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function providerMeta(provider: StoredRun["config"]["builderProvider"]) {
  if (provider === "openai") return "OpenAI";
  if (provider === "anthropic") return "Claude";
  return "Gemini";
}
