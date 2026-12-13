import "server-only";
import { Prisma, type BackgroundJob } from "@prisma/client";
import { db } from "./db";

export type JobType = "research" | "report" | "adaptive_questions" | "narrative" | "telegram_send";

export async function enqueue(type: JobType, payload: Prisma.InputJsonValue, opts: { userId?: string; projectId?: string; maxAttempts?: number; runAt?: Date } = {}) {
  return db.backgroundJob.create({ data: { type, payload, userId: opts.userId, projectId: opts.projectId, maxAttempts: opts.maxAttempts ?? 3, runAt: opts.runAt ?? new Date() } });
}

/** Claim one due job. FOR UPDATE SKIP LOCKED lets several workers run safely. Stale locks (>15 min) are reclaimed. */
export async function claimJob(workerId: string): Promise<BackgroundJob | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE background_jobs SET status = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${workerId}, attempts = attempts + 1, "updatedAt" = now()
    WHERE id = (
      SELECT id FROM background_jobs
      WHERE (status = 'QUEUED' AND "runAt" <= now())
         OR (status = 'RUNNING' AND "lockedAt" < now() - interval '15 minutes')
      ORDER BY "runAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id`;
  if (!rows.length) return null;
  return db.backgroundJob.findUnique({ where: { id: rows[0].id } });
}

export async function completeJob(id: string, result: Prisma.InputJsonValue = {}) {
  await db.backgroundJob.update({ where: { id }, data: { status: "SUCCEEDED", result, lockedAt: null, lastError: null } });
}

export async function failJob(job: BackgroundJob, err: unknown, retryable = true) {
  const msg = err instanceof Error ? err.message : String(err);
  const again = retryable && job.attempts < job.maxAttempts;
  const backoff = Math.min(60 * 2 ** job.attempts, 1800) * 1000;
  await db.backgroundJob.update({
    where: { id: job.id },
    data: { status: again ? "QUEUED" : "FAILED", lastError: msg.slice(0, 2000), lockedAt: null, runAt: again ? new Date(Date.now() + backoff) : job.runAt },
  });
  return again;
}
