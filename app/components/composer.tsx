"use client";

import { ChangeEvent, ClipboardEvent, FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { ChevronDown, Paperclip, Pause, SendHorizontal, X } from "lucide-react";
import type { ImageAttachment, Provider } from "@/lib/types";

const providerOptions: Array<{ id: Provider; label: string }> = [
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Claude" },
  { id: "gemini", label: "Gemini" }
];

export function Composer({
  concept,
  setConcept,
  onSubmit,
  canSubmit,
  isRunning,
  compact,
  onStop,
  builderProvider,
  setBuilderProvider,
  criticProvider,
  setCriticProvider,
  maxRounds,
  setMaxRounds,
  attachments,
  onAttachFiles,
  onRemoveAttachment
}: {
  concept: string;
  setConcept: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  canSubmit: boolean;
  isRunning: boolean;
  compact: boolean;
  onStop: () => void;
  builderProvider: Provider;
  setBuilderProvider: (provider: Provider) => void;
  criticProvider: Provider;
  setCriticProvider: (provider: Provider) => void;
  maxRounds: number;
  setMaxRounds: (rounds: number) => void;
  attachments: ImageAttachment[];
  onAttachFiles: (files: FileList | File[] | null) => void;
  onRemoveAttachment: (id: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [roundsOpen, setRoundsOpen] = useState(false);

  useEffect(() => {
    resizeTextarea(textareaRef.current);
  }, [concept]);

  function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    void onAttachFiles(event.target.files);
    event.target.value = "";
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const imageFiles = pastedImageFiles(event.clipboardData);
    if (imageFiles.length === 0) return;
    event.preventDefault();
    void onAttachFiles(imageFiles);
  }

  return (
    <form className={compact ? "composer composer-compact" : "composer"} onSubmit={onSubmit}>
      <div className="composer-box">
        {attachments.length > 0 && (
          <div className="attachment-strip" aria-label="Attached images">
            {attachments.map((attachment) => (
              <div className="attachment-preview" key={attachment.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageSrc(attachment)} alt="" />
                <span>{attachment.name}</span>
                <button type="button" onClick={() => onRemoveAttachment(attachment.id)} aria-label={`Remove ${attachment.name}`}>
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={textareaRef}
          value={concept}
          onChange={(event) => {
            setConcept(event.target.value);
            resizeTextarea(event.currentTarget);
          }}
          onPaste={handlePaste}
          onKeyDown={submitOnEnter}
          rows={1}
          placeholder="Drop a topic, claim, plan, image, or idea"
        />
        <div className="composer-footer">
          <div className="composer-left-actions">
            <button className="attach-button" type="button" onClick={() => fileInputRef.current?.click()} aria-label="Attach image">
              <Paperclip size={18} aria-hidden="true" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              onChange={handleFileChange}
            />
            <label>
              <span>Generator</span>
              <select value={builderProvider} onChange={(event) => setBuilderProvider(event.target.value as Provider)}>
                {providerOptions.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Adversary</span>
              <select value={criticProvider} onChange={(event) => setCriticProvider(event.target.value as Provider)}>
                {providerOptions.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="rounds-control">
              <button className="rounds-trigger" type="button" aria-expanded={roundsOpen} onClick={() => setRoundsOpen((open) => !open)}>
                <span>Max rounds</span>
                <strong>{maxRounds}</strong>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {roundsOpen && (
                <div className="rounds-menu">
                  <p className="rounds-help">Stops early on agreement. Never exceeds this cap.</p>
                  <label className="rounds-number">
                    <span>Max rounds</span>
                    <input
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={maxRounds}
                      placeholder="8"
                      onChange={(event) => setMaxRounds(parseRoundInput(event.target.value))}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          setRoundsOpen(false);
                        }
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
          {isRunning ? (
            <button className="send-button stop-button" type="button" onClick={onStop} aria-label="Stop duel">
              <Pause size={18} aria-hidden="true" />
            </button>
          ) : (
            <button className="send-button" type="submit" disabled={!canSubmit} aria-label="Start duel">
              <SendHorizontal size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export function imageSrc(image: ImageAttachment) {
  return `data:${image.mimeType};base64,${image.data}`;
}

export function isAcceptedImage(file: File) {
  return ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) && file.size <= 8 * 1024 * 1024;
}

export function readImageAttachment(file: File): Promise<ImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const [, data = ""] = result.split(",");
      resolve({
        id: crypto.randomUUID(),
        name: file.name,
        mimeType: file.type as ImageAttachment["mimeType"],
        data,
        size: file.size
      });
    };
    reader.readAsDataURL(file);
  });
}

function pastedImageFiles(data: DataTransfer) {
  return Array.from(data.items)
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
}

function parseRoundInput(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return 1;
  return Math.min(50, Math.max(1, Number(digits)));
}

function resizeTextarea(textarea: HTMLTextAreaElement | null) {
  if (!textarea) return;
  textarea.style.height = "0px";
  textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
}
