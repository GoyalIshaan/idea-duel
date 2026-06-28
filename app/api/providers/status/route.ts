import { NextResponse } from "next/server";

import { hasPlatformGeminiKey } from "@/lib/platform-keys";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    geminiPlatformKeyConfigured: hasPlatformGeminiKey()
  });
}
