import { authed, json } from "@/lib/server/http";
import { db } from "@/lib/server/db";

export const GET = authed(async ({ user }) => {
  const tg = await db.telegramAccount.findUnique({ where: { userId: user.id }, select: { username: true, linkedAt: true } });
  return json({ ...user, telegram: tg });
});
