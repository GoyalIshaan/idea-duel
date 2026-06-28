import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { createConversationForRun } from "@/lib/conversations";
import { platformGeminiKey } from "@/lib/platform-keys";
import { createRun } from "@/lib/runs";
import type { Provider } from "@/lib/types";

export const runtime = "nodejs";

const startSchema = z.object({
  concept: z.string().trim().min(12, "Give the agents at least a sentence, topic, or claim to debate."),
  openaiKey: z.string().trim().default(""),
  anthropicKey: z.string().trim().default(""),
  geminiKey: z.string().trim().default(""),
  geminiKeyMode: z.enum(["platform", "personal"]).default("platform"),
  builderProvider: z.enum(["openai", "anthropic", "gemini"]).default("openai"),
  criticProvider: z.enum(["openai", "anthropic", "gemini"]).default("anthropic"),
  maxRounds: z.union([z.literal("infinite"), z.coerce.number().int().min(1).max(50)]).default("infinite"),
  openaiModel: z.string().trim().min(1).default("gpt-5.1-mini"),
  anthropicModel: z.string().trim().min(1).default("claude-sonnet-4-5"),
  geminiModel: z.string().trim().min(1).default("gemini-2.5-flash"),
  simulate: z.boolean().default(false),
  attachments: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(180),
        mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
        data: z.string().trim().min(1),
        size: z.number().int().positive().max(8 * 1024 * 1024)
      })
    )
    .max(4)
    .default([])
});

export async function POST(request: Request) {
  const user = getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Log in to start a duel." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = startSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
      { status: 400 }
    );
  }

  const data = withServerKeys(parsed.data);
  const missingKey = data.simulate ? "" : missingProviderKey(data);
  if (missingKey) {
    return NextResponse.json({ error: missingKey }, { status: 400 });
  }

  const run = createRun({
    userId: user.id,
    concept: data.concept,
    openaiKey: data.openaiKey,
    anthropicKey: data.anthropicKey,
    geminiKey: data.geminiKey,
    builderProvider: data.builderProvider as Provider,
    criticProvider: data.criticProvider as Provider,
    maxRounds: data.maxRounds === "infinite" ? null : data.maxRounds,
    openaiModel: data.openaiModel,
    anthropicModel: data.anthropicModel,
    geminiModel: data.geminiModel,
    attachments: data.attachments,
    simulate: data.simulate
  });
  const conversation = createConversationForRun(user.id, run);

  return NextResponse.json({
    runId: run.id,
    conversation,
    status: run.status
  });
}

function withServerKeys(data: z.infer<typeof startSchema>): z.infer<typeof startSchema> {
  return {
    ...data,
    openaiKey: data.openaiKey || process.env.OPENAI_API_KEY || "",
    anthropicKey: data.anthropicKey || process.env.ANTHROPIC_API_KEY || "",
    geminiKey: data.geminiKey || platformGeminiKey()
  };
}

function missingProviderKey(data: z.infer<typeof startSchema>): string {
  const providers = new Set<Provider>([data.builderProvider as Provider, data.criticProvider as Provider]);
  if (providers.has("openai") && data.openaiKey.length < 8) return "OpenAI API key is required for the selected agents.";
  if (providers.has("anthropic") && data.anthropicKey.length < 8) {
    return "Anthropic API key is required for the selected agents.";
  }
  if (providers.has("gemini") && data.geminiKey.length < 8) {
    return data.geminiKeyMode === "platform"
      ? "Platform Gemini key is not configured for this server. Add GEMINI_API_KEY to idea-duel/.env.local or switch Gemini to Personal key."
      : "Paste your personal Gemini API key or switch Gemini to Platform key.";
  }
  return "";
}
