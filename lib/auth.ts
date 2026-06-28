import { compare, hash } from "bcryptjs";
import crypto from "node:crypto";
import { getDb } from "./db";
import type { UserProfile } from "./types";

export const SESSION_COOKIE = "idea_duel_session";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_COST = 12;

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  created_at: number;
  updated_at: number;
};

export async function createUser(email: string, password: string, displayName?: string) {
  const now = Date.now();
  const normalizedEmail = normalizeEmail(email);
  const id = crypto.randomUUID();
  const passwordHash = await hash(password, PASSWORD_COST);
  const name = cleanDisplayName(displayName) || normalizedEmail.split("@")[0] || "Duelist";

  try {
    getDb()
      .prepare(
        "INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(id, normalizedEmail, name, passwordHash, now, now);
  } catch (error) {
    if (String(error).includes("UNIQUE")) {
      throw new Error("An account already exists for that email.");
    }
    throw error;
  }

  return userRowToProfile({
    id,
    email: normalizedEmail,
    display_name: name,
    password_hash: passwordHash,
    created_at: now,
    updated_at: now
  });
}

export async function verifyLogin(email: string, password: string) {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(normalizeEmail(email)) as UserRow | undefined;
  if (!row) return null;
  const ok = await compare(password, row.password_hash);
  return ok ? userRowToProfile(row) : null;
}

export function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  getDb()
    .prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(crypto.randomUUID(), userId, hashSessionToken(token), now + SESSION_TTL_MS, now, now);
  return token;
}

export function getUserFromRequest(request: Request): UserProfile | null {
  const token = cookieValue(request.headers.get("cookie") ?? "", SESSION_COOKIE);
  if (!token) return null;
  return getUserForSessionToken(token);
}

export function getUserForSessionToken(token: string): UserProfile | null {
  const tokenHash = hashSessionToken(token);
  const row = getDb()
    .prepare(
      "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?"
    )
    .get(tokenHash, Date.now()) as UserRow | undefined;
  if (!row) {
    getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  getDb().prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").run(Date.now(), tokenHash);
  return userRowToProfile(row);
}

export function deleteSessionToken(token: string) {
  getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashSessionToken(token));
}

export function updateProfile(userId: string, displayName: string) {
  const cleaned = cleanDisplayName(displayName);
  if (!cleaned) throw new Error("Display name is required.");
  const now = Date.now();
  getDb().prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?").run(cleaned, now, userId);
  const row = getDb().prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
  if (!row) throw new Error("User not found.");
  return userRowToProfile(row);
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000)
  };
}

export function hashSessionToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function cleanDisplayName(name?: string) {
  return (name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

function cookieValue(header: string, name: string) {
  return header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

function userRowToProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
