import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = getUserFromRequest(request);
  return NextResponse.json({ user });
}
