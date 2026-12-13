import { authed, json, HttpError } from "@/lib/server/http";
import { getOwnedProject } from "@/lib/server/projects";
import { enqueue } from "@/lib/server/jobs";
import { rateLimit } from "@/lib/server/rate-limit";

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  if (!(await rateLimit(`report:${user.id}`, 20, 3600))) throw new HttpError(429, "rate_limited");
  const job = await enqueue("report", { projectId: p.id }, { userId: user.id, projectId: p.id });
  return json({ jobId: job.id }, 202);
});
