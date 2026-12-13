/**
 * Deterministic risk assessment derived from the calculated numbers.
 * Every risk states why it was raised (the metric) so it is auditable.
 * AI-written risks (with sources) are stored separately with origin = "ai".
 */
import type { BusinessProject, Locale } from "@prisma/client";
import type { Analysis } from "../server/projects";
import type { Answers } from "../questionnaire/questions";

type L3 = Record<Locale, string>;
interface RiskDef {
  category: string;
  title: L3;
  indicators: L3;
  mitigation: L3;
}

const R: Record<string, RiskDef> = {
  funding: {
    category: "cash",
    title: { uz: "Moliyalashtirish yetishmovchiligi", ru: "Нехватка финансирования", en: "Funding gap" },
    indicators: { uz: "Boshlang‘ich xarajatlar mavjud mablag‘dan oshadi.", ru: "Стартовые затраты превышают доступные средства.", en: "Startup costs exceed available funds." },
    mitigation: { uz: "Bosqichma-bosqich ishga tushirish, uskunani ijaraga olish, qo‘shimcha investor yoki kredit.", ru: "Поэтапный запуск, лизинг оборудования, дополнительный инвестор или кредит.", en: "Phase the launch, lease equipment, add an investor or a loan." },
  },
  demand: {
    category: "market",
    title: { uz: "Talab yetarli bo‘lmasligi", ru: "Недостаточный спрос", en: "Low demand / thin safety margin" },
    indicators: { uz: "Zararsizlik nuqtasigacha bo‘lgan zaxira kichik: kunlik mijozlar rejadan biroz kam bo‘lsa, zarar.", ru: "Малый запас до точки безубыточности: небольшое падение продаж ведёт к убытку.", en: "Small margin above break-even: a modest sales shortfall produces losses." },
    mitigation: { uz: "Ochilishdan oldin talabni sinab ko‘ring (pilot, oldindan buyurtmalar), doimiy xarajatlarni kamaytiring.", ru: "Проверьте спрос до запуска (пилот, предзаказы), снизьте постоянные затраты.", en: "Validate demand before launch (pilot, pre-orders) and cut fixed costs." },
  },
  unprofitable: {
    category: "market",
    title: { uz: "Har bir sotuv zarar keltiradi", ru: "Каждая продажа убыточна", en: "Negative unit economics" },
    indicators: { uz: "Narx o‘zgaruvchan xarajat va soliqdan past.", ru: "Цена ниже переменных затрат и налога.", en: "Price is below variable cost plus turnover tax." },
    mitigation: { uz: "Narxni oshiring yoki tannarxni qayta ko‘rib chiqing.", ru: "Повысьте цену или пересмотрите себестоимость.", en: "Raise prices or renegotiate input costs before launching." },
  },
  cash: {
    category: "cash",
    title: { uz: "Pul mablag‘lari yetishmasligi", ru: "Кассовый разрыв", en: "Cash shortage" },
    indicators: { uz: "Investitsiya prognoz davrida qaytmaydi yoki juda uzoq vaqt oladi.", ru: "Инвестиции не окупаются в горизонте прогноза или окупаются очень долго.", en: "Investment is not recovered within the forecast, or takes very long." },
    mitigation: { uz: "Aylanma mablag‘ zaxirasini oshiring, xarajatlarni bosqichlang, oylik pul oqimini kuzating.", ru: "Увеличьте резерв оборотных средств, распределите затраты, ежемесячно контролируйте денежный поток.", en: "Increase the working-capital reserve, stage spending, monitor monthly cash flow." },
  },
  rent: {
    category: "location",
    title: { uz: "Ijara narxining oshishi", ru: "Рост арендной платы", en: "Rental increases" },
    indicators: { uz: "Ijara doimiy xarajatlarning katta qismini tashkil qiladi.", ru: "Аренда составляет большую долю постоянных затрат.", en: "Rent is a large share of fixed costs." },
    mitigation: { uz: "Uzoq muddatli shartnoma va narxni indeksatsiya qilish chegarasi.", ru: "Долгосрочный договор с ограничением индексации.", en: "Sign a long-term lease with an indexation cap." },
  },
  currency: {
    category: "macro",
    title: { uz: "Valyuta kursi xavfi", ru: "Валютный риск", en: "Currency risk" },
    indicators: { uz: "Uskuna yoki tovar import qilinadi, daromad esa milliy valyutada.", ru: "Оборудование или товар импортируются, а выручка — в национальной валюте.", en: "Equipment or goods are imported while revenue is in local currency." },
    mitigation: { uz: "Narxlarni muntazam qayta ko‘rib chiqish, mahalliy yetkazib beruvchilar, valyuta zaxirasi.", ru: "Регулярный пересмотр цен, местные поставщики, валютный резерв.", en: "Review prices regularly, use local suppliers, hold an FX buffer." },
  },
  inflation: {
    category: "macro",
    title: { uz: "Inflyatsiya", ru: "Инфляция", en: "Inflation" },
    indicators: { uz: "Xarajatlar narxlardan tezroq o‘sishi mumkin.", ru: "Затраты могут расти быстрее цен.", en: "Costs may rise faster than prices." },
    mitigation: { uz: "Rejadagi inflyatsiya farazlarini kiriting, narx siyosatini moslang.", ru: "Задайте допущения по инфляции и адаптируйте ценовую политику.", en: "Set inflation assumptions in the plan and adapt pricing." },
  },
  seasonal: {
    category: "market",
    title: { uz: "Mavsumiy talab", ru: "Сезонность спроса", en: "Seasonal demand" },
    indicators: { uz: "Kategoriya daromadi mavsumga bog‘liq; oylik o‘rtacha haqiqiy pul oqimini yashiradi.", ru: "Выручка категории сезонна; среднемесячные значения скрывают реальный денежный поток.", en: "Category revenue is seasonal; monthly averages hide real cash-flow swings." },
    mitigation: { uz: "Mavsumlararo davr uchun zaxira, qo‘shimcha mahsulotlar.", ru: "Резерв на межсезонье, дополнительные продукты.", en: "Hold an off-season reserve and add counter-seasonal products." },
  },
  staff: {
    category: "operations",
    title: { uz: "Xodimlar almashinuvi", ru: "Текучесть кадров", en: "Employee turnover" },
    indicators: { uz: "Biznes yollangan xodimlarga bog‘liq.", ru: "Бизнес зависит от наёмного персонала.", en: "The business depends on hired staff." },
    mitigation: { uz: "Raqobatbardosh maosh, o‘qitish, standart jarayonlar.", ru: "Конкурентная зарплата, обучение, стандартизированные процессы.", en: "Competitive pay, training and documented processes." },
  },
  supplier: {
    category: "operations",
    title: { uz: "Yetkazib beruvchiga bog‘liqlik", ru: "Зависимость от поставщиков", en: "Supplier dependency" },
    indicators: { uz: "O‘zgaruvchan xarajatlar sotuvning katta qismini tashkil qiladi.", ru: "Переменные затраты — большая доля продаж.", en: "Variable costs are a large share of sales." },
    mitigation: { uz: "Kamida ikkita yetkazib beruvchi, uzoq muddatli shartnomalar.", ru: "Минимум два поставщика, долгосрочные договоры.", en: "Keep at least two suppliers and fixed-price contracts." },
  },
  data: {
    category: "data",
    title: { uz: "Ma’lumotlar to‘liq emas", ru: "Неполные данные", en: "Incomplete data" },
    indicators: { uz: "Ba’zi kirish ma’lumotlari NOMA’LUM; natijalar ularsiz hisoblangan.", ru: "Часть входных данных НЕИЗВЕСТНА; результаты рассчитаны без них.", en: "Some inputs are UNKNOWN; results exclude them." },
    mitigation: { uz: "Yetishmayotgan ma’lumotlarni kiriting yoki bozor tadqiqotini ishga tushiring.", ru: "Заполните недостающие данные или запустите исследование рынка.", en: "Fill in the missing inputs or run market research." },
  },
  equipment: {
    category: "operations",
    title: { uz: "Uskuna nosozligi", ru: "Поломка оборудования", en: "Equipment failure" },
    indicators: { uz: "Biznes qimmat uskunaga tayanadi.", ru: "Бизнес опирается на дорогое оборудование.", en: "The business relies on expensive equipment." },
    mitigation: { uz: "Kafolat, servis shartnomasi, ta’mirlash zaxirasi.", ru: "Гарантия, сервисный договор, ремонтный резерв.", en: "Warranty, service contract and a repair reserve." },
  },
  regulation: {
    category: "legal",
    title: { uz: "Qonunchilik va soliq o‘zgarishlari", ru: "Изменения законодательства и налогов", en: "Regulatory and tax changes" },
    indicators: { uz: "Soliq rejimi yoki litsenziya talablari o‘zgarishi mumkin.", ru: "Налоговый режим или лицензионные требования могут измениться.", en: "Tax regime or licensing rules may change." },
    mitigation: { uz: "lex.uz va soliq.uz yangiliklarini kuzating, buxgalter bilan maslahatlashing.", ru: "Следите за lex.uz и soliq.uz, консультируйтесь с бухгалтером.", en: "Monitor lex.uz / soliq.uz and consult an accountant." },
  },
};

