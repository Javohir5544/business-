import type { L } from "../i18n";

export const SECTION_TITLES: L[] = [
  { uz: "Rezyume", ru: "Резюме проекта", en: "Executive Summary" },
  { uz: "Biznes haqida", ru: "Обзор бизнеса", en: "Business Overview" },
  { uz: "Mahsulot va xizmatlar", ru: "Продукты и услуги", en: "Products and Services" },
  { uz: "Maqsadli bozor", ru: "Целевой рынок", en: "Target Market" },
  { uz: "Bozor tadqiqoti", ru: "Исследование рынка", en: "Market Research" },
  { uz: "Raqobatchilar tahlili", ru: "Анализ конкурентов", en: "Competitor Analysis" },
  { uz: "Joylashuv tahlili", ru: "Анализ локации", en: "Location Analysis" },
  { uz: "Operatsion reja", ru: "Операционный план", en: "Operational Plan" },
  { uz: "Uskunalar", ru: "Оборудование", en: "Equipment Requirements" },
  { uz: "Yetkazib beruvchilar strategiyasi", ru: "Стратегия поставок", en: "Supplier Strategy" },
  { uz: "Xodimlar", ru: "Персонал", en: "Staffing" },
  { uz: "Marketing strategiyasi", ru: "Маркетинговая стратегия", en: "Marketing Strategy" },
  { uz: "Huquqiy talablar", ru: "Правовые требования", en: "Legal Requirements" },
  { uz: "Boshlang‘ich investitsiya", ru: "Стартовые инвестиции", en: "Initial Investment" },
  { uz: "Oylik xarajatlar", ru: "Ежемесячные расходы", en: "Monthly Expenses" },
  { uz: "Daromad prognozi", ru: "Прогноз выручки", en: "Revenue Forecast" },
  { uz: "Foyda va zarar", ru: "Прибыли и убытки", en: "Profit and Loss" },
  { uz: "Pul oqimi", ru: "Денежный поток", en: "Cash Flow" },
  { uz: "Zararsizlik nuqtasi", ru: "Точка безубыточности", en: "Break-even" },
  { uz: "Investitsiyaning qoplanishi", ru: "Окупаемость инвестиций", en: "Investment Payback" },
  { uz: "Moliyaviy ssenariylar", ru: "Финансовые сценарии", en: "Financial Scenarios" },
  { uz: "Xavflarni baholash", ru: "Оценка рисков", en: "Risk Assessment" },
  { uz: "Amalga oshirish rejasi", ru: "План реализации", en: "Implementation Timeline" },
  { uz: "Maqsadga muvofiqlik xulosasi", ru: "Вывод о целесообразности", en: "Feasibility Verdict" },
  { uz: "Manbalar va metodologiya", ru: "Источники и методология", en: "Sources and Methodology" },
];

export const VERDICT_LABEL: Record<string, L> = {
  FEASIBLE: { uz: "AMALGA OSHIRISH MUMKIN", ru: "ЦЕЛЕСООБРАЗНО", en: "FEASIBLE" },
  FEASIBLE_WITH_CONDITIONS: { uz: "SHARTLAR BILAN MUMKIN", ru: "ЦЕЛЕСООБРАЗНО ПРИ УСЛОВИЯХ", en: "FEASIBLE WITH CONDITIONS" },
  NOT_FEASIBLE: { uz: "JORIY MA’LUMOTLARDA MAQSADGA MUVOFIQ EMAS", ru: "НЕЦЕЛЕСООБРАЗНО ПРИ ТЕКУЩИХ ДАННЫХ", en: "NOT FEASIBLE ON CURRENT INPUTS" },
  INSUFFICIENT_DATA: { uz: "MA’LUMOT YETARLI EMAS", ru: "НЕДОСТАТОЧНО ДАННЫХ", en: "INSUFFICIENT DATA" },
};

