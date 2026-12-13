/**
 * Questionnaire definitions shared by the web wizard and the Telegram bot.
 * Every money/number answer maps to a FinancialInput key, so answers flow
 * straight into the deterministic engine without any LLM in between.
 */
import type { L } from "../i18n";
import { isUzbekistan, UZ_REGIONS } from "./uz-locations";

export type QType = "text" | "number" | "money" | "percent" | "choice" | "yesno" | "date";

export interface Question {
  key: string;
  type: QType;
  section: "business" | "location" | "startup" | "monthly" | "revenue" | "finance" | "profile";
  prompt: L;
  /** Why we need it — shown when the user tries to skip a required question. */
  why?: L;
  hint?: L;
  required?: boolean;
  /** Offer a "0 / not needed" answer (startup or cost items that may not apply). */
  allowZero?: boolean;
  options?: { value: string; label: L }[];
  /** FinancialInput mapping */
  input?: { key: string; group: string; label: string; unit?: string };
  /** Show only when the predicate on previous answers is true. */
  when?: (a: Answers) => boolean;
}

export type Answers = Record<string, unknown>;

const yes = (k: string) => (a: Answers) => a[k] === true || a[k] === "yes";
const no = (k: string) => (a: Answers) => a[k] === false || a[k] === "no";

export const CATEGORIES: { value: string; label: L; model: RevenueModelId }[] = [
  { value: "restaurant", label: { uz: "Restoran", ru: "Ресторан", en: "Restaurant" }, model: "daily_customers" },
  { value: "coffee_shop", label: { uz: "Qahvaxona", ru: "Кофейня", en: "Coffee shop" }, model: "daily_customers" },
  { value: "grocery", label: { uz: "Oziq-ovqat do‘koni", ru: "Продуктовый магазин", en: "Grocery store" }, model: "daily_customers" },
  { value: "retail", label: { uz: "Chakana savdo", ru: "Розничный магазин", en: "Retail store" }, model: "daily_customers" },
  { value: "online_store", label: { uz: "Onlayn do‘kon", ru: "Интернет-магазин", en: "Online store" }, model: "monthly_orders" },
  { value: "manufacturing", label: { uz: "Ishlab chiqarish", ru: "Производство", en: "Manufacturing" }, model: "units" },
  { value: "agriculture", label: { uz: "Qishloq xo‘jaligi", ru: "Сельское хозяйство", en: "Agriculture" }, model: "crops" },
  { value: "livestock", label: { uz: "Chorvachilik", ru: "Животноводство", en: "Livestock" }, model: "livestock" },
  { value: "poultry", label: { uz: "Parrandachilik", ru: "Птицеводство", en: "Poultry" }, model: "poultry" },
  { value: "construction", label: { uz: "Qurilish", ru: "Строительство", en: "Construction" }, model: "contracts" },
  { value: "transportation", label: { uz: "Transport", ru: "Транспорт", en: "Transportation" }, model: "trips" },
  { value: "logistics", label: { uz: "Logistika", ru: "Логистика", en: "Logistics" }, model: "trips" },
  { value: "beauty_salon", label: { uz: "Go‘zallik saloni", ru: "Салон красоты", en: "Beauty salon" }, model: "daily_customers" },
  { value: "education", label: { uz: "O‘quv markazi", ru: "Учебный центр", en: "Educational center" }, model: "subscriptions" },
  { value: "it_services", label: { uz: "IT xizmatlari", ru: "IT-услуги", en: "IT services" }, model: "hours" },
  { value: "tourism", label: { uz: "Turizm", ru: "Туризм", en: "Tourism" }, model: "tours" },
  { value: "services", label: { uz: "Boshqa xizmatlar", ru: "Другие услуги", en: "Other services" }, model: "monthly_clients" },
  { value: "other", label: { uz: "Boshqa (moslashuvchan)", ru: "Другое (адаптивно)", en: "Other (adaptive)" }, model: "monthly_clients" },
];

export type RevenueModelId =
  | "daily_customers"
  | "monthly_orders"
  | "units"
  | "crops"
  | "livestock"
  | "poultry"
  | "contracts"
  | "trips"
  | "subscriptions"
  | "hours"
  | "tours"
  | "monthly_clients";

const money = (
  key: string,
  section: Question["section"],
  input: { key: string; group: string; label: string },
  prompt: L,
  extra: Partial<Question> = {},
): Question => ({ key, type: "money", section, prompt, input, allowZero: true, ...extra });

// ───────────────────────── core questions ─────────────────────────

