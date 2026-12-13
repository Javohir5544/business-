import { z } from "zod";
import { db } from "@/lib/server/db";
import { authed, body, json } from "@/lib/server/http";
import { getOwnedProject } from "@/lib/server/projects";
import { workspacePayload } from "@/lib/server/workspace";
import { audit } from "@/lib/server/audit";

type P = { id: string };

export const GET = authed<P>(async ({ user, params }) => json(await workspacePayload(await getOwnedProject(user.id, params.id))));

/** Archive (soft delete). Data remains in the database until account deletion. */
export const DELETE = authed<P>(async ({ user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  await db.businessProject.update({ where: { id: p.id }, data: { archivedAt: new Date(), status: "ARCHIVED", version: { increment: 1 } } });
  await audit({ userId: user.id, action: "project.archive", entity: "project", entityId: p.id });
  return json({ ok: true });
});

export const PATCH = authed<P>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, z.object({ locale: z.enum(["uz", "ru", "en"]).optional() }));
  await db.businessProject.update({ where: { id: p.id }, data: { ...b, version: { increment: 1 } } });
  return json({ ok: true });
});
