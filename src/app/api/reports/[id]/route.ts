import { db } from "@/lib/server/db";
import { authed, HttpError } from "@/lib/server/http";
import { getObject } from "@/lib/server/storage";

/** Download a generated PDF — only the project owner may read it. */
export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const r = await db.generatedReport.findFirst({ where: { id: params.id, project: { userId: user.id } }, include: { project: { select: { name: true } } } });
  if (!r) throw new HttpError(404, "report_not_found");
  const file = await getObject(r.storageKey);
  const name = r.project.name.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 60) || "business_plan";
  return new Response(new Uint8Array(file), {
    headers: { "content-type": "application/pdf", "content-length": String(file.length), "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}.pdf`, "cache-control": "private, no-store" },
  });
});
