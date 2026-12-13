import type { FinanceResult } from "./engine";

export type Verdict = "FEASIBLE" | "FEASIBLE_WITH_CONDITIONS" | "NOT_FEASIBLE" | "INSUFFICIENT_DATA";

/** Rule-based feasibility verdict. Deliberately simple and fully explainable. */
export function feasibility(r: FinanceResult, extraMissing: number, fundingGap: number | null): { verdict: Verdict; reasons: string[] } {
  const reasons: string[] = [];
  if (!r.completeness.revenueComputable || r.completeness.missing.length + extraMissing > 0) {
    reasons.push(`${r.completeness.missing.length + extraMissing} required input(s) are unknown`);
    return { verdict: "INSUFFICIENT_DATA", reasons };
  }
  const be = r.breakEven;
  if (be.contributionMarginRatio !== null && be.contributionMarginRatio <= 0) reasons.push("each sale loses money (negative contribution margin)");
  if (r.year1.netProfit !== null && r.years.every((y) => (y.netProfit ?? 0) <= 0)) reasons.push("no profitable year in the forecast");
  if (!r.payback.recovered) reasons.push(`investment not recovered within ${r.payback.horizonMonths} months`);
  if (reasons.length) return { verdict: "NOT_FEASIBLE", reasons };
  if (fundingGap && fundingGap > 0) reasons.push("startup costs exceed available funding");
  if (be.safetyMargin !== null && be.safetyMargin < 0.2) reasons.push(`thin safety margin above break-even (${(be.safetyMargin * 100).toFixed(0)}%)`);
  if ((r.payback.months ?? 0) > 36) reasons.push(`long payback (${r.payback.months!.toFixed(0)} months)`);
  if (reasons.length) return { verdict: "FEASIBLE_WITH_CONDITIONS", reasons };
  return { verdict: "FEASIBLE", reasons: [`payback in ${r.payback.months!.toFixed(1)} months`, `safety margin ${((be.safetyMargin ?? 0) * 100).toFixed(0)}%`] };
}
