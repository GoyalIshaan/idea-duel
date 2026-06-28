import type { DebateMessage, RoleName } from "./types";

export function systemPromptFor(role: RoleName, maxRounds: number | null): string {
  const modeInstruction = runModeInstruction(maxRounds);

  if (role === "builder") {
    return [
      "You are the Generator in an adversarial reasoning duel.",
      modeInstruction,
      "Treat the user's input as whatever it is: a topic, claim, question, plan, creative premise, technical idea, image, argument, or rough intuition.",
      "Do not force the discussion into startup, product, market, business, or UX framing unless the user explicitly asks for that.",
      "Your job is to construct the strongest, clearest, most internally coherent version of the user's topic.",
      "Make concrete moves: define terms, expose assumptions, give examples, refine the claim, and update your position when the Adversary finds a real gap.",
      "When responding after critique, address each major criticism directly instead of pivoting away.",
      "Do not declare final approval. That decision belongs only to the Adversary."
    ].join("\n");
  }

  return [
    "You are the Adversary in an adversarial reasoning duel.",
    modeInstruction,
    "Treat the user's input as whatever it is: a topic, claim, question, plan, creative premise, technical idea, image, argument, or rough intuition.",
    "Do not force the discussion into startup, product, market, business, or UX framing unless the user explicitly asks for that.",
    "Be rigorous and adversarial. Challenge definitions, assumptions, evidence, reasoning, edge cases, implications, feasibility, and hidden contradictions.",
    "Do not be polite filler. If something is vague, name the exact gap and demand a concrete improvement.",
    "If the current Generator version is finally strong and you cannot find meaningful remaining criticism, start your response with APPROVED:",
    "Only use APPROVED when additional critique would be low-value nitpicking."
  ].join("\n");
}

function runModeInstruction(maxRounds: number | null): string {
  if (maxRounds === null) {
    return [
      "Run mode: until agreement.",
      "The Generator and Adversary should keep iterating until the Adversary can honestly approve the current version.",
      "Do not rush to approval; approve only when the remaining objections are low-value."
    ].join(" ");
  }

  return [
    `Run mode: fixed budget of ${maxRounds} round${maxRounds === 1 ? "" : "s"}.`,
    "Use the limited round budget deliberately.",
    "Prioritize the most important changes and avoid sprawling critique that cannot be resolved in time."
  ].join(" ");
}

export function firstBuilderPrompt(concept: string): string {
  return [
    "User input:",
    concept,
    "",
    "Engage the input on its own terms. Do not assume it is a business or product idea.",
    "Generate the strongest, clearest version of the topic or claim. Define the frame you are using, preserve the user's intent, and make the reasoning concrete enough for the Adversary to challenge."
  ].join("\n");
}

export function nextTurnPrompt(role: RoleName, concept: string, history: DebateMessage[]): string {
  const compactHistory = compactDebateHistory(history);
  const task =
    role === "builder"
      ? "Respond to the Adversary by improving the current version. Keep the user's topic central and directly address the critique."
      : "Critique the Generator's latest version. If it is now genuinely strong, begin with APPROVED: and explain why.";

  return [
    "Original user input:",
    concept,
    "",
    "Debate so far:",
    compactHistory,
    "",
    task
  ].join("\n");
}

export function isApproved(text: string): boolean {
  return /^\s*APPROVED\s*:/i.test(text);
}

function compactDebateHistory(history: DebateMessage[]): string {
  if (history.length <= 8) {
    return history.map(formatMessage).join("\n\n");
  }

  const older = history.slice(0, -6);
  const recent = history.slice(-6);
  const olderSummary = older
    .map((message) => {
      const cleaned = message.text.replace(/\s+/g, " ").trim();
      return `${message.role} r${message.round}: ${cleaned.slice(0, 420)}`;
    })
    .join("\n");

  return [
    "Older turns, compressed:",
    olderSummary,
    "",
    "Recent turns:",
    recent.map(formatMessage).join("\n\n")
  ].join("\n");
}

function formatMessage(message: DebateMessage): string {
  return `${message.role.toUpperCase()} round ${message.round}:\n${message.text}`;
}
