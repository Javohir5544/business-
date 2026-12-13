import { z } from "zod";
import { authed, body, json } from "@/lib/server/http";
import { getOwnedProject, recalculate, setScenario } from "@/lib/server/projects";
import { db } from "@/lib/server/db";

const k = z.number().min(0).max(5);
const Schema = z.object({
  kind: z.enum(["CONSERVATIVE", "BASE", "OPTIMISTIC"]),
  assumptions: z.object({ volume: k, price: k, variableCost: k, fixedCost: k, startupCost: k, growthDelta: z.number().min(-1).max(1) }),
  version: z.number().int().optional(),
});

export const PUT = authed<{ id: string }>(async ({ req, user, params }) => {
  const p = await getOwnedProject(user.id, params.id);
  const b = await body(req, Schema);
  await setScenario(p, b.kind, b.assumptions, b.version);
  await recalculate(await db.businessProject.findUniqueOrThrow({ where: { id: p.id } }));
  return json({ ok: true });
});
