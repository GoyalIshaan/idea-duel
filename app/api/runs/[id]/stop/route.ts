import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { getRun, stopRun } from "@/lib/runs";
import { setConversationStatus } from "@/lib/conversations";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const user = getUserFromRequest(_request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const run = getRun(id);
  if (!run || run.userId !== user.id) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  const stopped = stopRun(id);

  if (!stopped) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  setConversationStatus(id, "stopped");
  return NextResponse.json({ ok: true });
}