export const CORE_QUESTIONS: Question[] = [
  {
    key: "business_name",
    type: "text",
    section: "business",
    required: true,
    prompt: { uz: "Biznesingiz nomi qanday?", ru: "Как называется ваш бизнес?", en: "What is the name of your business?" },
    hint: {
      uz: "Tartib uchun nomini KATTA HARFLARDA yozing.",
      ru: "Для удобства напишите название ЗАГЛАВНЫМИ БУКВАМИ.",
      en: "For better organization, please write your business name in CAPITAL LETTERS.",
    },
    why: { uz: "Nom reja va hisobotlarni aniqlash uchun kerak.", ru: "Название нужно, чтобы идентифицировать план и отчёты.", en: "The name identifies your plan and reports." },
  },
  {
    key: "category",
    type: "choice",
    section: "business",
    required: true,
    prompt: { uz: "Biznes turini tanlang:", ru: "Выберите категорию бизнеса:", en: "Choose the business category:" },
    options: CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
    why: { uz: "Kategoriya qaysi savollar va daromad formulasi ishlatilishini belgilaydi.", ru: "Категория определяет вопросы и формулу выручки.", en: "The category decides which questions and revenue formula apply." },
  },
  {
    key: "category_description",
    type: "text",
    section: "business",
    required: true,
    when: (a) => a.category === "other",
    prompt: { uz: "Biznesingizni qisqacha tasvirlab bering:", ru: "Кратко опишите ваш бизнес:", en: "Briefly describe your business:" },
  },
  {
    key: "products_services",
    type: "text",
    section: "business",
    prompt: { uz: "Qanday mahsulot yoki xizmatlar sotasiz?", ru: "Какие продукты или услуги вы продаёте?", en: "Which products or services will you sell?" },
  },
  {
    key: "country",
    type: "text",
    section: "location",
    required: true,
    prompt: { uz: "Qaysi davlatda?", ru: "В какой стране?", en: "In which country?" },
    options: [{ value: "Uzbekistan", label: { uz: "O‘zbekiston", ru: "Узбекистан", en: "Uzbekistan" } }],
    why: { uz: "Soliq, narx va qonunchilik davlatga bog‘liq.", ru: "Налоги, цены и законы зависят от страны.", en: "Taxes, prices and regulation depend on the country." },
  },
  // Uzbekistan: region → district/city → mahalla, village or street. Rent
  // research is run for exactly this place.
  {
    key: "city",
    type: "choice",
    section: "location",
    required: true,
    when: (a) => isUzbekistan(a.country),
    prompt: { uz: "Qaysi viloyatda?", ru: "В какой области?", en: "Which region?" },
    options: UZ_REGIONS.map((r) => ({ value: r.value, label: r.label })),
    why: { uz: "Ijara narxi va raqobat viloyatga bog‘liq.", ru: "Аренда и конкуренты зависят от региона.", en: "Rent and competition depend on the region." },
  },
  ...UZ_REGIONS.map(
    (r): Question => ({
      key: "district",
      type: "text",
      section: "location",
      required: true,
      when: (a) => isUzbekistan(a.country) && a.city === r.value,
      prompt: { uz: "Qaysi tuman yoki shahar?", ru: "Какой район или город?", en: "Which district or city?" },
      hint: { uz: "Ro‘yxatdan tanlang yoki o‘zingiz yozing.", ru: "Выберите из списка или напишите сами.", en: "Pick from the list or type it." },
      options: r.districts.map((d) => ({ value: d, label: { uz: d, ru: d, en: d } })),
      why: { uz: "Ijara narxlari tuman bo‘yicha qidiriladi.", ru: "Цены аренды ищутся по району.", en: "Rent prices are researched for the district." },
    }),
  ),
  {
    key: "mahalla",
    type: "text",
    section: "location",
    when: (a) => isUzbekistan(a.country),
    prompt: {
      uz: "Mahalla, qishloq yoki ko‘cha nomi?",
      ru: "Махалля, кишлак или улица?",
      en: "Mahalla, village or street?",
    },
    hint: {
      uz: "Masalan: “Qatortol mahallasi” yoki “Navoiy ko‘chasi”. Ijara narxi shu joy bo‘yicha qidiriladi.",
      ru: "Например: «махалля Катартал» или «улица Навои». Цены аренды ищутся для этого места.",
      en: "For example “Qatortol mahalla” or “Navoi street”. Rent prices are researched for this place.",
    },
  },
  // Other countries: free text.
  {
    key: "city",
    type: "text",
    section: "location",
    required: true,
    prompt: { uz: "Qaysi shahar?", ru: "Какой город?", en: "Which city?" },
    why: { uz: "Ijara va raqobat tahlili shaharga bog‘liq.", ru: "Аренда и конкуренты зависят от города.", en: "Rent and competition research is city-specific." },
  },
  {
    key: "district",
    type: "text",
    section: "location",
    prompt: { uz: "Tuman?", ru: "Район?", en: "District?" },
  },
  {
    key: "currency",
    type: "choice",
    section: "finance",
    required: true,
    prompt: { uz: "Hisob-kitob valyutasi:", ru: "Валюта расчётов:", en: "Currency for the plan:" },
    options: ["UZS", "USD", "EUR", "RUB", "KZT"].map((c) => ({ value: c, label: { uz: c, ru: c, en: c } })),
  },
  money("investment_available", "finance", { key: "finance.available_investment", group: "finance", label: "Available investment" }, {
    uz: "Qancha investitsiya mablag‘ingiz bor?",
    ru: "Какой суммой инвестиций вы располагаете?",
    en: "How much investment do you have available?",
  }, { allowZero: false }),
  {
    key: "owns_property",
    type: "yesno",
    section: "location",
    required: true,
    prompt: { uz: "Biznes joyi sizning mulkingizmi?", ru: "Помещение принадлежит вам?", en: "Do you own the business location?" },
    why: { uz: "Ijara xarajati faqat mulk sizniki bo‘lmasa hisoblanadi.", ru: "Аренда считается только если помещение не ваше.", en: "Rent is calculated only if you do not own the property." },
  },
  {
    key: "property_size_sqm",
    type: "number",
    section: "location",
    prompt: { uz: "Joy maydoni (m²)?", ru: "Площадь помещения (м²)?", en: "Property size (m²)?" },
    input: { key: "location.area_sqm", group: "location", label: "Property size", unit: "m²" },
  },
  {
    key: "preferred_area",
    type: "text",
    section: "location",
    when: no("owns_property"),
    prompt: { uz: "Qaysi hududda ijaraga olmoqchisiz?", ru: "В каком районе хотите арендовать?", en: "Which area do you prefer to rent in?" },
  },
  money("rent_monthly", "monthly", { key: "monthly.rent", group: "monthly", label: "Rent" }, {
    uz: "Agar ijara narxini bilsangiz, oylik summani kiriting (bilmasangiz — o‘tkazib yuboring, e’lonlarni qidiramiz).",
    ru: "Если знаете стоимость аренды, введите сумму в месяц (иначе пропустите — мы найдём объявления).",
    en: "If you already have a rent quote, enter the monthly amount (otherwise skip — we will research real listings).",
  }, { when: no("owns_property"), allowZero: false }),
  {
    key: "rent_deposit_months",
    type: "number",
    section: "startup",
    when: no("owns_property"),
    prompt: { uz: "Ijara depoziti necha oylik?", ru: "Депозит за аренду — сколько месяцев?", en: "Rental deposit — how many months of rent?" },
    input: { key: "startup.rent_deposit_months", group: "assumption", label: "Rental deposit (months)", unit: "months" },
    allowZero: true,
  },
  money("maintenance_monthly", "monthly", { key: "monthly.maintenance", group: "monthly", label: "Property maintenance" }, {
    uz: "Mulkni oylik saqlash xarajati?", ru: "Ежемесячное обслуживание помещения?", en: "Monthly property maintenance cost?",
  }, { when: yes("owns_property") }),
  money("registration_cost", "startup", { key: "startup.registration", group: "startup", label: "Registration and licenses" }, {
    uz: "Ro‘yxatdan o‘tish va litsenziyalar xarajati?", ru: "Регистрация и лицензии?", en: "Registration and license costs?",
  }),
  money("renovation_cost", "startup", { key: "startup.renovation", group: "startup", label: "Renovation" }, {
    uz: "Ta’mirlash xarajati?", ru: "Ремонт помещения?", en: "Renovation cost?",
  }),
  money("equipment_cost", "startup", { key: "startup.equipment", group: "startup", label: "Equipment" }, {
    uz: "Uskunalar xarajati?", ru: "Оборудование?", en: "Equipment cost?",
  }),
  money("furniture_cost", "startup", { key: "startup.furniture", group: "startup", label: "Furniture" }, {
    uz: "Mebel xarajati?", ru: "Мебель?", en: "Furniture cost?",
  }),
  money("installation_cost", "startup", { key: "startup.installation", group: "startup", label: "Transportation & installation" }, {
    uz: "Yetkazish va o‘rnatish?", ru: "Доставка и установка?", en: "Transportation and installation?",
  }),
  money("initial_inventory", "startup", { key: "startup.inventory", group: "startup", label: "Initial inventory" }, {
    uz: "Boshlang‘ich tovar zaxirasi?", ru: "Начальный товарный запас?", en: "Initial inventory?",
  }),
  money("branding_cost", "startup", { key: "startup.branding", group: "startup", label: "Branding" }, {
    uz: "Brending (logotip, vyveska)?", ru: "Брендинг (логотип, вывеска)?", en: "Branding (logo, signage)?",
  }),
  money("launch_marketing", "startup", { key: "startup.marketing", group: "startup", label: "Launch marketing" }, {
    uz: "Ochilish marketingi?", ru: "Маркетинг на открытие?", en: "Launch marketing?",
  }),
  money("recruitment_cost", "startup", { key: "startup.recruitment", group: "startup", label: "Recruitment" }, {
    uz: "Xodimlarni yollash xarajati?", ru: "Подбор персонала?", en: "Recruitment cost?",
  }),
  money("working_capital", "startup", { key: "startup.working_capital", group: "startup", label: "Working capital reserve" }, {
    uz: "Aylanma mablag‘ zaxirasi?", ru: "Резерв оборотных средств?", en: "Working capital reserve?",
  }),
  {
    key: "employees",
    type: "number",
    section: "monthly",
    prompt: { uz: "Nechta xodim ishlaydi?", ru: "Сколько сотрудников?", en: "How many employees?" },
    input: { key: "payroll.employees", group: "payroll", label: "Employees", unit: "people" },
    allowZero: true,
  },
  money("salaries_monthly", "monthly", { key: "payroll.monthly_gross", group: "payroll", label: "Total monthly gross salaries" }, {
    uz: "Barcha xodimlarning oylik maoshi jami (yalpi)?", ru: "Общий фонд оплаты труда в месяц (брутто)?", en: "Total gross monthly salaries of all employees?",
  }, { required: true, why: { uz: "Ish haqi eng katta xarajatlardan biri.", ru: "Зарплата — одна из крупнейших статей расходов.", en: "Payroll is usually one of the largest costs." } }),
  {
    key: "payroll_contribution_pct",
    type: "percent",
    section: "monthly",
    prompt: { uz: "Ish beruvchi ijtimoiy soliq stavkasi (%)? Bilmasangiz — o‘tkazib yuboring, rasmiy manbadan tekshiramiz.", ru: "Ставка социального налога работодателя (%)? Если не знаете — пропустите, проверим по официальным источникам.", en: "Employer social tax rate (%)? If unsure, skip — we will check official sources." },
    input: { key: "payroll.contribution_rate", group: "payroll", label: "Employer payroll contribution rate", unit: "%" },
    allowZero: true,
  },
  money("utilities_monthly", "monthly", { key: "monthly.utilities", group: "monthly", label: "Utilities" }, {
    uz: "Kommunal xizmatlar (oyiga)?", ru: "Коммунальные услуги (в месяц)?", en: "Utilities per month?",
  }),
  money("internet_monthly", "monthly", { key: "monthly.internet", group: "monthly", label: "Internet & phone" }, {
    uz: "Internet va aloqa (oyiga)?", ru: "Интернет и связь (в месяц)?", en: "Internet and phone per month?",
  }),
  money("marketing_monthly", "monthly", { key: "monthly.marketing", group: "monthly", label: "Marketing" }, {
    uz: "Marketing (oyiga)?", ru: "Маркетинг (в месяц)?", en: "Marketing per month?",
  }),
  money("transport_monthly", "monthly", { key: "monthly.transport", group: "monthly", label: "Transportation" }, {
    uz: "Transport xarajatlari (oyiga)?", ru: "Транспорт (в месяц)?", en: "Transportation per month?",
  }),
  money("other_monthly", "monthly", { key: "monthly.other", group: "monthly", label: "Banking, insurance & other" }, {
    uz: "Bank, sug‘urta va boshqa xarajatlar (oyiga)?", ru: "Банк, страховка и прочее (в месяц)?", en: "Banking fees, insurance and other per month?",
  }),
  {
    key: "tax_regime",
    type: "choice",
    section: "finance",
    required: true,
    prompt: { uz: "Soliq rejimi:", ru: "Налоговый режим:", en: "Tax regime:" },
    options: [
      { value: "turnover", label: { uz: "Aylanmadan soliq", ru: "Налог с оборота", en: "Turnover tax" } },
      { value: "profit", label: { uz: "Foyda solig‘i (umumiy)", ru: "Налог на прибыль (общий)", en: "Profit tax (general)" } },
      { value: "unknown", label: { uz: "Bilmayman", ru: "Не знаю", en: "Not sure" } },
    ],
  },
  {
    key: "tax_rate_pct",
    type: "percent",
    section: "finance",
    when: (a) => a.tax_regime === "turnover" || a.tax_regime === "profit",
    prompt: { uz: "Soliq stavkasi (%)? Bilmasangiz — o‘tkazib yuboring.", ru: "Ставка налога (%)? Если не знаете — пропустите.", en: "Tax rate (%)? Skip if unsure." },
    input: { key: "tax.rate", group: "tax", label: "Tax rate", unit: "%" },
  },
  {
    key: "has_loan",
    type: "yesno",
    section: "finance",
    prompt: { uz: "Kredit olasizmi?", ru: "Планируете кредит?", en: "Will you take a loan?" },
  },
  money("loan_amount", "finance", { key: "finance.loan_amount", group: "finance", label: "Loan amount" }, {
    uz: "Kredit summasi?", ru: "Сумма кредита?", en: "Loan amount?",
  }, { when: yes("has_loan"), allowZero: false }),
  {
    key: "loan_rate_pct",
    type: "percent",
    section: "finance",
    when: yes("has_loan"),
    prompt: { uz: "Yillik foiz stavkasi (%)?", ru: "Годовая ставка (%)?", en: "Annual interest rate (%)?" },
    input: { key: "finance.loan_rate", group: "finance", label: "Loan annual rate", unit: "%" },
  },
  {
    key: "loan_term_months",
    type: "number",
    section: "finance",
    when: yes("has_loan"),
    prompt: { uz: "Kredit muddati (oy)?", ru: "Срок кредита (мес.)?", en: "Loan term (months)?" },
    input: { key: "finance.loan_term", group: "finance", label: "Loan term", unit: "months" },
  },
  {
    key: "suppliers",
    type: "text",
    section: "profile",
    prompt: { uz: "Asosiy yetkazib beruvchilar (agar ma’lum bo‘lsa)?", ru: "Основные поставщики (если известны)?", en: "Main suppliers (if known)?" },
  },
  {
    key: "launch_date",
    type: "date",
    section: "profile",
    prompt: { uz: "Rejalashtirilgan ochilish sanasi (YYYY-MM)?", ru: "Планируемая дата запуска (ГГГГ-ММ)?", en: "Planned launch date (YYYY-MM)?" },
  },
  {
    key: "experience",
    type: "choice",
    section: "profile",
    prompt: { uz: "Biznes tajribangiz:", ru: "Ваш опыт в бизнесе:", en: "Your business experience:" },
    options: [
      { value: "none", label: { uz: "Yo‘q", ru: "Нет", en: "None" } },
      { value: "some", label: { uz: "1–3 yil", ru: "1–3 года", en: "1–3 years" } },
      { value: "experienced", label: { uz: "3+ yil", ru: "3+ лет", en: "3+ years" } },
    ],
  },
];

