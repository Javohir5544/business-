/**
 * Turns stored FinancialInput rows into the engine's FinanceModelInput.
 * Pure function (no DB), so it is unit-tested together with the engine.
 */
import type { DataStatus, FinanceModelInput, LineItem, Product, TaxRegime } from "./engine";
import type { RevenueModelId } from "../questionnaire/questions";

export interface InputValue {
  value: number | null;
  status: DataStatus;
  label?: string;
}
export type InputMap = Record<string, InputValue | undefined>;

export interface ModelMeta {
  currency: string;
  ownsProperty: boolean | null;
  revenueModel: RevenueModelId;
  taxRegime: "turnover" | "profit" | "none" | "unknown";
  productName?: string;
}

const STARTUP: [string, string, boolean][] = [
  ["startup.registration", "Registration and licenses", false],
  ["startup.renovation", "Renovation", true],
  ["startup.equipment", "Equipment", true],
  ["startup.furniture", "Furniture", true],
  ["startup.installation", "Transportation & installation", true],
  ["startup.inventory", "Initial inventory", false],
  ["startup.branding", "Branding", false],
  ["startup.marketing", "Launch marketing", false],
  ["startup.recruitment", "Recruitment", false],
  ["startup.working_capital", "Working capital reserve", false],
];

const MONTHLY: [string, string][] = [
  ["monthly.utilities", "Utilities"],
  ["monthly.internet", "Internet & phone"],
  ["monthly.marketing", "Marketing"],
  ["monthly.transport", "Transportation"],
  ["monthly.other", "Banking, insurance & other"],
];

/** Visible, editable modelling assumptions created with every project. */
export const DEFAULT_ASSUMPTIONS: { key: string; label: string; value: number; unit: string }[] = [
  { key: "assumption.ramp_up_months", label: "Ramp-up period", value: 0, unit: "months" },
  { key: "assumption.ramp_start_share", label: "Month-1 volume as % of full volume", value: 100, unit: "%" },
  { key: "assumption.monthly_growth", label: "Monthly volume growth after ramp-up", value: 0, unit: "%" },
  { key: "assumption.annual_growth", label: "Annual volume growth, years 2–5", value: 0, unit: "%" },
  { key: "assumption.fixed_cost_inflation", label: "Annual fixed-cost inflation, years 2–5", value: 0, unit: "%" },
  { key: "assumption.price_inflation", label: "Annual price & unit-cost change, years 2–5", value: 0, unit: "%" },
  { key: "assumption.depreciation_years", label: "Useful life of equipment, furniture & renovation", value: 5, unit: "years" },
];

const v = (m: InputMap, k: string): number | null => {
  const x = m[k]?.value;
  return typeof x === "number" && Number.isFinite(x) ? x : null;
};
const pct = (m: InputMap, k: string) => {
  const x = v(m, k);
  return x === null ? null : x / 100;
};
const mul = (...xs: (number | null)[]) => (xs.some((x) => x === null) ? null : xs.reduce<number>((a, b) => a * (b as number), 1));
const add = (...xs: (number | null)[]) => (xs.some((x) => x === null) ? null : xs.reduce<number>((a, b) => a + (b as number), 0));
const div = (a: number | null, b: number | null) => (a === null || b === null || b === 0 ? null : a / b);

export function buildProduct(m: InputMap, model: RevenueModelId, name = "Sales"): Product {
  const price = v(m, "revenue.price_per_unit");
  const units = v(m, "revenue.units_per_month");
  const unitCost = v(m, "revenue.unit_cost");
  const vcp = pct(m, "revenue.variable_cost_pct");
  switch (model) {
    case "daily_customers": {
      const p = v(m, "revenue.avg_check");
      return { name, price: p, monthlyVolume: mul(v(m, "revenue.daily_customers"), v(m, "revenue.operating_days")), unitCost: mul(p, vcp) };
    }
    case "poultry":
      return { name, price: v(m, "revenue.avg_check"), monthlyVolume: mul(v(m, "revenue.daily_customers"), v(m, "revenue.operating_days")), unitCost };
    case "monthly_orders": {
      const p = v(m, "revenue.avg_order_value");
      return { name, price: p, monthlyVolume: v(m, "revenue.monthly_orders"), unitCost: add(mul(p, vcp), v(m, "revenue.cost_per_order") ?? 0) };
    }
    case "crops": {
      const yieldHa = v(m, "revenue.yield_t_per_ha");
      return {
        name,
        price,
        // Average monthly tonnage; harvest seasonality is flagged in the risk section.
        monthlyVolume: div(mul(v(m, "revenue.land_area_ha"), yieldHa, v(m, "revenue.harvests_per_year")), 12),
        unitCost: div(v(m, "revenue.cost_per_ha"), yieldHa),
      };
    }
    case "contracts":
    case "hours":
    case "monthly_clients":
      return { name, price, monthlyVolume: units, unitCost: mul(price, vcp) };
    default:
      return { name, price, monthlyVolume: units, unitCost };
  }
}

