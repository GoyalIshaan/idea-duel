import type { Provider, ProviderContentPart, ProviderMessage, TurnRequest } from "./types";

const ANTHROPIC_MAX_TOKENS = 8192;

export async function* streamProviderTurn(request: TurnRequest): AsyncGenerator<string> {
  if (request.provider === "openai") {
    yield* streamOpenAiTurn(request);
    return;
  }

  if (request.provider === "anthropic") {
    yield* streamAnthropicTurn(request);
    return;
  }

  yield* streamGeminiTurn(request);
}

async function* streamOpenAiTurn(request: TurnRequest): AsyncGenerator<string> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${request.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: request.model,
      instructions: request.systemPrompt,
      input: toOpenAiMessages(request.messages),
      stream: true
    }),
    signal: request.signal
  });

  if (!response.ok || !response.body) {
    throw new Error(await providerError("OpenAI", response));
  }

  for await (const event of parseSse(response.body)) {
    const data = event.data as { delta?: unknown; response?: { incomplete_details?: { reason?: unknown } } };
    if (event.type === "response.output_text.delta" && typeof data.delta === "string") {
      yield data.delta;
    }
    if (event.type === "response.incomplete") {
      const reason = data.response?.incomplete_details?.reason;
      throw new Error(`OpenAI response was incomplete${typeof reason === "string" ? `: ${reason}` : "."}`);
    }
  }
}

async function* streamAnthropicTurn(request: TurnRequest): AsyncGenerator<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": request.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: request.model,
      system: request.systemPrompt,
      messages: toAnthropicMessages(request.messages),
      max_tokens: ANTHROPIC_MAX_TOKENS,
      stream: true
    }),
    signal: request.signal
  });

  if (!response.ok || !response.body) {
    throw new Error(await providerError("Anthropic", response));
  }

  for await (const event of parseSse(response.body)) {
    const data = event.data as { delta?: { type?: unknown; text?: unknown; stop_reason?: unknown } };
    const delta = data.delta;
    if (event.type === "content_block_delta" && delta?.type === "text_delta" && typeof delta.text === "string") {
      yield delta.text;
    }
    if (event.type === "message_delta" && delta?.stop_reason === "max_tokens") {
      throw new Error("Claude response hit the max token limit before finishing.");
    }
  }
}

async function* streamGeminiTurn(request: TurnRequest): AsyncGenerator<string> {
  const model = encodeURIComponent(request.model);
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: {
        "x-goog-api-key": request.apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: request.systemPrompt }]
        },
        contents: toGeminiContents(request.messages)
      }),
      signal: request.signal
    }
  );

  if (!response.ok || !response.body) {
    throw new Error(await providerError("Gemini", response));
  }

  for await (const event of parseSse(response.body)) {
    const data = event.data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> }; finishReason?: unknown }>;
    };
    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    for (const part of parts) {
      if (typeof part.text === "string") {
        yield part.text;
      }
    }
    if (candidate?.finishReason === "MAX_TOKENS") {
      throw new Error("Gemini response hit the max token limit before finishing.");
    }
  }
}

function toOpenAiMessages(messages: ProviderMessage[]) {
  return messages.map((message) => ({
    role: message.role,
    content:
      typeof message.content === "string"
        ? message.content
        : message.content.map((part) =>
            part.type === "text"
              ? { type: "input_text", text: part.text }
              : { type: "input_image", image_url: imageDataUrl(part) }
          )
  }));
}

function toAnthropicMessages(messages: ProviderMessage[]) {
  return messages.map((message) => ({
    role: message.role,
    content:
      typeof message.content === "string"
        ? message.content
        : message.content.map((part) =>
            part.type === "text"
              ? { type: "text", text: part.text }
              : {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: part.image.mimeType,
                    data: part.image.data
                  }
                }
          )
  }));
}

function toGeminiContents(messages: ProviderMessage[]) {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts:
      typeof message.content === "string"
        ? [{ text: message.content }]
        : message.content.map((part) =>
            part.type === "text"
              ? { text: part.text }
              : {
                  inlineData: {
                    mimeType: part.image.mimeType,
                    data: part.image.data
                  }
                }
          )
  }));
}

function imageDataUrl(part: Extract<ProviderContentPart, { type: "image" }>) {
  return `data:${part.image.mimeType};base64,${part.image.data}`;
}

async function providerError(provider: Provider | "OpenAI" | "Anthropic" | "Gemini", response: Response): Promise<string> {
  let detail = "";
  try {
    const body = await response.json();
    detail = body?.error?.message || body?.message || JSON.stringify(body);
  } catch {
    detail = await response.text().catch(() => "");
  }

  return `${provider} request failed (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`;
}

async function* parseSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<{ type: string; data: unknown }> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split(/\r?\n\r?\n/);
    buffer = chunks.pop() ?? "";

    for (const chunk of chunks) {
      const parsed = parseSseChunk(chunk);
      if (parsed) {
        yield parsed;
      }
    }
  }

  const parsed = parseSseChunk(buffer);
  if (parsed) {
    yield parsed;
  }
}

function parseSseChunk(chunk: string): { type: string; data: unknown } | null {
  const lines = chunk.split(/\r?\n/);
  const eventLine = lines.find((line) => line.startsWith("event:"));
  const dataLines = lines.filter((line) => line.startsWith("data:"));
  const rawData = dataLines.map((line) => line.slice(5).trimStart()).join("\n");

  if (!rawData || rawData === "[DONE]") {
    return null;
  }

  try {
    return {
      type: eventLine?.slice(6).trim() || "",
      data: JSON.parse(rawData)
    };
  } catch {
    return null;
  }
}
