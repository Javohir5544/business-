import type { NextRequest } from "next/server";
import { env } from "@/lib/server/env";
import { safeEqual } from "@/lib/server/crypto";
import { log } from "@/lib/server/logger";
import { handleUpdate, type TgUpdate } from "@/lib/telegram/bot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Telegram webhook. Verifies the secret token header Telegram sends with
 * every update, then processes the update exactly once (update_id ledger).
 * Always answers 200 after verification so Telegram does not redeliver
 * updates that failed for application reasons (they are logged instead).
 */
export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!env.telegramWebhookSecret || !safeEqual(secret, env.telegramWebhookSecret)) return new Response("forbidden", { status: 403 });
  let update: TgUpdate;
  try {
    update = (await req.json()) as TgUpdate;
  } catch {
    return new Response("bad request", { status: 400 });
  }
  if (typeof update?.update_id !== "number") return new Response("bad request", { status: 400 });
  try {
    const fresh = await handleUpdate(update);
    return Response.json({ ok: true, duplicate: !fresh });
  } catch (err) {
    // Database unavailable etc.: let Telegram retry later.
    log.error("webhook_failed", { err, updateId: update.update_id });
    return new Response("temporarily unavailable", { status: 503 });
  }
}
