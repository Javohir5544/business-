import { db } from "@/lib/server/db";
import { features } from "@/lib/server/env";
import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Liveness + readiness: checks the database and reports configured integrations. */
export async function GET() {
  const started = Date.now();
  let database = "ok";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }
  const queue = database === "ok" ? await db.backgroundJob.groupBy({ by: ["status"], _count: true }).catch(() => []) : [];
  const ok = database === "ok";
  return json(
    {
      ok,
      database,
      integrations: { ai: features.ai(), telegram: features.telegram() },
      queue: Object.fromEntries(queue.map((q) => [q.status, q._count])),
      ms: Date.now() - started,
      version: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev",
    },
    ok ? 200 : 503,
  );
}
