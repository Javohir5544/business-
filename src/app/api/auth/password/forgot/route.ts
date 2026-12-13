import { z } from "zod";
import { db } from "@/lib/server/db";
import { open, body, json, clientIp, HttpError } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { newToken, sha256 } from "@/lib/server/crypto";
import { env, features } from "@/lib/server/env";
import { log } from "@/lib/server/logger";
import { sendMessage } from "@/lib/telegram/api";

const Schema = z.object({ email: z.string().trim().toLowerCase().email() });

/**
 * Issues a 30-minute single-use reset link. Delivery: the user's linked
 * Telegram chat (verified identity). In development the link is also logged.
 * The response never reveals whether the email exists.
 */
export const POST = open(async ({ req }) => {
  if (!(await rateLimit(`forgot:${clientIp(req)}`, 5, 900))) throw new HttpError(429, "rate_limited");
  const b = await body(req, Schema);
  const user = await db.user.findUnique({ where: { email: b.email }, include: { telegram: true } });
  if (user) {
    const token = newToken();
    await db.passwordResetToken.create({ data: { tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 30 * 60_000) } });
    const link = `${env.appUrl}/reset?token=${token}`;
    if (user.telegram && features.telegram()) await sendMessage(user.telegram.chatId, `🔐 Password reset link (30 min):\n${link}`).catch((err) => log.error("reset_tg_failed", { err }));
    if (!env.isProd) log.info("dev_password_reset_link", { email: b.email, link });
  }
  return json({ ok: true });
});
