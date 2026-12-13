import { NextResponse, type NextRequest } from "next/server";
import { consumeToken } from "@/lib/telegram/link";
import { createSession } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { env } from "@/lib/server/env";

/** One-time sign-in link issued by the bot ("Open web dashboard"). */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const t = token ? await consumeToken(token, "login") : null;
  if (!t) return NextResponse.redirect(new URL("/login?error=link_expired", env.appUrl));
  await createSession(t.userId);
  await audit({ userId: t.userId, action: "auth.telegram_login", channel: "TELEGRAM" });
  // Only same-site app paths: never an open redirect.
  const next = req.nextUrl.searchParams.get("next") ?? "";
  const safe = /^\/app(\/[\w\-/]*)?(\?[\w=&\-]*)?$/.test(next) && !next.includes("//") ? next : "/app";
  return NextResponse.redirect(new URL(safe, env.appUrl));
}
