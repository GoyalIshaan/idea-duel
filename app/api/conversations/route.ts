import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { normalizeConversationImports } from "@/lib/conversation-normalize";
import { importConversations, listConversations } from "@/lib/conversations";

export const runtime = "nodejs";

const importSchema = z.object({
  conversations: z.unknown()
});

export async function GET(request: Request) {
  const user = getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ conversations: listConversations(user.id) });
}

export async function POST(request: Request) {
  const user = getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Could not import conversations." }, { status: 400 });
  }

  const conversations = normalizeConversationImports(parsed.data.conversations);
  const imported = importConversations(user.id, conversations);
  return NextResponse.json({ imported, conversations: listConversations(user.id) });
}
