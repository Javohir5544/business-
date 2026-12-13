/**
 * The plain answer the owner wants: how much money is needed in total, and how
 * much profit is left each month and each year. Derived only from the engine
 * result, no new assumptions.
 */
import type { FinanceResult } from "./engine";
import type { L } from "../i18n";

export interface MoneySummary {
  /** Startup investment (one-off costs before opening). */
  startup: number;
  /** Extra cash to cover operating losses until the business pays for itself month to month. */
  cashReserve: number;
  /** startup + cashReserve: the money to have before starting. */
  totalNeeded: number;
  /** Average net profit per month in year 1. */
  monthlyProfitY1: number | null;
  /** Net profit in month 12 (steady state after ramp-up). */
  monthlyProfitSteady: number | null;
  yearlyProfitY1: number | null;
  yearlyProfitY2: number | null;
  /** True when profit is before tax because the tax could not be computed. */
  beforeTax: boolean;
  paybackMonths: number | null;
  /** True when some inputs are missing, so the figures are incomplete. */
  incomplete: boolean;
  /** No opening cost was entered: "money needed" and payback are not meaningful yet. */
  noStartupCosts: boolean;
}

export function moneySummary(r: FinanceResult): MoneySummary {
  const startup = r.startup.total;
  // recoveryTimeline = cumulative operating cash − startup, so + startup = cumulative operating cash.
  let lowest = 0;
  for (const c of r.recoveryTimeline) if (c !== null) lowest = Math.min(lowest, c + startup);
  const cashReserve = Math.max(0, -lowest);
  const m12 = r.months[11] ?? r.months[r.months.length - 1];
  const beforeTax = r.year1.netProfit === null;
  const y1 = r.year1.netProfit ?? r.years[0]?.profitBeforeTax ?? null;
  const y2Row = r.years[1];
  const y2 = y2Row ? (y2Row.netProfit ?? y2Row.profitBeforeTax) : null;
  return {
    startup,
    cashReserve,
    totalNeeded: startup + cashReserve,
    monthlyProfitY1: y1 === null ? null : y1 / 12,
    monthlyProfitSteady: m12 ? (m12.netProfit ?? m12.profitBeforeTax) : null,
    yearlyProfitY1: y1,
    yearlyProfitY2: y2,
    beforeTax,
    paybackMonths: r.payback.recovered && startup > 0 ? r.payback.months : null,
    incomplete: !r.completeness.complete,
    noStartupCosts: startup <= 0,
  };
}

export const MONEY_LABELS = {
  title: { uz: "Aniq raqamlar", ru: "Главные цифры", en: "The numbers" },
  totalNeeded: { uz: "Boshlash uchun jami kerak bo‘ladigan pul", ru: "Всего денег нужно для старта", en: "Total money needed to start" },
  startup: { uz: "Ochilish xarajatlari", ru: "Затраты на открытие", en: "Opening costs" },
  reserve: { uz: "Zararni qoplash uchun zaxira", ru: "Резерв на покрытие убытков", en: "Reserve to cover early losses" },
  monthlySteady: { uz: "Oyiga sof foyda (12-oydan)", ru: "Чистая прибыль в месяц (с 12-го месяца)", en: "Net profit per month (from month 12)" },
  monthlyY1: { uz: "1-yil o‘rtacha oylik foyda", ru: "Средняя прибыль в месяц, 1-й год", en: "Average monthly profit, year 1" },
  yearY1: { uz: "1-yil sof foyda", ru: "Чистая прибыль за 1-й год", en: "Net profit, year 1" },
  yearY2: { uz: "2-yil sof foyda", ru: "Чистая прибыль за 2-й год", en: "Net profit, year 2" },
  payback: { uz: "Sarflangan pul qaytadi", ru: "Вложения окупятся за", en: "Money returned in" },
  months: { uz: "oyda", ru: "мес.", en: "months" },
  notRecovered: { uz: "hisob davrida qaytmaydi", ru: "не окупится за период расчёта", en: "not within the forecast period" },
  loss: { uz: "zarar", ru: "убыток", en: "loss" },
  beforeTax: { uz: "Soliq hisoblanmadi — foyda soliqdan oldin ko‘rsatilgan.", ru: "Налог не рассчитан — прибыль показана до налога.", en: "Tax not computed — profit is shown before tax." },
  noStartup: { uz: "Ochilish xarajatlari kiritilmagan — ularni «Biznes ma’lumotlari» formasida kiriting.", ru: "Затраты на открытие не введены — укажите их в форме «Информация».", en: "No opening costs entered — add them in the Business information form." },
  incomplete: { uz: "Ba’zi ma’lumotlar kiritilmagan, raqamlar to‘liq emas.", ru: "Не все данные введены, цифры неполные.", en: "Some data is missing, so the figures are incomplete." },
} satisfies Record<string, L>;
