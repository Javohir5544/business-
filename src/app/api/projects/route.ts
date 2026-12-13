import { z } from "zod";
import { authed, body, json } from "@/lib/server/http";
import { createProject, listProjects } from "@/lib/server/projects";

export const GET = authed(async ({ user }) => json(await listProjects(user.id)));

export const POST = authed(async ({ req, user }) => {
  const b = await body(req, z.object({ name: z.string().trim().max(120).optional() }));
  const p = await createProject(user.id, { locale: user.locale, channel: "WEB", currency: user.currency, name: b.name });
  return json(p, 201);
});
