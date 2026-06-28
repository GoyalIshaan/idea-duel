import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { normalizeConversationImports } from "@/lib/conversation-normalize";
import { importConversations, listConversations } from "@/lib/conversations";

export const runtime = "nodejs";

const schema = z.object({
  conversations: z.unknown()
});

export async function POST(request: Request) {
  const user = getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Could not import conversations." }, { status: 400 });
  }

  const conversations = normalizeConversationImports(parsed.data.conversations);
  const imported = importConversations(user.id, conversations);
  return NextResponse.json({ imported, conversations: listConversations(user.id) });
}
