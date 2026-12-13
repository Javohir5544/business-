import { z } from "zod";
import { authed, body, json } from "@/lib/server/http";
import { answerQuestion, getOwnedProject } from "@/lib/server/projects";
import { enqueue } from "@/lib/server/jobs";
import { features } from "@/lib/server/env";

const Schema = z.object({
  key: z.string().max(80),
  value: z.unknown().optional(),
  skip: z.boolean().optional(),
  zero: z.boolean().optional(),
  version: z.number().int().optional(),
});

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, Schema);
  const action = b.skip ? { skip: true as const } : b.zero ? { zero: true as const } : { value: b.value };
  const res = await answerQuestion(p, b.key, action, "WEB", b.version);
  if (b.key === "category_description" && features.ai()) await enqueue("adaptive_questions", { projectId: p.id }, { userId: user.id, projectId: p.id });
  return json(res);
});