// ───────────────────────── revenue questionnaires ─────────────────────────

const num = (key: string, inputKey: string, label: string, prompt: L, unit?: string, extra: Partial<Question> = {}): Question => ({
  key,
  type: "number",
  section: "revenue",
  prompt,
  required: true,
  input: { key: inputKey, group: "revenue", label, unit },
  why: { uz: "Daromad formulasi uchun zarur.", ru: "Необходимо для формулы выручки.", en: "Required by the revenue formula." },
  ...extra,
});
const mon = (key: string, inputKey: string, label: string, prompt: L, extra: Partial<Question> = {}): Question =>
  num(key, inputKey, label, prompt, undefined, { type: "money", ...extra });
const pct = (key: string, inputKey: string, label: string, prompt: L, extra: Partial<Question> = {}): Question =>
  num(key, inputKey, label, prompt, "%", { type: "percent", ...extra });

const operatingDays = num("operating_days", "revenue.operating_days", "Operating days per month", {
  uz: "Oyiga necha kun ishlaysiz?", ru: "Сколько дней в месяц работаете?", en: "How many days per month will you operate?",
}, "days");

export const REVENUE_QUESTIONS: Record<RevenueModelId, Question[]> = {
  daily_customers: [
    num("daily_customers", "revenue.daily_customers", "Daily customers", { uz: "Kuniga o‘rtacha nechta mijoz?", ru: "Среднее число клиентов в день?", en: "Average customers per day?" }, "customers/day"),
    mon("avg_check", "revenue.avg_check", "Average transaction value", { uz: "O‘rtacha chek summasi?", ru: "Средний чек?", en: "Average transaction value?" }),
    pct("variable_cost_pct", "revenue.variable_cost_pct", "Variable cost share of sales", { uz: "Tannarx ulushi (xom ashyo/tovar), % sotuvdan?", ru: "Доля себестоимости (сырьё/товар), % от продаж?", en: "Cost of goods as % of sales (ingredients / merchandise)?" }),
    operatingDays,
  ],
  monthly_orders: [
    num("monthly_orders", "revenue.monthly_orders", "Orders per month", { uz: "Oyiga nechta buyurtma?", ru: "Заказов в месяц?", en: "Orders per month?" }, "orders/month"),
    mon("avg_order_value", "revenue.avg_order_value", "Average order value", { uz: "O‘rtacha buyurtma qiymati?", ru: "Средняя сумма заказа?", en: "Average order value?" }),
    pct("cogs_pct", "revenue.variable_cost_pct", "Cost of goods share of sales", { uz: "Tovar tannarxi, % ?", ru: "Себестоимость товара, %?", en: "Cost of goods, % of order value?" }),
    mon("delivery_cost", "revenue.cost_per_order", "Delivery & packaging per order", { uz: "Bitta buyurtma uchun yetkazish va qadoqlash?", ru: "Доставка и упаковка на заказ?", en: "Delivery and packaging cost per order?" }, { allowZero: true }),
  ],
  units: [
    num("units_per_month", "revenue.units_per_month", "Units sold per month", { uz: "Oyiga necha dona sotiladi?", ru: "Сколько единиц продаётся в месяц?", en: "Units sold per month?" }, "units/month"),
    mon("price_per_unit", "revenue.price_per_unit", "Selling price per unit", { uz: "Bir dona narxi?", ru: "Цена за единицу?", en: "Selling price per unit?" }),
    mon("unit_cost", "revenue.unit_cost", "Raw materials & variable cost per unit", { uz: "Bir dona uchun xom ashyo va o‘zgaruvchan xarajat?", ru: "Сырьё и переменные затраты на единицу?", en: "Raw materials and variable cost per unit?" }),
    operatingDays,
  ],
  crops: [
    num("land_area_ha", "revenue.land_area_ha", "Land area", { uz: "Yer maydoni (gektar)?", ru: "Площадь земли (га)?", en: "Land area (hectares)?" }, "ha"),
    num("yield_t_per_ha", "revenue.yield_t_per_ha", "Yield per hectare", { uz: "Hosildorlik (tonna/ga)?", ru: "Урожайность (т/га)?", en: "Yield (tonnes per hectare per harvest)?" }, "t/ha"),
    num("harvests_per_year", "revenue.harvests_per_year", "Harvests per year", { uz: "Yiliga necha marta hosil?", ru: "Урожаев в год?", en: "Harvests per year?" }, "harvests"),
    mon("price_per_ton", "revenue.price_per_unit", "Price per tonne", { uz: "1 tonna narxi?", ru: "Цена за тонну?", en: "Selling price per tonne?" }),
    mon("cost_per_ha", "revenue.cost_per_ha", "Variable cost per hectare per harvest", { uz: "1 ga uchun bir mavsumlik o‘zgaruvchan xarajat (urug‘, o‘g‘it, suv)?", ru: "Переменные затраты на 1 га за сезон (семена, удобрения, вода)?", en: "Variable cost per hectare per harvest (seed, fertilizer, water)?" }),
  ],
  livestock: [
    num("heads_sold_month", "revenue.units_per_month", "Animals sold per month", { uz: "Oyiga nechta bosh sotiladi?", ru: "Голов продаётся в месяц?", en: "Animals sold per month?" }, "heads/month"),
    mon("price_per_head", "revenue.price_per_unit", "Price per animal", { uz: "Bir bosh narxi?", ru: "Цена за голову?", en: "Selling price per animal?" }),
    mon("cost_per_head", "revenue.unit_cost", "Purchase, feed & vet cost per animal sold", { uz: "Sotilgan har bir bosh uchun xarid, yem va veterinariya xarajati?", ru: "Закупка, корм и ветеринария на проданную голову?", en: "Purchase, feed and veterinary cost per animal sold?" }),
  ],
  poultry: [
    num("eggs_per_day", "revenue.daily_customers", "Eggs sold per day", { uz: "Kuniga nechta tuxum sotiladi?", ru: "Яиц продаётся в день?", en: "Eggs sold per day?" }, "eggs/day"),
    mon("price_per_egg", "revenue.avg_check", "Price per egg", { uz: "Bitta tuxum narxi?", ru: "Цена за яйцо?", en: "Selling price per egg?" }),
    mon("cost_per_egg", "revenue.unit_cost", "Feed & variable cost per egg", { uz: "Bitta tuxumga yem va o‘zgaruvchan xarajat?", ru: "Корм и переменные затраты на яйцо?", en: "Feed and variable cost per egg?" }),
    operatingDays,
  ],
  contracts: [
    num("contracts_per_month", "revenue.units_per_month", "Contracts per month", { uz: "Oyiga nechta shartnoma/obyekt?", ru: "Договоров (объектов) в месяц?", en: "Contracts (projects) per month?" }, "contracts/month"),
    mon("avg_contract", "revenue.price_per_unit", "Average contract value", { uz: "O‘rtacha shartnoma qiymati?", ru: "Средняя сумма договора?", en: "Average contract value?" }),
    pct("materials_pct", "revenue.variable_cost_pct", "Materials & subcontractors share", { uz: "Materiallar va subpudratchilar ulushi, %?", ru: "Доля материалов и субподрядчиков, %?", en: "Materials and subcontractors, % of contract value?" }),
  ],
  trips: [
    num("trips_per_month", "revenue.units_per_month", "Trips per month", { uz: "Oyiga nechta reys?", ru: "Рейсов в месяц?", en: "Trips per month (all vehicles)?" }, "trips/month"),
    mon("revenue_per_trip", "revenue.price_per_unit", "Revenue per trip", { uz: "Bir reys daromadi?", ru: "Выручка за рейс?", en: "Revenue per trip?" }),
    mon("fuel_per_trip", "revenue.unit_cost", "Fuel & tolls per trip", { uz: "Bir reys uchun yoqilg‘i va yo‘l to‘lovlari?", ru: "Топливо и сборы за рейс?", en: "Fuel and tolls per trip?" }),
    num("vehicles", "revenue.vehicles", "Vehicles", { uz: "Nechta transport vositasi?", ru: "Сколько транспортных средств?", en: "Number of vehicles?" }, "vehicles", { required: false }),
  ],
  subscriptions: [
    num("students", "revenue.units_per_month", "Paying students per month", { uz: "Oyiga to‘lovchi o‘quvchilar soni?", ru: "Платящих учеников в месяц?", en: "Paying students per month?" }, "students"),
    mon("monthly_fee", "revenue.price_per_unit", "Monthly fee per student", { uz: "Bir o‘quvchi uchun oylik to‘lov?", ru: "Ежемесячная плата за ученика?", en: "Monthly fee per student?" }),
    mon("materials_per_student", "revenue.unit_cost", "Materials per student per month", { uz: "Bir o‘quvchiga oylik materiallar?", ru: "Материалы на ученика в месяц?", en: "Materials per student per month?" }, { allowZero: true }),
  ],
  hours: [
    num("billable_hours", "revenue.units_per_month", "Billable hours per month", { uz: "Oyiga hisob-kitob qilinadigan soatlar?", ru: "Оплачиваемых часов в месяц?", en: "Billable hours per month?" }, "hours/month"),
    mon("hourly_rate", "revenue.price_per_unit", "Hourly rate", { uz: "Soatlik stavka?", ru: "Ставка в час?", en: "Hourly rate?" }),
    pct("contractor_pct", "revenue.variable_cost_pct", "Contractor & licence share", { uz: "Pudratchilar va litsenziyalar ulushi, %?", ru: "Доля подрядчиков и лицензий, %?", en: "Contractors and licences, % of revenue?" }, { allowZero: true }),
  ],
  tours: [
    num("guests_per_month", "revenue.units_per_month", "Guests per month", { uz: "Oyiga nechta mehmon/turist?", ru: "Туристов в месяц?", en: "Guests per month?" }, "guests/month"),
    mon("price_per_guest", "revenue.price_per_unit", "Price per guest", { uz: "Bir mehmon uchun narx?", ru: "Цена на одного туриста?", en: "Price per guest?" }),
    mon("cost_per_guest", "revenue.unit_cost", "Direct cost per guest", { uz: "Bir mehmon uchun to‘g‘ridan-to‘g‘ri xarajat (mehmonxona, transport, chiptalar)?", ru: "Прямые затраты на туриста (отель, транспорт, билеты)?", en: "Direct cost per guest (hotel, transport, tickets)?" }),
  ],
  monthly_clients: [
    num("clients_per_month", "revenue.units_per_month", "Clients per month", { uz: "Oyiga nechta mijoz?", ru: "Клиентов в месяц?", en: "Clients per month?" }, "clients/month"),
    mon("price_per_client", "revenue.price_per_unit", "Average price per client", { uz: "Bir mijozdan o‘rtacha tushum?", ru: "Средняя выручка с клиента?", en: "Average revenue per client?" }),
    pct("variable_pct", "revenue.variable_cost_pct", "Variable cost share", { uz: "O‘zgaruvchan xarajatlar, % tushumdan?", ru: "Переменные затраты, % от выручки?", en: "Variable costs, % of revenue?" }, { allowZero: true }),
  ],
};

