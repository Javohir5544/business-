import { z } from "zod";
import { authed, body, json, HttpError } from "@/lib/server/http";
import { getOwnedProject, loadAnswers } from "@/lib/server/projects";
import { enqueue } from "@/lib/server/jobs";
import { features } from "@/lib/server/env";
import { rateLimit } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/db";

const Schema = z.object({ topics: z.array(z.enum(["official", "market", "rental", "costs", "legal"])).min(1) });

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, Schema);
  if (!(await rateLimit(`research:${user.id}`, 30, 3600))) throw new HttpError(429, "rate_limited");
  const ai = b.topics.filter((t) => t !== "official");
  if (ai.length && !features.ai()) throw new HttpError(503, "ai_not_configured");
  if (ai.length && (!p.country || !p.city)) throw new HttpError(422, "location_required");
  const answers = await loadAnswers(p.id);
  if (b.topics.includes("rental") && answers.owns_property !== false) throw new HttpError(422, "rental_not_applicable");
  const running = await db.backgroundJob.findMany({ where: { projectId: p.id, type: "research", status: { in: ["QUEUED", "RUNNING"] } }, select: { payload: true } });
  const busy = new Set(running.map((j) => (j.payload as { topic?: string }).topic));
  const queued = [];
  for (const topic of b.topics) if (!busy.has(topic)) queued.push((await enqueue("research", { projectId: p.id, topic }, { userId: user.id, projectId: p.id })).id);
  return json({ queued: queued.length }, 202);
});
