export type Provider = "openai" | "anthropic" | "gemini";

export type RoleName = "builder" | "critic";

export type RunStatus = "idle" | "running" | "approved" | "stopped" | "error" | "max_rounds";

export type DebateMessage = {
  id: string;
  role: RoleName;
  provider: Provider;
  round: number;
  text: string;
};

export type UserProfile = {
  id: string;
  email: string;
  displayName: string;
  createdAt: number;
  updatedAt: number;
};

export type ImageAttachment = {
  id: string;
  name: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
  data: string;
  size: number;
};

export type ConversationRecord = {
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

export type ProviderContentPart =
  | { type: "text"; text: string }
  | { type: "image"; image: ImageAttachment };

export type ProviderMessage = {
  role: "user" | "assistant";
  content: string | ProviderContentPart[];
};

export type RunConfig = {
  userId: string;
  concept: string;
  openaiKey: string;
  anthropicKey: string;
  geminiKey: string;
  builderProvider: Provider;
  criticProvider: Provider;
  maxRounds: number | null;
  openaiModel: string;
  anthropicModel: string;
  geminiModel: string;
  attachments: ImageAttachment[];
  simulate: boolean;
};

export type RunEvent =
  | { type: "run_started"; runId: string; concept: string; maxRounds: number | null }
  | { type: "system_prompts"; builder: string; critic: string }
  | { type: "turn_started"; messageId: string; role: RoleName; provider: Provider; round: number }
  | { type: "token_delta"; messageId: string; role: RoleName; delta: string }
  | { type: "turn_completed"; message: DebateMessage; approved: boolean }
  | { type: "verdict"; status: RunStatus; reason: string }
  | { type: "error"; message: string }
  | { type: "run_completed"; status: RunStatus };

export type StoredRun = {
  id: string;
  userId: string;
  config: RunConfig;
  messages: DebateMessage[];
  status: RunStatus;
  stopRequested: boolean;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
};

export type TurnRequest = {
  provider: Provider;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: ProviderMessage[];
  signal?: AbortSignal;
};