export function revenueModelFor(category: unknown): RevenueModelId {
  return CATEGORIES.find((c) => c.value === category)?.model ?? "monthly_clients";
}

/** Full ordered question list for the current answers (category decides revenue block). */
export function questionsFor(answers: Answers, adaptive: Question[] = []): Question[] {
  const model = revenueModelFor(answers.category);
  const split = CORE_QUESTIONS.findIndex((q) => q.key === "currency");
  const all = [...CORE_QUESTIONS.slice(0, split), ...REVENUE_QUESTIONS[model], ...adaptive, ...CORE_QUESTIONS.slice(split)];
  // Several variants may share a key (city/district per country and region,
  // operating_days); keep the first one whose condition holds.
  const seen = new Set<string>();
  return all.filter((q) => !q.when || q.when(answers)).filter((q) => (seen.has(q.key) ? false : (seen.add(q.key), true)));
}

export function nextQuestion(answers: Answers, adaptive: Question[] = []): Question | null {
  return questionsFor(answers, adaptive).find((q) => !(q.key in answers)) ?? null;
}

export function progress(answers: Answers, adaptive: Question[] = []) {
  const qs = questionsFor(answers, adaptive);
  const sections = ["business", "location", "revenue", "startup", "monthly", "finance", "profile"] as const;
  const bySection = Object.fromEntries(
    sections.map((s) => {
      const list = qs.filter((q) => q.section === s);
      const done = list.filter((q) => q.key in answers).length;
      return [s, list.length ? Math.round((done / list.length) * 100) : 100];
    }),
  ) as Record<(typeof sections)[number], number>;
  const total = qs.length ? Math.round((qs.filter((q) => q.key in answers).length / qs.length) * 100) : 0;
  return { total, bySection, answered: qs.filter((q) => q.key in answers).length, count: qs.length };
}

