export const LOCALES = ["uz", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type L = Record<Locale, string>;

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

export function tr(text: L | string, locale: Locale): string {
  return typeof text === "string" ? text : text[locale] ?? text.en;
}

export const LOCALE_LABEL: Record<Locale, string> = { uz: "🇺🇿 O‘zbekcha", ru: "🇷🇺 Русский", en: "🇬🇧 English" };

/** UI dictionary shared by the web app, the bot and the PDF. Keep keys flat. */
export const UI = {
  appName: { uz: "AI BUSINESS PLANNER", ru: "AI BUSINESS PLANNER", en: "AI BUSINESS PLANNER" },
  createPlan: { uz: "YANGI BIZNES-REJA YARATISH", ru: "СОЗДАТЬ НОВЫЙ БИЗНЕС-ПЛАН", en: "CREATE NEW BUSINESS PLAN" },
  myPlans: { uz: "Mening biznes-rejalarim", ru: "Мои бизнес-планы", en: "My business plans" },
  marketResearch: { uz: "Bozor tadqiqoti", ru: "Исследование рынка", en: "Market research" },
  financialAnalysis: { uz: "Moliyaviy tahlil", ru: "Финансовый анализ", en: "Financial analysis" },
  compareIdeas: { uz: "G‘oyalarni solishtirish", ru: "Сравнить идеи", en: "Compare business ideas" },
  continueProject: { uz: "Oldingi loyihani davom ettirish", ru: "Продолжить проект", en: "Continue previous project" },
  exportPdf: { uz: "PDF eksport", ru: "Экспорт PDF", en: "Export PDF" },
  openWeb: { uz: "Veb-kabinetni ochish", ru: "Открыть веб-кабинет", en: "Open web dashboard" },
  settings: { uz: "Sozlamalar", ru: "Настройки", en: "Settings" },
  help: { uz: "Yordam", ru: "Помощь", en: "Help" },
  skip: { uz: "O‘tkazib yuborish (noma’lum)", ru: "Пропустить (неизвестно)", en: "Skip (unknown)" },
  notApplicable: { uz: "0 / Kerak emas", ru: "0 / Не нужно", en: "0 / Not needed" },
  yes: { uz: "Ha", ru: "Да", en: "Yes" },
  no: { uz: "Yo‘q", ru: "Нет", en: "No" },
  back: { uz: "Orqaga", ru: "Назад", en: "Back" },
  invalidNumber: {
    uz: "Iltimos, raqam kiriting (masalan: 15000000 yoki 15 000 000).",
    ru: "Пожалуйста, введите число (например: 15000000 или 15 000 000).",
    en: "Please enter a number (e.g. 15000000 or 15 000 000).",
  },
  invalidChoice: { uz: "Iltimos, tugmalardan birini tanlang.", ru: "Пожалуйста, выберите один из вариантов.", en: "Please choose one of the options." },
  capitalHint: {
    uz: "Tartib uchun biznes nomini KATTA HARFLARDA yozing.",
    ru: "Для удобства напишите название бизнеса ЗАГЛАВНЫМИ БУКВАМИ.",
    en: "For better organization, please write your business name in CAPITAL LETTERS.",
  },
  progress: { uz: "Jarayon", ru: "Прогресс", en: "Progress" },
  pending: { uz: "Kutilmoqda", ru: "Ожидает", en: "Pending" },
  done: { uz: "Tayyor", ru: "Готово", en: "Done" },
  unknown: { uz: "NOMA’LUM", ru: "НЕИЗВЕСТНО", en: "UNKNOWN" },
} satisfies Record<string, L>;

export const STATUS_LABEL: Record<string, L> = {
  VERIFIED_FACT: { uz: "TASDIQLANGAN FAKT", ru: "ПОДТВЕРЖДЁННЫЙ ФАКТ", en: "VERIFIED FACT" },
  USER_PROVIDED: { uz: "FOYDALANUVCHI MA’LUMOTI", ru: "ДАННЫЕ ПОЛЬЗОВАТЕЛЯ", en: "USER-PROVIDED DATA" },
  OBSERVED_MARKET_OFFER: { uz: "BOZORDAGI TAKLIF", ru: "РЫНОЧНОЕ ПРЕДЛОЖЕНИЕ", en: "OBSERVED MARKET OFFER" },
  ESTIMATE: { uz: "TAXMIN", ru: "ОЦЕНКА", en: "ESTIMATE" },
  ASSUMPTION: { uz: "FARAZ", ru: "ДОПУЩЕНИЕ", en: "ASSUMPTION" },
  UNKNOWN: { uz: "NOMA’LUM", ru: "НЕИЗВЕСТНО", en: "UNKNOWN" },
};
