import { z } from "zod";
import { db } from "@/lib/server/db";
import { authed, body, json, HttpError } from "@/lib/server/http";
import { destroySession, hashPassword, verifyPassword } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";

const Patch = z.object({
  name: z.string().trim().max(100).optional(),
  locale: z.enum(["uz", "ru", "en"]).optional(),
  currency: z.enum(["UZS", "USD", "EUR", "RUB", "KZT"]).optional(),
  country: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  experience: z.string().trim().max(200).optional(),
  // Telegram-only accounts can add web credentials once.
  email: z.string().trim().toLowerCase().email().optional(),
  password: z.string().min(8).max(200).optional(),
  currentPassword: z.string().max(200).optional(),
});

export const PATCH = authed(async ({ req, user }) => {
  const b = await body(req, Patch);
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  const data: Record<string, unknown> = {};
  if (b.name !== undefined) data.name = b.name;
  if (b.locale) data.locale = b.locale;
  if (b.currency) data.currency = b.currency;
  if (b.email && b.email !== u.email) {
    if (u.email) throw new HttpError(400, "email_change_not_supported");
    if (await db.user.findUnique({ where: { email: b.email } })) throw new HttpError(409, "email_taken");
    data.email = b.email;
  }
  if (b.password) {
    if (u.passwordHash && !(b.currentPassword && (await verifyPassword(b.currentPassword, u.passwordHash)))) throw new HttpError(403, "wrong_password");
    data.passwordHash = await hashPassword(b.password);
  }
  await db.user.update({ where: { id: user.id }, data });
  if (b.country !== undefined || b.city !== undefined || b.experience !== undefined)
    await db.userProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, country: b.country, city: b.city, experience: b.experience }, update: { country: b.country, city: b.city, experience: b.experience } });
  await audit({ userId: user.id, action: "account.update", meta: { fields: Object.keys(b).filter((k) => !k.toLowerCase().includes("password")) } });
  return json({ ok: true });
});

/** Permanent account deletion (cascades to every project, report row and session). */
export const DELETE = authed(async ({ req, user }) => {
  const b = await body(req, z.object({ password: z.string().optional(), confirm: z.literal("DELETE") }));
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (u.passwordHash && !(b.password && (await verifyPassword(b.password, u.passwordHash)))) throw new HttpError(403, "wrong_password");
  await audit({ userId: null, action: "account.delete", entity: "user", entityId: user.id });
  await destroySession();
  await db.user.delete({ where: { id: user.id } });
  return json({ ok: true });
});
