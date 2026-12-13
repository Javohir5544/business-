import { db } from "@/lib/server/db";
import { authed } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";

/** Full personal-data export (JSON). */
export const GET = authed(async ({ user }) => {
  const data = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: {
      id: true, email: true, name: true, locale: true, currency: true, createdAt: true,
      profile: true,
      telegram: { select: { username: true, firstName: true, linkedAt: true } },
      projects: { include: { information: true, inputs: true, results: { orderBy: { createdAt: "desc" }, take: 1 }, scenarios: true, risks: true, research: true, sources: true, competitors: true, rentals: true, versions: true, reports: true } },
      conversations: { include: { messages: true } },
      notifications: true,
    },
  });
  await audit({ userId: user.id, action: "account.export" });
  const body = JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
  return new Response(body, { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="ai-business-planner-export.json"` } });
});
