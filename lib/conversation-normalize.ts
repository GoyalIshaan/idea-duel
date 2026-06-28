import type { DebateMessage, ImageAttachment, Provider, RunStatus } from "./types";

export type ConversationImport = {
  id: string;
  title: string;
  prompt: string;
  builderProvider: Provider;
  criticProvider: Provider;
  maxRounds: number;
  status: RunStatus;
  systemPrompts: { builder: string; critic: string } | null;
  attachments: ImageAttachment[];
  messages: DebateMessage[];
  createdAt: number;
  updatedAt: number;
};

export function normalizeConversationImports(value: unknown, createId = () => crypto.randomUUID()): ConversationImport[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => {
      const prompt = stringValue(item.preview) || stringValue(item.prompt) || "";
      const createdAt = numberValue(item.createdAt) || Date.now();
      return {
        id: stringValue(item.id) || createId(),
        title: stringValue(item.title) || titleFromPrompt(prompt),
        prompt,
        builderProvider: providerValue(item.builderProvider) ?? "gemini",
        criticProvider: providerValue(item.criticProvider) ?? "gemini",
        maxRounds: clamp(numberValue(item.maxRounds) || 8, 1, 50),
        status: runStatusValue(item.status) ?? "stopped",
        systemPrompts: systemPromptsValue(item.systemPrompts),
        attachments: Array.isArray(item.attachments) ? item.attachments.filter(isImageAttachment) : [],
        messages: Array.isArray(item.messages) ? item.messages.filter(isDebateMessage) : [],
        createdAt,
        updatedAt: numberValue(item.updatedAt) || createdAt
      };
    })
    .filter((item) => item.prompt || item.messages.length > 0);
}

export function titleFromPrompt(prompt: string) {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  return cleaned.length > 44 ? `${cleaned.slice(0, 44)}...` : cleaned || "Untitled duel";
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function providerValue(value: unknown): Provider | null {
  return value === "openai" || value === "anthropic" || value === "gemini" ? value : null;
}

function runStatusValue(value: unknown): RunStatus | null {
  if (value === "running") return "stopped";
  return value === "idle" || value === "approved" || value === "stopped" || value === "error" || value === "max_rounds"
    ? value
    : null;
}

function systemPromptsValue(value: unknown): { builder: string; critic: string } | null {
  if (!value || typeof value !== "object") return null;
  const prompts = value as { builder?: unknown; critic?: unknown };
  return typeof prompts.builder === "string" && typeof prompts.critic === "string"
    ? { builder: prompts.builder, critic: prompts.critic }
    : null;
}

function isDebateMessage(value: unknown): value is DebateMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<DebateMessage>;
  return (
    typeof message.id === "string" &&
    providerValue(message.provider) !== null &&
    (message.role === "builder" || message.role === "critic") &&
    typeof message.round === "number" &&
    typeof message.text === "string"
  );
}

function isImageAttachment(value: unknown): value is ImageAttachment {
  if (!value || typeof value !== "object") return false;
  const image = value as Partial<ImageAttachment>;
  return (
    typeof image.id === "string" &&
    typeof image.name === "string" &&
    (image.mimeType === "image/png" || image.mimeType === "image/jpeg" || image.mimeType === "image/webp" || image.mimeType === "image/gif") &&
    typeof image.data === "string" &&
    typeof image.size === "number"
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
