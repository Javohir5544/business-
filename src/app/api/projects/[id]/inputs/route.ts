import { z } from "zod";
import { authed, body, json } from "@/lib/server/http";
import { getOwnedProject, recalculate, setInput } from "@/lib/server/projects";
import { db } from "@/lib/server/db";

const Schema = z.object({
  key: z.string().max(80),
  value: z.number().finite().min(0).nullable(),
  label: z.string().max(120).optional(),
  unit: z.string().max(20).optional(),
  group: z.string().max(30).optional(),
  // Users may attach a stored research source to their number; the status then
  // reflects that evidence. Without a source, a typed number is USER_PROVIDED.
  sourceId: z.string().nullable().optional(),
  status: z.enum(["VERIFIED_FACT", "OBSERVED_MARKET_OFFER", "ESTIMATE", "USER_PROVIDED"]).optional(),
  version: z.number().int().optional(),
});

export const PUT = authed<{ id: string }>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, Schema);
  const status = b.sourceId ? b.status ?? "ESTIMATE" : "USER_PROVIDED";
  await setInput(p, { key: b.key, value: b.value, label: b.label, unit: b.unit, group: b.group, sourceId: b.sourceId ?? null, status }, b.version, user.id);
  const fresh = await db.businessProject.findUniqueOrThrow({ where: { id: p.id } });
  await recalculate(fresh);
  return json({ ok: true, version: fresh.version });
});
