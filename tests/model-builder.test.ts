import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModel, buildProduct, type InputMap } from "../src/lib/finance/model-builder";
import { calculate } from "../src/lib/finance/engine";

const U = (value: number | null) => ({ value, status: "USER_PROVIDED" as const });
const base: InputMap = {
  "monthly.rent": U(12_000_000),
  "startup.rent_deposit_months": U(2),
  "monthly.maintenance": U(1_000_000),
  "startup.equipment": U(100_000_000),
  "revenue.daily_customers": U(100),
  "revenue.avg_check": U(30_000),
  "revenue.operating_days": U(30),
  "revenue.variable_cost_pct": U(30),
  "tax.rate": U(4),
  "assumption.depreciation_years": U(5),
};
const meta = { currency: "UZS", revenueModel: "daily_customers" as const, taxRegime: "turnover" as const };

test("daily-customer revenue formula: customers × check × days; unit cost = check × variable %", () => {
  const p = buildProduct(base, "daily_customers");
  assert.equal(p.monthlyVolume, 3000);
  assert.equal(p.price, 30_000);
  assert.equal(p.unitCost, 9_000);
});

test("rented property: rent and deposit (rent × months) are included, maintenance is not", () => {
  const m = buildModel(base, { ...meta, ownsProperty: false });
  assert.equal(m.monthlyFixed.find((x) => x.key === "monthly.rent")?.amount, 12_000_000);
  assert.equal(m.startup.find((x) => x.key === "startup.rent_deposit")?.amount, 24_000_000);
  assert.ok(!m.monthlyFixed.some((x) => x.key === "monthly.maintenance"));
});

test("owned property: never any rent or deposit, maintenance applies", () => {
  const m = buildModel(base, { ...meta, ownsProperty: true });
  assert.ok(!m.monthlyFixed.some((x) => x.key === "monthly.rent"));
  assert.ok(!m.startup.some((x) => x.key === "startup.rent_deposit"));
  assert.equal(m.monthlyFixed.find((x) => x.key === "monthly.maintenance")?.amount, 1_000_000);
});

test("percent inputs are converted to fractions", () => {
  const m = buildModel(base, { ...meta, ownsProperty: false });
  assert.equal(m.tax.rate, 0.04);
});

test("financing applies only when amount, rate and term are all known", () => {
  assert.equal(buildModel({ ...base, "finance.loan_amount": U(50_000_000) }, { ...meta, ownsProperty: false }).financing, null);
  const f = buildModel({ ...base, "finance.loan_amount": U(50_000_000), "finance.loan_rate": U(24), "finance.loan_term": U(36) }, { ...meta, ownsProperty: false }).financing;
  assert.ok(f);
  assert.deepEqual(f, { loanAmount: 50_000_000, annualRate: 0.24, termMonths: 36 });
});

test("unknown revenue input propagates as missing, never guessed", () => {
  const r = calculate(buildModel({ ...base, "revenue.avg_check": U(null) }, { ...meta, ownsProperty: false }));
  assert.equal(r.completeness.revenueComputable, false);
  assert.ok(r.completeness.missing.length > 0);
});

test("custom startup and monthly lines are included", () => {
  const m = buildModel({ ...base, "startup.custom.signage": { ...U(7_000_000), label: "Signage" }, "monthly.custom.security": { ...U(800_000), label: "Security" } }, { ...meta, ownsProperty: false });
  assert.equal(m.startup.find((x) => x.key === "startup.custom.signage")?.amount, 7_000_000);
  assert.equal(m.monthlyFixed.find((x) => x.key === "monthly.custom.security")?.label, "Security");
});
