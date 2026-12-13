import "server-only";
import type { Channel, Prisma } from "@prisma/client";
import { db } from "./db";
import { log } from "./logger";

export async function audit(e: { userId?: string | null; action: string; entity?: string; entityId?: string; meta?: Prisma.InputJsonValue; ip?: string | null; channel?: Channel }) {
  try {
    await db.auditLog.create({ data: { userId: e.userId ?? null, action: e.action, entity: e.entity, entityId: e.entityId, meta: e.meta, ip: e.ip ?? null, channel: e.channel ?? "WEB" } });
  } catch (err) {
    log.error("audit_failed", { err, action: e.action });
  }
}