export const R = {
  notGenerated: {
    uz: "Bu bo‘lim uchun AI matni hali yaratilmagan. Quyida faqat hisoblangan va tasdiqlangan ma’lumotlar keltirilgan.",
    ru: "Текст ИИ для этого раздела ещё не создан. Ниже приведены только рассчитанные и подтверждённые данные.",
    en: "The AI-written text for this section has not been generated. Only calculated and sourced data is shown below.",
  },
  noData: { uz: "Ma’lumot yo‘q.", ru: "Нет данных.", en: "No data." },
  incomplete: {
    uz: "Diqqat: ba’zi kirish ma’lumotlari NOMA’LUM. Natijalar ularni o‘z ichiga olmaydi va to‘liq emas:",
    ru: "Внимание: часть входных данных НЕИЗВЕСТНА. Результаты их не включают и неполны:",
    en: "Warning: some inputs are UNKNOWN. Results exclude them and are incomplete:",
  },
  ownedNoRent: { uz: "Joy egasiga tegishli — ijara hisoblanmaydi.", ru: "Помещение в собственности — аренда не начисляется.", en: "The location is owned — no rent is calculated." },
  legalDisclaimer: {
    uz: "Huquqiy ma’lumotlar rasmiy manbalardan olingan, ammo professional (yurist/buxgalter) tomonidan tekshirilishi kerak.",
    ru: "Правовая информация взята из официальных источников, но должна быть проверена специалистом (юристом/бухгалтером).",
    en: "Legal information is drawn from official sources but must be verified by a qualified professional (lawyer/accountant).",
  },
  notRecovered: { uz: "Investitsiya prognoz davrida QOPLANMAYDI", ru: "Инвестиции НЕ окупаются в горизонте прогноза", en: "The investment is NOT recovered within the forecast period" },
  months: { uz: "oy", ru: "мес.", en: "months" },
  hypothetical: {
    uz: "Ssenariylar farazga asoslangan: asosiy prognozdagi kirish ma’lumotlariga ko‘paytiruvchilar qo‘llanadi.",
    ru: "Сценарии гипотетические: к входным данным базового прогноза применяются множители.",
    en: "Scenarios are hypothetical: multipliers applied to the base forecast inputs.",
  },
  methodology: {
    uz: "Barcha hisob-kitoblar deterministik moliyaviy dvigatel tomonidan aniq formulalar bilan bajariladi; AI raqamlarni hisoblamaydi. Daromad = narx × hajm; yalpi foyda = daromad − o‘zgaruvchan xarajatlar; EBITDA = yalpi foyda − doimiy xarajatlar − ish haqi; sof foyda = EBITDA − amortizatsiya − foizlar − soliq; operatsion pul oqimi = EBITDA − soliq; zararsizlik = doimiy xarajatlar ÷ marja koeffitsienti; qoplanish = jamlangan operatsion pul oqimi investitsiyani qoplagan oy.",
    ru: "Все расчёты выполняются детерминированным финансовым движком по явным формулам; ИИ не считает цифры. Выручка = цена × объём; валовая прибыль = выручка − переменные затраты; EBITDA = валовая прибыль − постоянные затраты − ФОТ; чистая прибыль = EBITDA − амортизация − проценты − налог; операционный денежный поток = EBITDA − налог; безубыточность = постоянные затраты ÷ коэффициент маржинального дохода; окупаемость = месяц, когда накопленный операционный поток покрывает инвестиции.",
    en: "All figures are produced by a deterministic financial engine with explicit formulas; the AI never calculates numbers. Revenue = price × volume; gross profit = revenue − variable costs; EBITDA = gross profit − fixed costs − payroll; net profit = EBITDA − depreciation − interest − tax; operating cash flow = EBITDA − tax; break-even = fixed cash costs ÷ contribution-margin ratio (weighted across products, net of turnover tax); payback = month in which cumulative operating cash flow covers the initial investment.",
  },
};