export function buildModel(m: InputMap, meta: ModelMeta): FinanceModelInput {
  const depYears = v(m, "assumption.depreciation_years");
  const rent = v(m, "monthly.rent");
  const startup: LineItem[] = STARTUP.filter(([k]) => m[k] !== undefined).map(([key, label, dep]) => ({
    key,
    label: m[key]?.label ?? label,
    amount: v(m, key),
    status: m[key]?.status,
    depreciationYears: dep ? depYears : null,
  }));
  if (meta.ownsProperty === false && m["startup.rent_deposit_months"] !== undefined) {
    startup.push({ key: "startup.rent_deposit", label: "Rental deposit", amount: mul(rent, v(m, "startup.rent_deposit_months")) });
  }

  const monthlyFixed: LineItem[] = [];
  // Owned property: rent is never calculated; maintenance applies instead.
  if (meta.ownsProperty === false) monthlyFixed.push({ key: "monthly.rent", label: "Rent", amount: rent, status: m["monthly.rent"]?.status ?? "UNKNOWN" });
  if (meta.ownsProperty === true && m["monthly.maintenance"] !== undefined)
    monthlyFixed.push({ key: "monthly.maintenance", label: "Property maintenance", amount: v(m, "monthly.maintenance") });
  for (const [key, label] of MONTHLY) if (m[key] !== undefined) monthlyFixed.push({ key, label: m[key]?.label ?? label, amount: v(m, key), status: m[key]?.status });
  // Custom monthly lines added in the workspace ("monthly.custom.*").
  for (const key of Object.keys(m).filter((k) => k.startsWith("monthly.custom.")))
    monthlyFixed.push({ key, label: m[key]?.label ?? key, amount: v(m, key), status: m[key]?.status });
  for (const key of Object.keys(m).filter((k) => k.startsWith("startup.custom.")))
    startup.push({ key, label: m[key]?.label ?? key, amount: v(m, key), status: m[key]?.status });

  const regime: TaxRegime = meta.taxRegime === "unknown" ? "profit" : meta.taxRegime;
  const loanAmount = v(m, "finance.loan_amount");
  const loanRate = pct(m, "finance.loan_rate");
  const loanTerm = v(m, "finance.loan_term");

  return {
    currency: meta.currency,
    startup,
    monthlyFixed,
    payroll: {
      monthlyGross: v(m, "payroll.monthly_gross"),
      employerContributionRate: pct(m, "payroll.contribution_rate"),
    },
    products: [buildProduct(m, meta.revenueModel, meta.productName)],
    operatingDaysPerMonth: v(m, "revenue.operating_days"),
    tax: { regime, rate: regime === "none" ? 0 : meta.taxRegime === "unknown" ? null : pct(m, "tax.rate") },
    growth: {
      rampUpMonths: Math.round(v(m, "assumption.ramp_up_months") ?? 0),
      rampUpStartShare: pct(m, "assumption.ramp_start_share") ?? 1,
      monthlyGrowth: pct(m, "assumption.monthly_growth") ?? 0,
      annualGrowth: pct(m, "assumption.annual_growth") ?? 0,
      fixedCostInflation: pct(m, "assumption.fixed_cost_inflation") ?? 0,
      priceInflation: pct(m, "assumption.price_inflation") ?? 0,
    },
    financing:
      loanAmount && loanAmount > 0 && loanRate !== null && loanTerm
        ? { loanAmount, annualRate: loanRate, termMonths: Math.round(loanTerm) }
        : null,
  };
}
