import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculate,
  applyScenario,
  runScenarios,
  loanSchedule,
  volumeFactor,
  DEFAULT_SCENARIOS,
  type FinanceModelInput,
} from "../src/lib/finance/engine";

const close = (a: number | null, b: number, eps = 1e-6) => {
  assert.notEqual(a, null, `expected ${b}, got null`);
  assert.ok(Math.abs((a as number) - b) < eps * Math.max(1, Math.abs(b)), `expected ${b}, got ${a}`);
};

const flat = { rampUpMonths: 0, rampUpStartShare: 1, monthlyGrowth: 0, annualGrowth: 0, fixedCostInflation: 0, priceInflation: 0 };

/** Hand-computed coffee-shop reference case (all values verified on paper, see docs/FINANCE.md). */
function coffeeShop(over: Partial<FinanceModelInput> = {}): FinanceModelInput {
  return {
    currency: "UZS",
    startup: [
      { key: "startup.equipment", label: "Equipment", amount: 100_000_000, depreciationYears: 5 },
      { key: "startup.renovation", label: "Renovation", amount: 50_000_000, depreciationYears: 5 },
      { key: "startup.working_capital", label: "Working capital", amount: 30_000_000 },
    ],
    monthlyFixed: [
      { key: "monthly.rent", label: "Rent", amount: 10_000_000 },
      { key: "monthly.utilities", label: "Utilities", amount: 2_000_000 },
    ],
    payroll: { monthlyGross: 15_000_000, employerContributionRate: 0.12 },
    products: [{ name: "Average ticket", price: 25_000, unitCost: 8_000, monthlyVolume: 3_000 }],
    operatingDaysPerMonth: 30,
    tax: { regime: "turnover", rate: 0.04 },
    growth: flat,
    financing: null,
    ...over,
  };
}

test("coffee shop: monthly P&L matches hand calculation", () => {
  const r = calculate(coffeeShop());
  const m = r.months[0];
  close(m.revenue, 75_000_000);
  close(m.cogs, 24_000_000);
  close(m.grossProfit, 51_000_000);
  close(m.operatingExpenses, 28_800_000);
  close(m.ebitda, 22_200_000);
  close(m.depreciation, 2_500_000);
  close(m.profitBeforeTax, 19_700_000);
  close(m.tax, 3_000_000);
  close(m.netProfit, 16_700_000);
  close(m.operatingCashFlow, 19_200_000);
  assert.equal(r.completeness.complete, true);
  assert.equal(r.months.length, 12);
  assert.equal(r.years.length, 5);
});

test("coffee shop: startup total, year 1 and margins", () => {
  const r = calculate(coffeeShop());
  close(r.startup.total, 180_000_000);
  close(r.year1.revenue, 900_000_000);
  close(r.year1.netProfit, 200_400_000);
  close(r.year1.grossMargin, 0.68);
  close(r.year1.netMargin, 200_400_000 / 900_000_000);
});

test("coffee shop: break-even uses contribution margin net of turnover tax", () => {
  const be = calculate(coffeeShop()).breakEven;
  close(be.contributionMarginRatio, 0.64);
  close(be.revenuePerMonth, 45_000_000);
  close(be.unitsPerMonth, 1_800);
  close(be.unitsPerDay, 60);
  close(be.safetyMargin, 0.4);
});

test("payback is based on cash flow, not accounting profit", () => {
  const p = calculate(coffeeShop()).payback;
  assert.equal(p.recovered, true);
  close(p.months, 180_000_000 / 19_200_000); // 9.375, not 180M / 16.7M net profit
});

test("profit-tax regime taxes profit before tax", () => {
  const m = calculate(coffeeShop({ tax: { regime: "profit", rate: 0.15 } })).months[0];
  close(m.tax, 2_955_000);
  close(m.netProfit, 16_745_000);
});

test("loss months pay no profit tax", () => {
  const r = calculate(coffeeShop({ tax: { regime: "profit", rate: 0.15 }, monthlyFixed: [{ key: "monthly.rent", label: "Rent", amount: 60_000_000 }] }));
  assert.equal(r.months[0].tax, 0);
  assert.ok((r.months[0].netProfit as number) < 0);
});

test("unknown tax rate is never guessed: net profit and payback are null", () => {
  const r = calculate(coffeeShop({ tax: { regime: "turnover", rate: null } }));
  assert.equal(r.completeness.complete, false);
  assert.ok(r.completeness.missing.some((m) => m.key === "tax.rate"));
  assert.equal(r.months[0].netProfit, null);
  assert.equal(r.year1.netProfit, null);
  assert.equal(r.payback.months, null);
  close(r.months[0].ebitda, 22_200_000); // pre-tax figures are still exact
});

test("unknown line items are reported, not filled in", () => {
  const r = calculate(coffeeShop({ monthlyFixed: [{ key: "monthly.rent", label: "Rent", amount: null }] }));
  assert.equal(r.completeness.complete, false);
  assert.deepEqual(r.completeness.missing.map((m) => m.key), ["monthly.rent"]);
});

test("no products: revenue not computable and break-even is null", () => {
  const r = calculate(coffeeShop({ products: [] }));
  assert.equal(r.completeness.revenueComputable, false);
  assert.equal(r.months[0].revenue, 0);
  assert.equal(r.breakEven.revenuePerMonth, null);
});

