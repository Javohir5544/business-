import Link from "next/link";
import { ArrowRight, CalendarClock, FileText, FolderOpen, Plus, Search } from "lucide-react";
import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/require";
import { Card, CardHeader, Stat, ButtonLink } from "@/components/ui";
import { tr, UI } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";
import { fmtMoney, fmtNum } from "@/lib/format";
import { VERDICT_LABEL } from "@/lib/report/labels";
import type { FinanceResult } from "@/lib/finance/engine";
import { feasibility } from "@/lib/finance/verdict";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const u = await requireUser();
  const L = u.locale;
  const [projects, reports, research, activity, launches] = await Promise.all([
    db.businessProject.findMany({
      where: { userId: u.id, archivedAt: null },
      orderBy: { updatedAt: "desc" },
      include: { results: { orderBy: { createdAt: "desc" }, take: 1, select: { result: true, missing: true } }, _count: { select: { reports: true } } },
    }),
    db.generatedReport.count({ where: { project: { userId: u.id } } }),
    db.marketResearch.findMany({ where: { project: { userId: u.id }, status: "SUCCEEDED" }, orderBy: { completedAt: "desc" }, take: 5, include: { project: { select: { name: true, id: true } } } }),
    db.auditLog.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.businessInformation.findMany({ where: { key: "launch_date", project: { userId: u.id, archivedAt: null } }, include: { project: { select: { id: true, name: true } } } }),
  ]);
  const analysed = projects.filter((p) => p.results[0] && ((p.results[0].missing as unknown[]) ?? []).length === 0).length;
  const active = projects.filter((p) => p.status !== "ARCHIVED").length;
  const today = new Date().toISOString().slice(0, 7);
  const upcoming = launches.filter((l) => typeof l.value === "string" && l.value >= today).sort((a, b) => String(a.value).localeCompare(String(b.value)));

  return (
    <div className="space-y-8">
      <div className="rise flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-muted">{tr(W.dashboard, L)}</p>
          <h1 className="font-display text-4xl tracking-tight">{u.name ? `${u.name}` : tr(W.dashboard, L)}</h1>
        </div>
        <ButtonLink href="/app/new" size="lg" className="bg-brand text-white dark:text-[#06201d]">
          <Plus className="size-5" /> {tr(UI.createPlan, L)}
        </ButtonLink>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={tr(W.totalPlans, L)} value={projects.length} />
        <Stat label={tr(W.activeProjects, L)} value={active} />
        <Stat label={tr(W.analysesDone, L)} value={analysed} hint="0 unknown inputs" />
        <Stat label={tr(W.savedReports, L)} value={reports} />
      </div>

      {projects.length === 0 ? (
        <Card className="relative overflow-hidden p-10 text-center">
          <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" />
          <div className="relative mx-auto max-w-md">
            <FolderOpen className="mx-auto size-10 text-brand" />
            <h2 className="mt-4 font-display text-2xl">{tr(W.noPlansYet, L)}</h2>
            <p className="mt-2 text-ink-2">{tr(W.noPlansBody, L)}</p>
            <ButtonLink href="/app/new" size="lg" className="mt-6">
              {tr(UI.createPlan, L)} <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const r = p.results[0]?.result as unknown as (FinanceResult & { fundingGap?: number | null }) | undefined;
            const missing = ((p.results[0]?.missing as unknown[]) ?? []).length;
            const v = r ? feasibility(r, missing - r.completeness.missing.length, r.fundingGap ?? null) : null;
            return (
              <Link key={p.id} href={`/app/projects/${p.id}`} className="group">
                <Card className="h-full p-5 transition group-hover:-translate-y-0.5 group-hover:border-line-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{p.name}</h3>
                      <p className="truncate text-[13px] text-muted">{[p.city, p.country].filter(Boolean).join(", ") || "—"} · v{p.version} · {p.createdVia === "TELEGRAM" ? "Telegram" : "Web"}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-bg-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">{p.status}</span>
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-2 text-[12px]">
                    <div><div className="text-muted">Invest</div><div className="num font-semibold">{r ? fmtNum(r.startup.total, true) : "—"}</div></div>
                    <div><div className="text-muted">Net Y1</div><div className="num font-semibold">{r ? fmtNum(r.year1.netProfit, true) : "—"}</div></div>
                    <div><div className="text-muted">Payback</div><div className="num font-semibold">{r?.payback.recovered ? `${fmtNum(r.payback.months, false, 1)}m` : "—"}</div></div>
                  </div>
                  {v && <div className={`mt-4 text-[11px] font-bold tracking-wider ${v.verdict === "FEASIBLE" ? "text-pos" : v.verdict === "NOT_FEASIBLE" ? "text-neg" : "text-warn"}`}>{tr(VERDICT_LABEL[v.verdict], L)}</div>}
                  {r && <div className="mt-1 text-[11px] text-muted">{p.currency}{r ? ` · ${fmtMoney(r.year1.revenue, p.currency)} revenue Y1` : ""}</div>}
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Search className="size-4 text-brand" />{tr(W.latestResearch, L)}</span>} />
          <ul className="divide-y divide-line">
            {research.length === 0 && <li className="px-5 py-4 text-sm text-muted">—</li>}
            {research.map((r) => (
              <li key={r.id} className="px-5 py-3 text-sm">
                <Link href={`/app/projects/${r.project.id}?section=market`} className="font-medium hover:underline">{r.project.name}</Link>
                <div className="text-[12px] text-muted">{r.topic} · {r.completedAt?.toISOString().slice(0, 16).replace("T", " ")}</div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><FileText className="size-4 text-brand" />{tr(W.recentActivity, L)}</span>} />
          <ul className="divide-y divide-line">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 px-5 py-2.5 text-[13px]">
                <span className="text-ink-2">{a.action}<span className="text-muted"> · {a.channel}</span></span>
                <span className="num shrink-0 text-muted">{a.createdAt.toISOString().slice(5, 16).replace("T", " ")}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><CalendarClock className="size-4 text-brand" />{tr(W.milestones, L)}</span>} />
          <ul className="divide-y divide-line">
            {upcoming.length === 0 && <li className="px-5 py-4 text-sm text-muted">—</li>}
            {upcoming.map((l) => (
              <li key={l.id} className="flex justify-between px-5 py-3 text-sm">
                <Link href={`/app/projects/${l.project.id}`} className="hover:underline">{l.project.name}</Link>
                <span className="num text-muted">{String(l.value)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
