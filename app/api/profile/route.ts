import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest, updateProfile } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z.object({
  displayName: z.string().trim().min(1).max(80)
});

export async function PATCH(request: Request) {
  const user = getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Display name is required." }, { status: 400 });
  }

  return NextResponse.json({ user: updateProfile(user.id, parsed.data.displayName) });
}
