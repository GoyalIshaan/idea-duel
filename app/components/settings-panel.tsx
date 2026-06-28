"use client";

import { KeyRound } from "lucide-react";
import type { Provider } from "@/lib/types";

export function SettingsPanel({
  openaiKey,
  anthropicKey,
  geminiKey,
  geminiKeyMode,
  geminiPlatformKeyConfigured,
  selectedProviders,
  onOpenaiKey,
  onAnthropicKey,
  onGeminiKey,
  onGeminiKeyMode
}: {
  openaiKey: string;
  anthropicKey: string;
  geminiKey: string;
  geminiKeyMode: "platform" | "personal";
  geminiPlatformKeyConfigured: boolean;
  selectedProviders: Set<Provider>;
  onOpenaiKey: (value: string) => void;
  onAnthropicKey: (value: string) => void;
  onGeminiKey: (value: string) => void;
  onGeminiKeyMode: (value: "platform" | "personal") => void;
}) {
  return (
    <div className="settings-card">
      <p>Provider keys stay in this browser. Server environment keys still work as fallback.</p>
      <ApiKeyField label="OpenAI" value={openaiKey} onChange={onOpenaiKey} active={selectedProviders.has("openai")} />
      <ApiKeyField label="Anthropic" value={anthropicKey} onChange={onAnthropicKey} active={selectedProviders.has("anthropic")} />
      <div className={`field key-field${selectedProviders.has("gemini") ? " key-active" : ""}`}>
        <span>
          <KeyRound size={15} aria-hidden="true" />
          Gemini
        </span>
        <div className="key-mode-toggle" role="radiogroup" aria-label="Gemini API key source">
          <button
            type="button"
            className={geminiKeyMode === "platform" ? "active" : ""}
            onClick={() => onGeminiKeyMode("platform")}
            role="radio"
            aria-checked={geminiKeyMode === "platform"}
          >
            Platform key
          </button>
          <button
            type="button"
            className={geminiKeyMode === "personal" ? "active" : ""}
            onClick={() => onGeminiKeyMode("personal")}
            role="radio"
            aria-checked={geminiKeyMode === "personal"}
          >
            Personal key
          </button>
        </div>
        {geminiKeyMode === "personal" ? (
          <input
            type="password"
            value={geminiKey}
            onChange={(event) => onGeminiKey(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste your Gemini API key"
          />
        ) : (
          <div className={`platform-key-note${geminiPlatformKeyConfigured ? "" : " platform-key-note-missing"}`}>
            {geminiPlatformKeyConfigured
              ? "Uses the Gemini key configured by the platform for this server."
              : "No platform Gemini key is configured on this server yet."}
          </div>
        )}
      </div>
    </div>
  );
}

function ApiKeyField({
  label,
  value,
  active,
  onChange
}: {
  label: string;
  value: string;
  active: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className={`field key-field${active ? " key-active" : ""}`}>
      <span>
        <KeyRound size={15} aria-hidden="true" />
        {label}
      </span>
      <input type="password" value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off" spellCheck={false} />
    </label>
  );
}
