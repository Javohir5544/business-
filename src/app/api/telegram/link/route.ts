import { authed, json, HttpError } from "@/lib/server/http";
import { env, features } from "@/lib/server/env";
import { issueToken } from "@/lib/telegram/link";
import { rateLimit } from "@/lib/server/rate-limit";

/** Creates a 10-minute single-use deep link: t.me/<bot>?start=link_<token>. */
export const POST = authed(async ({ user }) => {
  if (!features.telegram() || !env.telegramUsername) throw new HttpError(503, "telegram_not_configured");
  if (!(await rateLimit(`tglink:${user.id}`, 10, 3600))) throw new HttpError(429, "rate_limited");
  const token = await issueToken(user.id, "link");
  return json({ url: `https://t.me/${env.telegramUsername}?start=link_${token}`, expiresInSeconds: 600 });
});
