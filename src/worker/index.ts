/**
 * Background worker: research, PDF reports, AI narrative, adaptive questions,
 * scheduled refresh and cleanup. Runs as its own always-on process
 * (`npm run worker`) next to the web service, sharing the same database.
 */
import { hostname } from "node:os";
import { createServer } from "node:http";
import type { BackgroundJob, Prisma } from "@prisma/client";
import { db } from "../lib/server/db";
import { log } from "../lib/server/logger";
import { claimJob, completeJob, enqueue, failJob } from "../lib/server/jobs";
import { putObject } from "../lib/server/storage";
import { features } from "../lib/server/env";
import { runResearch, type AnyTopic } from "../lib/research/run";
import { buildReportData, narrativeFacts } from "../lib/server/report-data";
import { renderPdf } from "../lib/report/pdf";
import { writeNarrative, adaptiveQuestions } from "../lib/ai/narrative";
import { sendDocument, sendMessage } from "../lib/telegram/api";
import { sendSummary } from "../lib/telegram/bot";

const WORKER_ID = `${hostname()}:${process.pid}`;
let running = true;
let lastLoop = Date.now();

type Payload = Record<string, string | boolean | undefined>;

async function notify(userId: string | null, title: string, body: string) {
  if (!userId) return;
  await db.notification.create({ data: { userId, channel: "SYSTEM", title, body } });
}

const handlers: Record<string, (job: BackgroundJob, p: Payload) => Promise<Prisma.InputJsonValue>> = {
  async research(job, p) {
    const res = await runResearch(String(p.projectId), String(p.topic) as AnyTopic);
    const project = await db.businessProject.findUniqueOrThrow({ where: { id: String(p.projectId) } });
    await notify(job.userId, "research.completed", `${project.name}: ${p.topic}`);
    if (p.telegramChatId && p.notify) {
      await sendMessage(String(p.telegramChatId), `✅ ${project.name}: research completed.`).catch(() => undefined);
      await sendSummary(String(p.telegramChatId), project).catch((err) => log.warn("tg_summary_failed", { err }));
    }
    return res;
  },

  async report(job, p) {
    const project = await db.businessProject.findUniqueOrThrow({ where: { id: String(p.projectId) } });
    const data = await buildReportData(project);
    const pdf = await renderPdf(data);
    const key = `reports/${project.id}/${Date.now()}.pdf`;
    await putObject(key, pdf, "application/pdf");
    const report = await db.generatedReport.create({ data: { projectId: project.id, format: "pdf", storageKey: key, sizeBytes: pdf.length, locale: project.locale } });
    await notify(job.userId, "report.ready", project.name);
    if (p.telegramChatId) {
      const safe = project.name.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 60) || "business_plan";
      await sendDocument(String(p.telegramChatId), pdf, `${safe}.pdf`, `${project.name} — business plan`);
    }
    return { reportId: report.id, bytes: pdf.length };
  },

  async narrative(job, p) {
    const projectId = String(p.projectId);
    // Wait for research of this project to finish so the prose can use it.
    const pending = await db.backgroundJob.count({ where: { projectId, type: "research", status: { in: ["QUEUED", "RUNNING"] } } });
    if (pending > 0) {
      await db.backgroundJob.update({ where: { id: job.id }, data: { status: "QUEUED", runAt: new Date(Date.now() + 20_000), attempts: { decrement: 1 }, lockedAt: null } });
      return "__requeued";
    }
    const project = await db.businessProject.findUniqueOrThrow({ where: { id: projectId } });
    const data = await buildReportData(project);
    const { narrative, model } = await writeNarrative(project.locale, narrativeFacts(data));
    await db.businessProject.update({ where: { id: projectId }, data: { narrative, narrativeAt: new Date() } });
    return { model };
  },

  async adaptive_questions(_job, p) {
    const projectId = String(p.projectId);
    const project = await db.businessProject.findUniqueOrThrow({ where: { id: projectId } });
    const desc = await db.businessInformation.findUnique({ where: { projectId_key: { projectId, key: "category_description" } } });
    const qs = await adaptiveQuestions(project.locale, String(desc?.value ?? project.name));
    for (const [i, q] of qs.entries())
      await db.businessQuestion.upsert({ where: { projectId_key: { projectId, key: q.key } }, create: { projectId, key: q.key, order: i, definition: q as unknown as Prisma.InputJsonValue }, update: { definition: q as unknown as Prisma.InputJsonValue, order: i } });
    return { count: qs.length };
  },

  async telegram_send(_job, p) {
    await sendMessage(String(p.chatId), String(p.text));
    return {};
  },
};

