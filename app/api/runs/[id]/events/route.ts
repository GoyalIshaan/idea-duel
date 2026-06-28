import { executeRun, getRun } from "@/lib/runs";
import { getUserFromRequest } from "@/lib/auth";
import { appendConversationMessage, setConversationStatus, setConversationSystemPrompts } from "@/lib/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const user = getUserFromRequest(request);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const run = getRun(id);

  if (!run) {
    return new Response("Run not found", { status: 404 });
  }
  if (run.userId !== user.id) {
    return new Response("Run not found", { status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of executeRun(run, request.signal)) {
          if (event.type === "system_prompts") {
            setConversationSystemPrompts(run.id, event.builder, event.critic);
          }
          if (event.type === "turn_completed") {
            appendConversationMessage(run.id, event.message);
          }
          if (event.type === "verdict" || event.type === "run_completed") {
            setConversationStatus(run.id, event.status);
          }
          controller.enqueue(encoder.encode(`event: ${event.type}\n`));
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        }
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream"
    }
  });
}
