import { existsSync, readFileSync } from "fs";
import { join } from "path";

let cachedLocalGeminiKey: string | null = null;

export function platformGeminiKey() {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GENAI_API_KEY ||
    process.env.SHIBUYA_GEMINI_API_KEY ||
    localDevelopmentGeminiKey() ||
    ""
  ).trim();
}

export function hasPlatformGeminiKey() {
  return platformGeminiKey().length >= 8;
}

function localDevelopmentGeminiKey() {
  if (process.env.NODE_ENV === "production") return "";
  if (cachedLocalGeminiKey !== null) return cachedLocalGeminiKey;

  const cwd = process.cwd();
  const candidates = [
    join(cwd, ".env.local"),
    join(cwd, ".env"),
    join(cwd, "../shibuya-api/.env"),
    join(cwd, "../research-console/.env.local"),
    join(cwd, "../ingestion-api/.env")
  ];

  for (const filePath of candidates) {
    const key = readGeminiKeyFromEnvFile(filePath);
    if (key) {
      cachedLocalGeminiKey = key;
      return key;
    }
  }

  cachedLocalGeminiKey = "";
  return "";
}

function readGeminiKeyFromEnvFile(filePath: string) {
  if (!existsSync(filePath)) return "";

  const content = readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*(GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY|GENAI_API_KEY|SHIBUYA_GEMINI_API_KEY)\s*=\s*(.+?)\s*$/);
    if (!match) continue;
    return match[2].replace(/^['"]|['"]$/g, "").trim();
  }

  return "";
}
