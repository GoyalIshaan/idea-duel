import { afterEach, describe, expect, it, vi } from "vitest";
import { streamProviderTurn } from "@/lib/providers";

describe("streamProviderTurn", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses Gemini SSE streams with CRLF separators", async () => {
    const body = [
      'data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]} }]}',
      "",
      'data: {"candidates":[{"content":{"parts":[{"text":"world"}]} }]}',
      "",
      ""
    ].join("\r\n");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status: 200 }))
    );

    const chunks = [];
    for await (const chunk of streamProviderTurn({
      provider: "gemini",
      apiKey: "test-key",
      model: "gemini-test",
      systemPrompt: "Be useful.",
      messages: [{ role: "user", content: "Say hello." }]
    })) {
      chunks.push(chunk);
    }

    expect(chunks.join("")).toBe("Hello world");
  });

  it("forwards image parts to Gemini", async () => {
    let requestBody: unknown;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url, init) => {
        requestBody = JSON.parse(String((init as RequestInit).body));
        return new Response('data: {"candidates":[{"content":{"parts":[{"text":"saw it"}]}}]}\n\n', { status: 200 });
      })
    );

    for await (const chunk of streamProviderTurn({
      provider: "gemini",
      apiKey: "test-key",
      model: "gemini-test",
      systemPrompt: "Be useful.",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Describe this image." },
            {
              type: "image",
              image: {
                id: "image-1",
                name: "image.png",
                mimeType: "image/png",
                data: "abc123",
                size: 123
              }
            }
          ]
        }
      ]
    })) {
      void chunk;
      // Drain stream.
    }

    expect(requestBody).toMatchObject({
      contents: [
        {
          parts: [
            { text: "Describe this image." },
            { inlineData: { mimeType: "image/png", data: "abc123" } }
          ]
        }
      ]
    });
    expect(requestBody).not.toHaveProperty("generationConfig.maxOutputTokens");
  });

  it("reports Gemini max token truncation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('data: {"candidates":[{"finishReason":"MAX_TOKENS"}]}\n\n', { status: 200 }))
    );

    await expect(async () => {
      for await (const chunk of streamProviderTurn({
        provider: "gemini",
        apiKey: "test-key",
        model: "gemini-test",
        systemPrompt: "Be useful.",
        messages: [{ role: "user", content: "Write a lot." }]
      })) {
        void chunk;
      }
    }).rejects.toThrow("Gemini response hit the max token limit");
  });
});
