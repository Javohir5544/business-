import { authed, json, HttpError } from "@/lib/server/http";
import { getOwnedProject } from "@/lib/server/projects";
import { enqueue } from "@/lib/server/jobs";
import { features } from "@/lib/server/env";

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  if (!features.ai()) throw new HttpError(503, "ai_not_configured");
  const job = await enqueue("narrative", { projectId: p.id }, { userId: user.id, projectId: p.id });
  return json({ jobId: job.id }, 202);
});
