import { authed } from "@/lib/server/http";
import { getOwnedProject } from "@/lib/server/projects";
import { buildReportData } from "@/lib/server/report-data";

/** Structured financial data export: ?format=json (default) or ?format=csv (monthly + annual P&L). */
export const GET = authed<{ id: string }>(async ({ req, user, params }) => {
  const d = await buildReportData(await getOwnedProject(user.id, params.id));
  const name = d.project.name.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 60) || "plan";
  if (req.nextUrl.searchParams.get("format") === "csv") {
    const r = d.analysis.result;
    const cols = ["period", "revenue", "cogs", "grossProfit", "operatingExpenses", "ebitda", "depreciation", "interest", "profitBeforeTax", "tax", "netProfit", "operatingCashFlow", "principalRepayment", "netCashFlow", "cumulativeCashPosition"] as const;
    const rows = [...r.months, ...r.years].map((m) => cols.map((c) => (m[c] === null ? "" : typeof m[c] === "number" ? (m[c] as number).toFixed(2) : m[c])).join(","));
    return new Response([cols.join(","), ...rows].join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}.csv` } });
  }
  const body = JSON.stringify({ generatedAt: d.generatedAt, project: d.project, inputs: d.inputs, result: d.analysis.result, scenarios: d.analysis.scenarios, verdict: d.verdict, risks: d.risks, sources: d.sources, competitors: d.competitors, rentals: d.rentals }, null, 2);
  return new Response(body, { headers: { "content-type": "application/json", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}.json` } });
});
