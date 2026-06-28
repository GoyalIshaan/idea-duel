import { describe, expect, it } from "vitest";
import { normalizeConversationImports, titleFromPrompt } from "@/lib/conversation-normalize";

describe("conversation import normalization", () => {
  it("normalizes legacy localStorage conversations", () => {
    const imported = normalizeConversationImports(
      [
        {
          id: "legacy-1",
          title: "",
          preview: "what is life?",
          builderProvider: "gemini",
          criticProvider: "gemini",
          maxRounds: 99,
          status: "running",
          attachments: [],
          messages: [
            {
              id: "message-1",
              role: "builder",
              provider: "gemini",
              round: 1,
              text: "Use $x^2$."
            }
          ]
        }
      ],
      () => "generated"
    );

    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({
      id: "legacy-1",
      title: "what is life?",
      prompt: "what is life?",
      maxRounds: 50,
      status: "stopped"
    });
    expect(imported[0].messages[0].text).toBe("Use $x^2$.");
  });

  it("creates compact titles from prompts", () => {
    expect(titleFromPrompt("   a small idea   ")).toBe("a small idea");
    expect(titleFromPrompt("x".repeat(60))).toBe(`${"x".repeat(44)}...`);
  });
});
