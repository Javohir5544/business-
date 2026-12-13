import "server-only";
import { db } from "../server/db";
import { newToken, sha256 } from "../server/crypto";
import { HttpError } from "../server/errors";
import { audit } from "../server/audit";

const TTL_MIN = 10;

/** Issue a single-use token. Only the hash is stored. */
export async function issueToken(userId: string, purpose: "link" | "login") {
  const token = newToken(24);
  await db.telegramLinkToken.create({ data: { tokenHash: sha256(token), userId, purpose, expiresAt: new Date(Date.now() + TTL_MIN * 60_000) } });
  return token;
}

/** Atomically consume a token: succeeds at most once, only before expiry. */
export async function consumeToken(token: string, purpose: "link" | "login") {
  const hash = sha256(token);
  const res = await db.telegramLinkToken.updateMany({ where: { tokenHash: hash, purpose, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  if (res.count !== 1) return null;
  return db.telegramLinkToken.findUnique({ where: { tokenHash: hash } });
}

/**
 * Link the Telegram identity (verified by Telegram's webhook) to the web user
 * who issued the token. Projects created by a bot-only account are moved over.
 */
export async function linkTelegramToUser(token: string, tg: { telegramUserId: bigint; chatId: bigint; username?: string; firstName?: string }) {
  const t = await consumeToken(token, "link");
  if (!t) throw new HttpError(400, "invalid_or_expired_token");
  const webUser = await db.user.findUniqueOrThrow({ where: { id: t.userId }, include: { telegram: true } });
  if (webUser.telegram && webUser.telegram.telegramUserId !== tg.telegramUserId) throw new HttpError(409, "web_account_already_linked");

  return db.$transaction(async (tx) => {
    const existing = await tx.telegramAccount.findUnique({ where: { telegramUserId: tg.telegramUserId }, include: { user: true } });
    if (existing && existing.userId !== webUser.id) {
      if (existing.user.email) throw new HttpError(409, "telegram_linked_to_other_account");
      // Bot-only shadow account: move its data to the web account, then remove it.
      await tx.businessProject.updateMany({ where: { userId: existing.userId }, data: { userId: webUser.id } });
      await tx.conversationSession.updateMany({ where: { userId: existing.userId }, data: { userId: webUser.id } });
      await tx.backgroundJob.updateMany({ where: { userId: existing.userId }, data: { userId: webUser.id } });
      await tx.telegramAccount.delete({ where: { id: existing.id } });
      await tx.user.delete({ where: { id: existing.userId } });
    }
    const acc = await tx.telegramAccount.upsert({
      where: { telegramUserId: tg.telegramUserId },
      create: { telegramUserId: tg.telegramUserId, chatId: tg.chatId, username: tg.username, firstName: tg.firstName, userId: webUser.id, linkedAt: new Date(), state: { locale: webUser.locale } },
      update: { userId: webUser.id, chatId: tg.chatId, linkedAt: new Date() },
    });
    await audit({ userId: webUser.id, action: "telegram.link", entity: "telegram_account", entityId: acc.id, channel: "TELEGRAM" });
    return { user: webUser, account: acc };
  });
}