const SEASONAL = new Set(["agriculture", "tourism", "livestock", "construction"]);
const fmt = (n: number) => Math.round(n).toLocaleString("en-US").replace(/,/g, " ");

export function ruleRisks({ project, analysis, answers, locale }: { project: BusinessProject; analysis: Analysis; answers: Answers; locale: Locale }) {
  const r = analysis.result;
  const out: { category: string; title: string; probability: string; impact: string; financialImpact: string | null; indicators: string; mitigation: string }[] = [];
  const add = (id: keyof typeof R, probability: string, impact: string, metric: string | null) => {
    const d = R[id];
    out.push({ category: d.category, title: d.title[locale], probability, impact, financialImpact: metric, indicators: d.indicators[locale], mitigation: d.mitigation[locale] });
  };
  const cur = project.currency;

  if (analysis.fundingGap && analysis.fundingGap > 0) add("funding", "high", "high", `${fmt(analysis.fundingGap)} ${cur}`);
  const be = r.breakEven;
  if (be.contributionMarginRatio !== null && be.contributionMarginRatio <= 0) add("unprofitable", "high", "high", `CM ratio ${(be.contributionMarginRatio * 100).toFixed(1)}%`);
  else if (be.safetyMargin !== null && be.safetyMargin < 0.25)
    add("demand", be.safetyMargin < 0.1 ? "high" : "medium", "high", `Safety margin ${(be.safetyMargin * 100).toFixed(1)}%`);
  if (r.completeness.revenueComputable && (!r.payback.recovered || (r.payback.months ?? 0) > 36))
    add("cash", r.payback.recovered ? "medium" : "high", "high", r.payback.recovered ? `Payback ${r.payback.months!.toFixed(1)} months` : `Not recovered in ${r.payback.horizonMonths} months`);
  const rent = r.monthlyExpenseStructure.find((x) => x.key === "monthly.rent")?.amount ?? 0;
  const fixed = be.monthlyFixedCashCosts;
  if (rent > 0 && fixed > 0 && rent / fixed > 0.25) add("rent", "medium", "medium", `Rent ${(100 * rent / fixed).toFixed(0)}% of fixed costs`);
  const equipment = r.startup.items.find((i) => i.key === "startup.equipment")?.amount ?? 0;
  if (equipment > 0 && r.startup.total > 0 && equipment / r.startup.total > 0.3) {
    add("equipment", "medium", "medium", `Equipment ${(100 * equipment / r.startup.total).toFixed(0)}% of investment`);
    if (cur === "UZS") add("currency", "medium", "medium", null);
  }
  const y1 = r.years[0];
  if (y1 && y1.revenue > 0 && y1.cogs / y1.revenue > 0.4) add("supplier", "medium", "medium", `Variable costs ${(100 * y1.cogs / y1.revenue).toFixed(0)}% of sales`);
  if (SEASONAL.has(project.category)) add("seasonal", "high", "medium", null);
  if (typeof answers.employees === "number" && answers.employees > 0) add("staff", "medium", "low", null);
  const missing = r.completeness.missing.length + analysis.extraMissing.length;
  if (missing > 0) add("data", "high", "medium", `${missing} unknown input(s)`);
  add("inflation", "medium", "medium", null);
  add("regulation", "low", "medium", null);
  return out;
}
