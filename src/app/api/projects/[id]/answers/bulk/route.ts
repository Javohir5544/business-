import { z } from "zod";
import { authed, body, json } from "@/lib/server/http";
import { answerMany, getOwnedProject } from "@/lib/server/projects";
import { enqueue } from "@/lib/server/jobs";
import { features } from "@/lib/server/env";

const Schema = z.object({
  values: z.record(z.string().max(80), z.unknown()).refine((v) => Object.keys(v).length <= 200),
  version: z.number().int().optional(),
});

/** Saves the whole questionnaire form at once. */
export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, Schema);
  const res = await answerMany(p, b.values, "WEB", b.version);
  if (res.categoryDescriptionChanged && features.ai()) await enqueue("adaptive_questions", { projectId: p.id }, { userId: user.id, projectId: p.id });
  return json(res);
});
