import { z } from "zod";
import { db } from "@/lib/server/db";
import { open, body, json, clientIp, HttpError } from "@/lib/server/http";
import { createSession, hashPassword } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { audit } from "@/lib/server/audit";

const Schema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
  name: z.string().trim().max(100).optional(),
  locale: z.enum(["uz", "ru", "en"]).default("uz"),
  currency: z.enum(["UZS", "USD", "EUR", "RUB", "KZT"]).default("UZS"),
});

export const POST = open(async ({ req }) => {
  if (!(await rateLimit(`register:${clientIp(req)}`, 10, 3600))) throw new HttpError(429, "rate_limited");
  const b = await body(req, Schema);
  if (await db.user.findUnique({ where: { email: b.email } })) throw new HttpError(409, "email_taken");
  const user = await db.user.create({ data: { email: b.email, passwordHash: await hashPassword(b.password), name: b.name, locale: b.locale, currency: b.currency, profile: { create: {} } } });
  await createSession(user.id);
  await audit({ userId: user.id, action: "auth.register", ip: clientIp(req) });
  return json({ id: user.id }, 201);
});
