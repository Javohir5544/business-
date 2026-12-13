import { z } from "zod";
import { authed, body, json } from "@/lib/server/http";
import { getOwnedProject, saveVersion } from "@/lib/server/projects";

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, z.object({ label: z.string().trim().max(120).optional() }));
  const v = await saveVersion(p, "WEB", b.label);
  return json({ id: v.id, version: v.version }, 201);
});
