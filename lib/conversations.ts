import crypto from "node:crypto";
import type { ConversationImport } from "./conversation-normalize";
import { titleFromPrompt } from "./conversation-normalize";
import { getDb } from "./db";
import type { ConversationRecord, DebateMessage, ImageAttachment, Provider, RunStatus, StoredRun } from "./types";

type ConversationRow = {
  id: string;
  title: string;
  prompt: string;
  builder_provider: Provider;
  critic_provider: Provider;
  max_rounds: number;
  status: RunStatus;
  system_prompt_builder: string | null;
  system_prompt_critic: string | null;
  created_at: number;
  updated_at: number;
};

type MessageRow = {
  id: string;
  role: "builder" | "critic";
  provider: Provider;
  round: number;
  text: string;
};

type AttachmentRow = {
  id: string;
  name: string;
  mime_type: ImageAttachment["mimeType"];
  data: string;
  size: number;
};

export function listConversations(userId: string) {
  return (getDb()
    .prepare("SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 60")
    .all(userId) as ConversationRow[]).map((row) => rowToRecord(row, [], []));
}

export function getConversation(userId: string, id: string) {
  const row = getDb().prepare("SELECT * FROM conversations WHERE user_id = ? AND id = ?").get(userId, id) as
    | ConversationRow
    | undefined;
  if (!row) return null;
  return rowToRecord(row, conversationMessages(id), conversationAttachments(id));
}

export function createConversationForRun(userId: string, run: StoredRun) {
  const now = Date.now();
  const title = titleFromPrompt(run.config.concept);
  getDb()
    .prepare(
      `INSERT INTO conversations
        (id, user_id, title, prompt, builder_provider, critic_provider, max_rounds, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      run.id,
      userId,
      title,
      run.config.concept,
      run.config.builderProvider,
      run.config.criticProvider,
      run.config.maxRounds ?? 50,
      "running",
      now,
      now
    );

  for (const attachment of run.config.attachments) {
    insertAttachment(run.id, attachment, now);
  }

  return getConversation(userId, run.id);
}

export function setConversationSystemPrompts(conversationId: string, builder: string, critic: string) {
  getDb()
    .prepare("UPDATE conversations SET system_prompt_builder = ?, system_prompt_critic = ?, updated_at = ? WHERE id = ?")
    .run(builder, critic, Date.now(), conversationId);
}

export function appendConversationMessage(conversationId: string, message: DebateMessage) {
  const now = Date.now();
  getDb()
    .prepare(
      "INSERT OR REPLACE INTO messages (id, conversation_id, role, provider, round, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .run(message.id, conversationId, message.role, message.provider, message.round, message.text, now);
  touchConversation(conversationId, now);
}

export function setConversationStatus(conversationId: string, status: RunStatus) {
  getDb().prepare("UPDATE conversations SET status = ?, updated_at = ? WHERE id = ?").run(status, Date.now(), conversationId);
}

export function importConversations(userId: string, conversations: ConversationImport[]) {
  const db = getDb();
  const insert = db.transaction((items: ConversationImport[]) => {
    for (const item of items) {
      const existing = db.prepare("SELECT user_id FROM conversations WHERE id = ?").get(item.id) as { user_id: string } | undefined;
      const conversationId = existing ? crypto.randomUUID() : item.id;
      db.prepare(
        `INSERT OR IGNORE INTO conversations
          (id, user_id, title, prompt, builder_provider, critic_provider, max_rounds, status, system_prompt_builder, system_prompt_critic, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        conversationId,
        userId,
        item.title,
        item.prompt,
        item.builderProvider,
        item.criticProvider,
        item.maxRounds,
        item.status,
        item.systemPrompts?.builder ?? null,
        item.systemPrompts?.critic ?? null,
        item.createdAt,
        item.updatedAt
      );
      for (const message of item.messages) appendConversationMessage(conversationId, { ...message, id: crypto.randomUUID() });
      for (const attachment of item.attachments) insertAttachment(conversationId, { ...attachment, id: crypto.randomUUID() }, item.createdAt);
    }
  });
  insert(conversations);
  return conversations.length;
}

function touchConversation(conversationId: string, now = Date.now()) {
  getDb().prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").run(now, conversationId);
}

function insertAttachment(conversationId: string, attachment: ImageAttachment, now = Date.now()) {
  getDb()
    .prepare("INSERT OR REPLACE INTO attachments (id, conversation_id, name, mime_type, data, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(attachment.id, conversationId, attachment.name, attachment.mimeType, attachment.data, attachment.size, now);
}

function conversationMessages(conversationId: string): DebateMessage[] {
  return (getDb()
    .prepare("SELECT id, role, provider, round, text FROM messages WHERE conversation_id = ? ORDER BY round ASC, role ASC, created_at ASC")
    .all(conversationId) as MessageRow[]).sort((a, b) => {
    if (a.round !== b.round) return a.round - b.round;
    if (a.role === b.role) return 0;
    return a.role === "builder" ? -1 : 1;
  });
}

function conversationAttachments(conversationId: string): ImageAttachment[] {
  return (getDb()
    .prepare("SELECT id, name, mime_type, data, size FROM attachments WHERE conversation_id = ? ORDER BY created_at ASC")
    .all(conversationId) as AttachmentRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    mimeType: row.mime_type,
    data: row.data,
    size: row.size
  }));
}

function rowToRecord(row: ConversationRow, messages: DebateMessage[], attachments: ImageAttachment[]): ConversationRecord {
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    builderProvider: row.builder_provider,
    criticProvider: row.critic_provider,
    maxRounds: row.max_rounds,
    status: row.status,
    systemPrompts:
      row.system_prompt_builder && row.system_prompt_critic
        ? { builder: row.system_prompt_builder, critic: row.system_prompt_critic }
        : null,
    attachments,
    messages,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
