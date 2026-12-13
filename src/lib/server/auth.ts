import "server-only";
import { cookies, headers } from "next/headers";
import bcrypt from "bcryptjs";
import type { Locale } from "@prisma/client";
import { db } from "./db";
import { newToken, sha256 } from "./crypto";
import { env } from "./env";

export const SESSION_COOKIE = "abp_session";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string | null;
  name: string | null;
  locale: Locale;
  currency: string;
}

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);

export async function createSession(userId: string) {
  const token = newToken();
  const ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({ data: { id: sha256(token), userId, expiresAt, userAgent: ua } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { select: { id: true, email: true, name: true, locale: true, currency: true } } },
  });
  if (!s || s.expiresAt < new Date()) return null;
  return s.user;
}
