"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { AuthPanel } from "./components/auth-panel";
import { ChatTranscript, type TurnDraft } from "./components/chat-transcript";
import { Composer, isAcceptedImage, readImageAttachment } from "./components/composer";
import { providerMeta } from "./components/provider-logo";
import { SettingsPanel } from "./components/settings-panel";
import { Sidebar } from "./components/sidebar";
import { normalizeConversationImports, type ConversationImport } from "@/lib/conversation-normalize";
import type { ConversationRecord, DebateMessage, ImageAttachment, Provider, RoleName, RunEvent, RunStatus, UserProfile } from "@/lib/types";

type UiRunEvent = RunEvent & {
  messageId?: string;
  role?: RoleName;
  provider?: Provider;
  round?: number;
  delta?: string;
  message?: DebateMessage;
  status?: RunStatus;
  builder?: string;
  critic?: string;
};

const STORAGE_KEYS = {
  conversations: "idea-duel-conversations",
  openaiKey: "idea-duel-openai-key",
  anthropicKey: "idea-duel-anthropic-key",
  geminiKey: "idea-duel-gemini-key",
  geminiKeyMode: "idea-duel-gemini-key-mode"
};

export default function Home() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [concept, setConcept] = useState("");
  const [openaiKey, setOpenaiKey] = useState(() => readStorageValue(STORAGE_KEYS.openaiKey));
  const [anthropicKey, setAnthropicKey] = useState(() => readStorageValue(STORAGE_KEYS.anthropicKey));
  const [geminiKey, setGeminiKey] = useState(() => readStorageValue(STORAGE_KEYS.geminiKey));
  const [geminiKeyMode, setGeminiKeyMode] = useState<"platform" | "personal">(() => readGeminiKeyMode());
  const [geminiPlatformKeyConfigured, setGeminiPlatformKeyConfigured] = useState(false);
  const [builderProvider, setBuilderProvider] = useState<Provider>("gemini");
  const [criticProvider, setCriticProvider] = useState<Provider>("gemini");
  const [maxRounds, setMaxRounds] = useState(8);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [importCandidates, setImportCandidates] = useState<ConversationImport[]>(() => readLocalConversations());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [submittedAttachments, setSubmittedAttachments] = useState<ImageAttachment[]>([]);
  const [messages, setMessages] = useState<DebateMessage[]>([]);
  const [submittedPrompt, setSubmittedPrompt] = useState("");
  const [systemPrompts, setSystemPrompts] = useState<{ builder: string; critic: string } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TurnDraft>>({});
  const [status, setStatus] = useState<RunStatus>("idle");
  const [error, setError] = useState("");
  const [runId, setRunId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const sourceRef = useRef<EventSource | null>(null);
  const startingRef = useRef(false);

  const activeDrafts = Object.values(drafts);
  const currentDraft = activeDrafts[0] ?? null;
  const hasRunContent = Boolean(submittedPrompt) || messages.length > 0 || activeDrafts.length > 0 || status === "running";
  const canSubmit = concept.trim().length > 2 && status !== "running" && Boolean(user);
  const matchupLabel = `${providerMeta(builderProvider).label} vs ${providerMeta(criticProvider).label}`;
  const selectedProviders = new Set<Provider>([builderProvider, criticProvider]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setStorageReady(true);
      void refreshSession();
      void refreshProviderStatus();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (user) void refreshConversations();
  }, [user]);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem(STORAGE_KEYS.openaiKey, openaiKey);
  }, [openaiKey, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem(STORAGE_KEYS.anthropicKey, anthropicKey);
  }, [anthropicKey, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem(STORAGE_KEYS.geminiKey, geminiKey);
  }, [geminiKey, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem(STORAGE_KEYS.geminiKeyMode, geminiKeyMode);
  }, [geminiKeyMode, storageReady]);

  useEffect(() => {
    if (!error || hasRunContent) return;
    const timeout = window.setTimeout(() => setError(""), 4200);
    return () => window.clearTimeout(timeout);
  }, [error, hasRunContent]);

  async function refreshSession() {
    const response = await fetch("/api/auth/me");
    const payload = await response.json();
    setUser(payload.user ?? null);
    setAuthReady(true);
  }

  async function refreshConversations() {
    const response = await fetch("/api/conversations");
    if (!response.ok) return;
    const payload = await response.json();
    setConversations(payload.conversations ?? []);
  }

  async function refreshProviderStatus() {
    const response = await fetch("/api/providers/status").catch(() => null);
    if (!response?.ok) return;
    const payload = await response.json();
    setGeminiPlatformKeyConfigured(Boolean(payload.geminiPlatformKeyConfigured));
  }

  async function startRun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedConcept = concept.trim();
    if (!trimmedConcept || status === "running" || startingRef.current) return;

    startingRef.current = true;
    sourceRef.current?.close();
    setMessages([]);
    setSubmittedPrompt(trimmedConcept);
    setSubmittedAttachments(attachments);
    setSystemPrompts(null);
    setDrafts({});
    setError("");
    setRunId(null);
    setStatus("running");
    setConcept("");
    setAttachments([]);

    const response = await fetch("/api/runs/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        concept: trimmedConcept,
        openaiKey,
        anthropicKey,
        geminiKey: geminiKeyMode === "personal" ? geminiKey : "",
        geminiKeyMode,
        builderProvider,
        criticProvider,
        maxRounds,
        attachments,
        simulate: false
      })
    });

    const payload = await response.json();
    if (!response.ok) {
      startingRef.current = false;
      setStatus("error");
      setError(payload.error ?? "Could not start the run.");
      return;
    }

    const conversation = payload.conversation as ConversationRecord;
    setRunId(payload.runId);
    setActiveConversationId(conversation.id);
    setConversationInList(conversation);
    subscribe(payload.runId, conversation.id);
  }

  function subscribe(id: string, conversationId: string) {
    const source = new EventSource(`/api/runs/${id}/events`);
    sourceRef.current = source;

    source.addEventListener("turn_started", (event) => {
      const data = parseEvent(event);
      if (!data.messageId || !data.role || !data.provider || typeof data.round !== "number") return;
      setDrafts({
        [data.messageId]: {
          id: data.messageId,
          role: data.role,
          provider: data.provider,
          round: data.round,
          text: ""
        }
      });
    });

    source.addEventListener("system_prompts", (event) => {
      const data = parseEvent(event);
      if (!data.builder || !data.critic) return;
      const prompts = { builder: data.builder, critic: data.critic };
      setSystemPrompts(prompts);
      patchConversation(conversationId, { systemPrompts: prompts });
    });

    source.addEventListener("token_delta", (event) => {
      const data = parseEvent(event);
      if (!data.messageId || !data.delta) return;
      setDrafts((current) => {
        const draft = current[data.messageId!];
        if (!draft) return current;
        return {
          ...current,
          [data.messageId!]: {
            ...draft,
            text: `${draft.text}${data.delta}`
          }
        };
      });
    });

    source.addEventListener("turn_completed", (event) => {
      const data = parseEvent(event);
      if (!data.message) return;
      const message = data.message;
      setMessages((current) => {
        const next = [...current, message];
        patchConversation(conversationId, { messages: next });
        return next;
      });
      setDrafts((current) => {
        const next = { ...current };
        delete next[message.id];
        return next;
      });
    });

    source.addEventListener("verdict", (event) => {
      const data = parseEvent(event);
      if (!data.status) return;
      setStatus(data.status);
      patchConversation(conversationId, { status: data.status });
    });

    source.addEventListener("error", (event) => {
      const data = parseEvent(event);
      const message = typeof data.message === "string" ? data.message : "The run failed.";
      startingRef.current = false;
      setDrafts({});
      setStatus("error");
      setError(message);
      patchConversation(conversationId, { status: "error" });
      source.close();
    });

    source.addEventListener("run_completed", (event) => {
      const data = parseEvent(event);
      if (!data.status) return;
      startingRef.current = false;
      setDrafts({});
      setStatus(data.status);
      patchConversation(conversationId, { status: data.status });
      void refreshConversations();
      source.close();
    });

    source.onerror = () => {
      startingRef.current = false;
      setDrafts({});
      if (status === "running") {
        setStatus("error");
        setError("The event stream closed unexpectedly.");
        patchConversation(conversationId, { status: "error" });
      }
      source.close();
    };
  }

  async function stopRun() {
    if (!runId) return;
    startingRef.current = false;
    await fetch(`/api/runs/${runId}/stop`, { method: "POST" });
    sourceRef.current?.close();
    setStatus("stopped");
    patchConversation(activeConversationId, { status: "stopped" });
    void refreshConversations();
  }

  function resetRun() {
    startingRef.current = false;
    sourceRef.current?.close();
    setActiveConversationId(null);
    setMessages([]);
    setSubmittedPrompt("");
    setSubmittedAttachments([]);
    setSystemPrompts(null);
    setDrafts({});
    setStatus("idle");
    setError("");
    setRunId(null);
    setAttachments([]);
  }

  async function loadConversation(id: string) {
    startingRef.current = false;
    sourceRef.current?.close();
    const response = await fetch(`/api/conversations/${id}`);
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Could not load that duel.");
      return;
    }
    const summary = payload.conversation as ConversationRecord;
    setConversationInList(summary);
    setActiveConversationId(summary.id);
    setConcept("");
    setMessages(summary.messages ?? []);
    setSubmittedPrompt(summary.prompt);
    setSubmittedAttachments(summary.attachments ?? []);
    setSystemPrompts(summary.systemPrompts ?? null);
    setDrafts({});
    setError("");
    setStatus(summary.status === "running" ? "stopped" : (summary.status ?? "idle"));
    setRunId(null);
    setAttachments([]);
    setBuilderProvider(summary.builderProvider ?? "gemini");
    setCriticProvider(summary.criticProvider ?? "gemini");
    setMaxRounds(summary.maxRounds ?? 8);
  }

  async function importLocalHistory() {
    if (importCandidates.length === 0) return;
    const response = await fetch("/api/conversations/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversations: importCandidates })
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Could not import local duels.");
      return;
    }
    localStorage.removeItem(STORAGE_KEYS.conversations);
    setImportCandidates([]);
    setConversations(payload.conversations ?? []);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    resetRun();
    setConversations([]);
    setUser(null);
  }

  async function addAttachments(files: FileList | File[] | null) {
    if (!files?.length) return;
    setError("");
    const nextFiles = Array.from(files);
    const availableSlots = Math.max(0, 4 - attachments.length);
    if (availableSlots === 0) {
      setError("Remove an image before adding another one.");
      return;
    }

    const accepted: ImageAttachment[] = [];
    for (const file of nextFiles.slice(0, availableSlots)) {
      if (!isAcceptedImage(file)) {
        setError("Use PNG, JPEG, WebP, or GIF images under 8 MB.");
        continue;
      }
      accepted.push(await readImageAttachment(file));
    }

    if (nextFiles.length > availableSlots) {
      setError("Only four images can be attached to a duel.");
    }

    setAttachments((current) => [...current, ...accepted]);
  }

  function patchConversation(id: string | null, patch: Partial<ConversationRecord>) {
    if (!id) return;
    setConversations((current) =>
      current.map((conversation) => (conversation.id === id ? { ...conversation, ...patch, updatedAt: Date.now() } : conversation))
    );
  }

  function setConversationInList(conversation: ConversationRecord) {
    setConversations((current) => [conversation, ...current.filter((item) => item.id !== conversation.id)]);
  }

  function clearInputError() {
    if (error && !hasRunContent) setError("");
  }

  function toggleSidebarCollapsed() {
    setSettingsOpen(false);
    setSidebarCollapsed((collapsed) => !collapsed);
  }

  if (!authReady) {
    return <main className="loading-shell">Loading Idea Duel...</main>;
  }

  if (!user) {
    return <AuthPanel onAuthenticated={setUser} />;
  }

  return (
    <main className={`chat-shell${sidebarCollapsed ? " chat-shell-collapsed" : ""}`}>
      <Sidebar
        user={user}
        status={status}
        conversations={conversations}
        activeConversationId={activeConversationId}
        importCount={importCandidates.length}
        settingsOpen={settingsOpen}
        collapsed={sidebarCollapsed}
        settingsPanel={
          <SettingsPanel
            openaiKey={openaiKey}
            anthropicKey={anthropicKey}
            geminiKey={geminiKey}
            geminiKeyMode={geminiKeyMode}
            geminiPlatformKeyConfigured={geminiPlatformKeyConfigured}
            selectedProviders={selectedProviders}
            onOpenaiKey={(value) => {
              clearInputError();
              setOpenaiKey(value);
            }}
            onAnthropicKey={(value) => {
              clearInputError();
              setAnthropicKey(value);
            }}
            onGeminiKey={(value) => {
              clearInputError();
              setGeminiKey(value);
            }}
            onGeminiKeyMode={(value) => {
              clearInputError();
              setGeminiKeyMode(value);
            }}
          />
        }
        onNew={resetRun}
        onLoad={loadConversation}
        onImport={importLocalHistory}
        onToggleSettings={() => setSettingsOpen((open) => !open)}
        onToggleCollapsed={toggleSidebarCollapsed}
        onLogout={logout}
      />

      <section className={`chat-main${hasRunContent ? " chat-main-active" : ""}`} aria-label="Idea duel">
        <div className="top-strip">
          <strong>{matchupLabel}</strong>
          <span>{currentDraft ? `${roleLabel(currentDraft.role)} speaking` : statusLabel(status)}</span>
        </div>

        {hasRunContent ? (
          <div className="duel-workspace">
            <ChatTranscript
              prompt={submittedPrompt}
              attachments={submittedAttachments}
              messages={messages}
              drafts={activeDrafts}
              builderProvider={builderProvider}
              criticProvider={criticProvider}
              systemPrompts={status === "approved" || status === "max_rounds" ? systemPrompts : null}
            />
          </div>
        ) : (
          <div className="start-screen">
            <h1>Where should we begin?</h1>
            <p>Start with a topic, claim, image, question, plan, or rough idea. The Generator strengthens it; the Adversary tests it.</p>
          </div>
        )}

        {error && (
          <div className="notice notice-error composer-toast" role="alert">
            <ShieldAlert size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Composer
          concept={concept}
          setConcept={(value) => {
            clearInputError();
            setConcept(value);
          }}
          onSubmit={startRun}
          canSubmit={canSubmit}
          isRunning={status === "running"}
          compact={hasRunContent}
          onStop={stopRun}
          builderProvider={builderProvider}
          setBuilderProvider={(provider) => {
            clearInputError();
            setBuilderProvider(provider);
          }}
          criticProvider={criticProvider}
          setCriticProvider={(provider) => {
            clearInputError();
            setCriticProvider(provider);
          }}
          maxRounds={maxRounds}
          setMaxRounds={setMaxRounds}
          attachments={attachments}
          onAttachFiles={addAttachments}
          onRemoveAttachment={(id) => setAttachments((current) => current.filter((attachment) => attachment.id !== id))}
        />
      </section>
    </main>
  );
}

function readStorageValue(key: string) {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(key) ?? "";
}

function readLocalConversations() {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.conversations);
    return stored ? normalizeConversationImports(JSON.parse(stored)) : [];
  } catch {
    return [];
  }
}

function readGeminiKeyMode(): "platform" | "personal" {
  if (typeof window === "undefined") return "platform";
  return window.localStorage.getItem(STORAGE_KEYS.geminiKeyMode) === "personal" ? "personal" : "platform";
}

function statusLabel(status: RunStatus) {
  if (status === "max_rounds") return "max rounds";
  return status;
}

function roleLabel(role: RoleName) {
  return role === "builder" ? "Generator" : "Adversary";
}

function parseEvent(event: Event): UiRunEvent {
  return JSON.parse((event as MessageEvent).data) as UiRunEvent;
}
