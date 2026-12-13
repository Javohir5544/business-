import { z } from "zod";
import { db } from "@/lib/server/db";
import { open, body, json, clientIp, HttpError } from "@/lib/server/http";
import { createSession, verifyPassword } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { audit } from "@/lib/server/audit";

const Schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export const POST = open(async ({ req }) => {
  const b = await body(req, Schema);
  if (!(await rateLimit(`login:${clientIp(req)}`, 20, 900)) || !(await rateLimit(`login:${b.email}`, 10, 900))) throw new HttpError(429, "rate_limited");
  const user = await db.user.findUnique({ where: { email: b.email } });
  // Same error and similar timing whether the email exists or not.
  const ok = await verifyPassword(b.password, user?.passwordHash ?? "$2b$12$C6UzMDM.H6dfI/f/IKcEeO5xZ1qaz7G5nqJ/7S0d7r6aAqVvC7pW.");
  if (!user || !user.passwordHash || !ok) {
    await audit({ userId: user?.id, action: "auth.login_failed", ip: clientIp(req) });
    throw new HttpError(401, "invalid_credentials");
  }
  await createSession(user.id);
  await audit({ userId: user.id, action: "auth.login", ip: clientIp(req) });
  return json({ ok: true });
});
