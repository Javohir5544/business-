import { z } from "zod";
import { db } from "@/lib/server/db";
import { open, body, json, HttpError } from "@/lib/server/http";
import { sha256 } from "@/lib/server/crypto";
import { hashPassword } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";

const Schema = z.object({ token: z.string().min(10), password: z.string().min(8).max(200) });

export const POST = open(async ({ req }) => {
  const b = await body(req, Schema);
  const hash = sha256(b.token);
  const used = await db.passwordResetToken.updateMany({ where: { tokenHash: hash, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  if (used.count !== 1) throw new HttpError(400, "invalid_or_expired_token");
  const t = await db.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hash } });
  await db.$transaction([
    db.user.update({ where: { id: t.userId }, data: { passwordHash: await hashPassword(b.password) } }),
    db.session.deleteMany({ where: { userId: t.userId } }), // sign out everywhere
  ]);
  await audit({ userId: t.userId, action: "auth.password_reset" });
  return json({ ok: true });
});