test("weighted contribution margin across several products", () => {
  const r = calculate({
    ...coffeeShop(),
    startup: [],
    monthlyFixed: [{ key: "monthly.rent", label: "Rent", amount: 500 }],
    payroll: { monthlyGross: 0, employerContributionRate: null },
    tax: { regime: "none", rate: null },
    products: [
      { name: "A", price: 10, unitCost: 4, monthlyVolume: 100 },
      { name: "B", price: 50, unitCost: 30, monthlyVolume: 20 },
    ],
  });
  close(r.breakEven.contributionMarginRatio, 0.5);
  close(r.breakEven.revenuePerMonth, 1_000);
  close(r.breakEven.unitsPerMonth, 60);
  assert.equal(r.completeness.complete, true);
});

test("negative contribution margin: break-even unreachable", () => {
  const r = calculate(coffeeShop({ products: [{ name: "x", price: 10, unitCost: 12, monthlyVolume: 100 }] }));
  assert.ok((r.breakEven.contributionMarginRatio as number) < 0);
  assert.equal(r.breakEven.revenuePerMonth, null);
});

test("investment not recovered within horizon is stated explicitly", () => {
  const r = calculate(coffeeShop({ startup: [{ key: "startup.equipment", label: "Equipment", amount: 5_000_000_000 }] }));
  assert.equal(r.payback.recovered, false);
  assert.equal(r.payback.months, null);
  assert.equal(r.payback.horizonMonths, 60);
});

test("ramp-up and monthly growth factors", () => {
  const g = { ...flat, rampUpMonths: 3, rampUpStartShare: 0.4, monthlyGrowth: 0.01 };
  close(volumeFactor(1, g), 0.4);
  close(volumeFactor(2, g), 0.6);
  close(volumeFactor(3, g), 0.8);
  close(volumeFactor(4, g), 1);
  close(volumeFactor(5, g), 1.01);
});

test("annuity loan schedule", () => {
  const zero = loanSchedule({ loanAmount: 12_000_000, annualRate: 0, termMonths: 12 }, 24);
  close(zero.payment, 1_000_000);
  const l = loanSchedule({ loanAmount: 12_000_000, annualRate: 0.12, termMonths: 12 }, 24);
  close(l.payment, 1_066_185.4641, 1e-8);
  close(l.rows[0].interest, 120_000);
  const principal = l.rows.reduce((a, r) => a + r.principal, 0);
  close(principal, 12_000_000);
  assert.equal(l.rows[12].principal, 0);
});

test("financing: interest reduces profit, principal reduces owner cash flow", () => {
  const r = calculate(coffeeShop({ financing: { loanAmount: 12_000_000, annualRate: 0.12, termMonths: 12 } }));
  const m = r.months[0];
  close(m.interest, 120_000);
  close(m.profitBeforeTax, 19_580_000);
  close(m.operatingCashFlow, 19_200_000); // before financing — unchanged
  close(m.netCashFlow as number, 19_200_000 - 1_066_185.4641, 1e-8);
});

test("years 2–5 apply annual growth and inflation", () => {
  const r = calculate(coffeeShop({ growth: { ...flat, annualGrowth: 0.1, fixedCostInflation: 0.05 } }));
  close(r.years[1].revenue, 900_000_000 * 1.1);
  close(r.years[1].fixedCosts, 12_000_000 * 12 * 1.05);
  // depreciation stops after 5 years: still present in Y5
  close(r.years[4].depreciation, 30_000_000);
});

test("scenarios: base equals the plain calculation; conservative is worse", () => {
  const input = coffeeShop();
  const s = runScenarios(input);
  const base = s.find((x) => x.kind === "BASE")!;
  const cons = s.find((x) => x.kind === "CONSERVATIVE")!;
  const opt = s.find((x) => x.kind === "OPTIMISTIC")!;
  close(base.year1NetProfit, 200_400_000);
  assert.ok((cons.year1NetProfit as number) < (base.year1NetProfit as number));
  assert.ok((opt.year1NetProfit as number) > (base.year1NetProfit as number));
  const scaled = applyScenario(input, DEFAULT_SCENARIOS.CONSERVATIVE);
  close(scaled.products[0].monthlyVolume, 2_400);
  close(scaled.startup[0].amount, 110_000_000);
});

test("calculation is deterministic", () => {
  assert.deepEqual(calculate(coffeeShop()), calculate(coffeeShop()));
});

test("money summary: total needed covers startup plus early losses; profit per month", async () => {
  const { moneySummary } = await import("../src/lib/finance/summary");
  const timeline = [-120, -130, -135, -130, -110, -80, -40, 0, 40, 80, 120, 160];
  const r = {
    startup: { total: 100, items: [] },
    recoveryTimeline: timeline,
    months: timeline.map((_, i) => ({ netProfit: i === 11 ? 40 : 1, profitBeforeTax: 50 })),
    years: [{ netProfit: 240, profitBeforeTax: 300 }, { netProfit: 480, profitBeforeTax: 600 }],
    year1: { netProfit: 240 },
    payback: { recovered: true, months: 8, horizonMonths: 36 },
    completeness: { complete: true, missing: [], revenueComputable: true },
  } as unknown as Parameters<typeof moneySummary>[0];
  const m = moneySummary(r);
  assert.equal(m.startup, 100);
  assert.equal(m.cashReserve, 35); // lowest cumulative operating cash: -135 + 100
  assert.equal(m.totalNeeded, 135);
  assert.equal(m.monthlyProfitSteady, 40);
  assert.equal(m.monthlyProfitY1, 20);
  assert.equal(m.yearlyProfitY2, 480);
  assert.equal(m.paybackMonths, 8);
});