async function processOne(): Promise<boolean> {
  const job = await claimJob(WORKER_ID);
  if (!job) return false;
  const started = Date.now();
  const handler = handlers[job.type];
  try {
    if (!handler) throw new Error(`unknown job type ${job.type}`);
    const result = await handler(job, job.payload as Payload);
    if (result !== "__requeued") await completeJob(job.id, result);
    log.info("job_done", { id: job.id, type: job.type, ms: Date.now() - started });
  } catch (err) {
    const retry = await failJob(job, err, Boolean(handler));
    log.error("job_failed", { id: job.id, type: job.type, attempt: job.attempts, retry, err });
    const p = job.payload as Payload;
    if (!retry && p.telegramChatId)
      await sendMessage(String(p.telegramChatId), `⚠️ ${job.type} failed: ${err instanceof Error ? err.message : String(err)}`.slice(0, 400)).catch(() => undefined);
  }
  return true;
}

/** Hourly maintenance + weekly refresh of official data for active projects. */
async function maintenance() {
  const now = Date.now();
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.telegramLinkToken.deleteMany({ where: { expiresAt: { lt: new Date(now - 864e5) } } });
  await db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date(now - 864e5) } } });
  await db.telegramUpdate.deleteMany({ where: { receivedAt: { lt: new Date(now - 14 * 864e5) } } });
  await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(now - 3600e3) } } });
  // Data retention: finished jobs older than 90 days.
  await db.backgroundJob.deleteMany({ where: { status: { in: ["SUCCEEDED", "FAILED"] }, updatedAt: { lt: new Date(now - 90 * 864e5) } } });
  // Blobs stored in Postgres whose report was deleted (project or account deletion cascades).
  await db.$executeRaw`DELETE FROM stored_objects o WHERE o."createdAt" < now() - interval '1 hour' AND NOT EXISTS (SELECT 1 FROM generated_reports r WHERE r."storageKey" = o.key)`;

  const stale = await db.businessProject.findMany({
    where: { archivedAt: null, updatedAt: { gt: new Date(now - 30 * 864e5) }, research: { none: { topic: "official", createdAt: { gt: new Date(now - 7 * 864e5) } } } },
    select: { id: true, userId: true },
    take: 50,
  });
  for (const p of stale) await enqueue("research", { projectId: p.id, topic: "official" }, { userId: p.userId, projectId: p.id });
  if (stale.length) log.info("scheduled_official_refresh", { count: stale.length });
}

async function main() {
  log.info("worker_start", { id: WORKER_ID, ai: features.ai(), telegram: features.telegram() });
  // Optional health endpoint for platforms that probe workers over HTTP.
  const port = Number(process.env.WORKER_HEALTH_PORT || 0);
  if (port)
    createServer((_req, res) => {
      const ok = Date.now() - lastLoop < 120_000;
      res.writeHead(ok ? 200 : 503, { "content-type": "application/json" }).end(JSON.stringify({ ok, worker: WORKER_ID }));
    }).listen(port);

  let nextMaintenance = 0;
  while (running) {
    lastLoop = Date.now();
    try {
      if (Date.now() >= nextMaintenance) {
        nextMaintenance = Date.now() + 3600e3;
        await maintenance().catch((err) => log.error("maintenance_failed", { err }));
      }
      const did = await processOne();
      if (!did) await new Promise((r) => setTimeout(r, 2000));
    } catch (err) {
      log.error("worker_loop_error", { err });
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  await db.$disconnect();
  log.info("worker_stop", { id: WORKER_ID });
}

for (const sig of ["SIGTERM", "SIGINT"] as const)
  process.on(sig, () => {
    log.info("worker_signal", { sig });
    running = false;
  });

main().catch((err) => {
  log.error("worker_crash", { err });
  process.exit(1);
});