/** Parse "15 000 000", "15,000,000", "15.5", "1.5m", "2 mln" into a number. */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().toLowerCase().replace(/\s| /g, "");
  let mult = 1;
  const suffix = s.match(/(k|тыс|ming|m|mln|млн|million|mlrd|млрд|bn)$/);
  if (suffix) {
    const sfx = suffix[1];
    mult = ["k", "тыс", "ming"].includes(sfx) ? 1e3 : ["mlrd", "млрд", "bn"].includes(sfx) ? 1e9 : 1e6;
    s = s.slice(0, -sfx.length);
  }
  s = s.replace(/[^0-9.,-]/g, "");
  if (!s) return null;
  // Comma as thousands separator when followed by exactly 3 digits groups; otherwise decimal.
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n * mult : null;
}

export type ValidationResult = { ok: true; value: unknown } | { ok: false };

export function validateAnswer(q: Question, raw: unknown): ValidationResult {
  if (q.type === "yesno") {
    if (typeof raw === "boolean") return { ok: true, value: raw };
    const s = String(raw).trim().toLowerCase();
    if (["yes", "ha", "да", "true", "1"].includes(s)) return { ok: true, value: true };
    if (["no", "yo‘q", "yo'q", "yoq", "нет", "false", "0"].includes(s)) return { ok: true, value: false };
    return { ok: false };
  }
  if (q.type === "choice") {
    const s = String(raw).trim();
    const opt = q.options?.find((o) => o.value === s || Object.values(o.label).some((l) => l.toLowerCase() === s.toLowerCase()));
    return opt ? { ok: true, value: opt.value } : { ok: false };
  }
  if (q.type === "money" || q.type === "number" || q.type === "percent") {
    const n = typeof raw === "number" ? raw : parseNumber(String(raw));
    if (n === null || n < 0) return { ok: false };
    if (q.type === "percent" && n > 100) return { ok: false };
    if (n === 0 && !q.allowZero && q.type !== "percent") return { ok: false };
    return { ok: true, value: n };
  }
  if (q.type === "date") {
    const s = String(raw).trim();
    return /^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(s) ? { ok: true, value: s } : { ok: false };
  }
  const s = String(raw).trim();
  if (!s || s.length > 500) return { ok: false };
  return { ok: true, value: s };
}
