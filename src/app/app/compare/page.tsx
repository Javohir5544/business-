import Link from "next/link";
import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/require";
import { tr, type L } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";
import { Button, Card } from "@/components/ui";
import { fmtNum, fmtPct } from "@/lib/format";
import { VERDICT_LABEL } from "@/lib/report/labels";
import type { FinanceResult } from "@/lib/finance/engine";
import { feasibility } from "@/lib/finance/verdict";

export const dynamic = "force-dynamic";

const T = {
  pick: { uz: "Taqqoslash uchun 2–4 ta rejani tanlang", ru: "Выберите 2–4 плана для сравнения", en: "Pick 2–4 plans to compare" },
  go: { uz: "Taqqoslash", ru: "Сравнить", en: "Compare" },
  none: { uz: "Taqqoslash uchun kamida ikkita reja kerak.", ru: "Для сравнения нужно минимум два плана.", en: "You need at least two plans to compare." },
  noCalc: { uz: "hisob yo‘q", ru: "нет расчёта", en: "not calculated" },
  note: { uz: "Har bir reja o‘z valyutasida ko‘rsatiladi; valyutalar konvertatsiya qilinmaydi.", ru: "Каждый план показан в своей валюте; валюты не конвертируются.", en: "Each plan is shown in its own currency; currencies are not converted." },
} satisfies Record<string, L>;

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const u = await requireUser();
  const L = u.locale;
  const sp = await searchParams;
  const ids = (Array.isArray(sp.ids) ? sp.ids : sp.ids ? [sp.ids] : []).slice(0, 4);
  const projects = await db.businessProject.findMany({
    where: { userId: u.id, archivedAt: null },
    orderBy: { updatedAt: "desc" },
    include: { results: { orderBy: { createdAt: "desc" }, take: 1, select: { result: true, missing: true } } },
  });
  const chosen = projects.filter((p) => ids.includes(p.id));

  const rows: [string, (r: FinanceResult, cur: string) => string][] = [
    ["Startup investment", (r) => fmtNum(r.startup.total)],
    ["Revenue Y1", (r) => fmtNum(r.year1.revenue)],
    ["Gross margin", (r) => fmtPct(r.year1.grossMargin)],
    ["EBITDA Y1", (r) => fmtNum(r.year1.ebitda)],
    ["Net profit Y1", (r) => fmtNum(r.year1.netProfit)],
    ["Net margin", (r) => fmtPct(r.year1.netMargin)],
    ["Break-even revenue / month", (r) => fmtNum(r.breakEven.revenuePerMonth)],
    ["Safety margin", (r) => fmtPct(r.breakEven.safetyMargin)],
    ["Payback (months)", (r) => (r.payback.recovered ? fmtNum(r.payback.months, false, 1) : "✗")],
    ["Revenue Y5", (r) => fmtNum(r.years[4]?.revenue ?? null)],
    ["Net profit Y5", (r) => fmtNum(r.years[4]?.netProfit ?? null)],
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl tracking-tight">{tr(W.compare, L)}</h1>
      {projects.length < 2 ? (
        <p className="text-muted">{tr(T.none, L)}</p>
      ) : (
        <form className="space-y-3" method="get">
          <p className="text-sm text-muted">{tr(T.pick, L)}</p>
          <div className="flex flex-wrap gap-2">
            {projects.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line-2 bg-surface px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                <input type="checkbox" name="ids" value={p.id} defaultChecked={ids.includes(p.id)} className="accent-[var(--brand)]" />
                {p.name}
              </label>
            ))}
          </div>
          <Button size="sm">{tr(T.go, L)}</Button>
        </form>
      )}
      {chosen.length >= 2 && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-left">
                <th className="px-4 py-3" />
                {chosen.map((p) => (
                  <th key={p.id} className="px-4 py-3 text-right">
                    <Link href={`/app/projects/${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
                    <div className="text-[11px] font-normal text-muted">{p.city ?? ""} · {p.currency}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(([label, f]) => (
                <tr key={label}>
                  <td className="px-4 py-2 text-ink-2">{label}</td>
                  {chosen.map((p) => {
                    const r = p.results[0]?.result as unknown as FinanceResult | undefined;
                    return <td key={p.id} className="num px-4 py-2 text-right">{r ? f(r, p.currency) : <span className="text-muted">{tr(T.noCalc, L)}</span>}</td>;
                  })}
                </tr>
              ))}
              <tr>
                <td className="px-4 py-2 text-ink-2">Verdict</td>
                {chosen.map((p) => {
                  const r = p.results[0]?.result as unknown as (FinanceResult & { fundingGap?: number | null }) | undefined;
                  const missing = ((p.results[0]?.missing as unknown[]) ?? []).length;
                  const v = r ? feasibility(r, missing - r.completeness.missing.length, r.fundingGap ?? null) : null;
                  return <td key={p.id} className="px-4 py-2 text-right font-semibold">{v ? tr(VERDICT_LABEL[v.verdict], L) : "—"}</td>;
                })}
              </tr>
            </tbody>
          </table>
          <p className="border-t border-line px-4 py-2 text-[12px] text-muted">{tr(T.note, L)}</p>
        </Card>
      )}
    </div>
  );
}
