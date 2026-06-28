"use client";

import { useEffect, useRef } from "react";
import type { DebateMessage, ImageAttachment, Provider, RoleName } from "@/lib/types";
import { imageSrc } from "./composer";
import { MessageContent } from "./message-content";
import { ProviderLogo, providerMeta } from "./provider-logo";

export type TurnDraft = {
  id: string;
  role: RoleName;
  provider: Provider;
  round: number;
  text: string;
};

export function ChatTranscript({
  prompt,
  attachments,
  messages,
  drafts,
  builderProvider,
  criticProvider,
  systemPrompts
}: {
  prompt: string;
  attachments: ImageAttachment[];
  messages: DebateMessage[];
  drafts: TurnDraft[];
  builderProvider: Provider;
  criticProvider: Provider;
  systemPrompts: { builder: string; critic: string } | null;
}) {
  const transcriptRef = useRef<HTMLElement | null>(null);
  const streamItems = [
    ...messages.map((item) => ({ ...item, isDraft: false })),
    ...drafts.map((item) => ({ ...item, isDraft: true }))
  ].sort((a, b) => {
    if (a.round !== b.round) return a.round - b.round;
    if (a.role === b.role) return 0;
    return a.role === "builder" ? -1 : 1;
  });
  const lastStreamText = streamItems.at(-1)?.text ?? "";

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (!transcript) return;
    transcript.scrollTo({ top: transcript.scrollHeight, behavior: "smooth" });
  }, [streamItems.length, lastStreamText, systemPrompts]);

  return (
    <section className="chat-transcript" aria-label="Debate transcript" ref={transcriptRef}>
      {prompt && (
        <div className="prompt-card">
          <span>Prompt shared with both agents</span>
          {attachments.length > 0 && (
            <div className="prompt-attachments" aria-label="Submitted images">
              {attachments.map((attachment) => (
                <figure key={attachment.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageSrc(attachment)} alt={attachment.name} />
                  <figcaption>{attachment.name}</figcaption>
                </figure>
              ))}
            </div>
          )}
          <p>{prompt}</p>
        </div>
      )}

      {streamItems.map((item, index) => (
        <div className="chat-turn" key={item.id}>
          <article className={`agent-message agent-message-${item.role}`}>
            <div className="agent-avatar">
              <ProviderLogo provider={item.role === "builder" ? builderProvider : criticProvider} />
            </div>
            <div className="agent-copy">
              <div className="agent-meta">
                <strong>{item.role === "builder" ? "Generator" : "Adversary"}</strong>
                <span>
                  {providerMeta(item.provider).label} · Round {item.round}
                </span>
              </div>
              <MessageContent text={item.text} isStreaming={item.isDraft} />
            </div>
          </article>
          {handoffText(item, streamItems[index + 1]) && <div className="handoff-note">{handoffText(item, streamItems[index + 1])}</div>}
        </div>
      ))}

      {systemPrompts && (
        <details className="system-prompt-drawer">
          <summary>System prompts used for this duel</summary>
          <div>
            <strong>Generator</strong>
            <pre>{systemPrompts.builder}</pre>
          </div>
          <div>
            <strong>Adversary</strong>
            <pre>{systemPrompts.critic}</pre>
          </div>
        </details>
      )}
    </section>
  );
}

function handoffText(current: DebateMessage | TurnDraft, next?: DebateMessage | TurnDraft) {
  if (!current.text) return "";
  if (current.role === "builder") {
    return next?.role === "critic"
      ? "Generator made its case. Adversary is deciding whether to challenge or approve."
      : "Generator made its case and is ready to stop here if the Adversary agrees.";
  }

  if (/^\s*APPROVED\s*:/i.test(current.text)) {
    return "Adversary approved the current version. The duel is complete.";
  }

  return next?.role === "builder"
    ? "Adversary pushed back. Generator can revise or concede."
    : "Adversary made its point and can either approve next or keep challenging.";
}
