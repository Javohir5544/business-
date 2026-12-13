import "server-only";
import { Prisma, type BusinessProject, type TelegramAccount } from "@prisma/client";
import { db } from "../server/db";
import { env, features } from "../server/env";
import { log } from "../server/logger";
import { rateLimit } from "../server/rate-limit";
import { HttpError } from "../server/errors";
import { enqueue } from "../server/jobs";
import { analyse, answerQuestion, createProject, questionnaireState, recalculate } from "../server/projects";
import { feasibility } from "../finance/verdict";
import { MONEY_LABELS, moneySummary } from "../finance/summary";
import { fmtMoney, fmtNum, fmtPct } from "../format";
import { LOCALE_LABEL, UI, isLocale, tr, type Locale } from "../i18n";
import type { Question } from "../questionnaire/questions";
import { VERDICT_LABEL } from "../report/labels";
import { answerCallback, esc, sendMessage, type Keyboard } from "./api";
import { issueToken, linkTelegramToUser } from "./link";

// ───────────────────────── types ─────────────────────────

interface TgUser { id: number; username?: string; first_name?: string; language_code?: string }
interface TgMessage { message_id: number; chat: { id: number; type: string }; from?: TgUser; text?: string }
interface TgCallback { id: string; from: TgUser; data?: string; message?: TgMessage }
export interface TgUpdate { update_id: number; message?: TgMessage; callback_query?: TgCallback }

interface BotState {
  locale?: Locale;
  step?: "menu" | "question";
  projectId?: string;
  questionKey?: string;
}

// ───────────────────────── texts ─────────────────────────

const T = {
  chooseLang: "Tilni tanlang · Выберите язык · Choose your language",
  intro: {
    uz: `👋 Men — <b>AI BUSINESS PLANNER</b>, sizning biznes-maslahatchingiz.

<b>Nima qilaman:</b> g‘oyangizni bosqichma-bosqich so‘rab, bozorni o‘rganaman, xarajat va daromadni hisoblayman, xavflarni baholayman va to‘liq biznes-reja (PDF) tayyorlayman.
<b>Bozor tadqiqoti:</b> rasmiy manbalar (stat.uz, soliq.uz, lex.uz, cbu.uz, Jahon banki) va haqiqiy e’lonlardan foydalanaman — har bir raqam manbasi va sanasi bilan.
<b>Hisob-kitoblar:</b> barcha raqamlar aniq formulalar bilan hisoblanadi, taxmin qilinmaydi.
<b>Natija:</b> qisqa xulosa shu yerda, to‘liq reja — PDF va veb-kabinetda.
<b>Nega manba muhim:</b> tasdiqlanmagan raqam noto‘g‘ri qarorga olib keladi. Ma’lumot topilmasa, uni NOMA’LUM deb belgilayman.`,
    ru: `👋 Я — <b>AI BUSINESS PLANNER</b>, ваш бизнес-консультант.

<b>Что я делаю:</b> пошагово расспрашиваю о вашей идее, исследую рынок, считаю расходы и выручку, оцениваю риски и готовлю полный бизнес-план (PDF).
<b>Исследование рынка:</b> официальные источники (stat.uz, soliq.uz, lex.uz, cbu.uz, Всемирный банк) и реальные объявления — каждая цифра с источником и датой.
<b>Расчёты:</b> все цифры считаются по явным формулам, без догадок.
<b>Результат:</b> краткая сводка здесь, полный план — в PDF и веб-кабинете.
<b>Почему важны источники:</b> непроверенная цифра ведёт к неверному решению. Если данных нет, я помечаю их как НЕИЗВЕСТНО.`,
    en: `👋 I am <b>AI BUSINESS PLANNER</b>, your business consultant.

<b>What I do:</b> I ask about your idea step by step, research the market, calculate costs and revenue, assess risks and prepare a complete business plan (PDF).
<b>Market research:</b> official sources (stat.uz, soliq.uz, lex.uz, cbu.uz, World Bank) and real listings — every number with its source and date.
<b>Calculations:</b> every figure comes from explicit formulas, never guesses.
<b>What you get:</b> a short summary here, the full plan as a PDF and in the web dashboard.
<b>Why sources matter:</b> an unverified number leads to wrong decisions. When data cannot be found, I mark it UNKNOWN.`,
  },
  menuTitle: { uz: "Asosiy menyu:", ru: "Главное меню:", en: "Main menu:" },
  noProjects: { uz: "Sizda hali loyiha yo‘q.", ru: "У вас пока нет проектов.", en: "You have no projects yet." },
  chooseProject: { uz: "Loyihani tanlang:", ru: "Выберите проект:", en: "Choose a project:" },
  questionnaireDone: {
    uz: "✅ Barcha savollar tugadi. Hisob-kitob va bozor tadqiqotini boshlayapman — natijalar tayyor bo‘lganda xabar beraman.",
    ru: "✅ Все вопросы заданы. Запускаю расчёты и исследование рынка — сообщу, когда будут результаты.",
    en: "✅ All questions answered. Starting calculations and market research — I will message you when results are ready.",
  },
  researchStarted: { uz: "🔎 Bozor tadqiqoti boshlandi. Bir necha daqiqa olishi mumkin.", ru: "🔎 Исследование рынка запущено. Это может занять несколько минут.", en: "🔎 Market research started. This can take a few minutes." },
  researchUnavailable: {
    uz: "ℹ️ AI-tadqiqot serverda sozlanmagan. Faqat rasmiy ochiq ma’lumotlar (Markaziy bank kurslari, Jahon banki) yuklanadi.",
    ru: "ℹ️ ИИ-исследование не настроено на сервере. Загружаются только официальные открытые данные (курсы ЦБ, Всемирный банк).",
    en: "ℹ️ AI research is not configured on this server. Only official open data (central bank rates, World Bank) will be loaded.",
  },
  pdfQueued: { uz: "📄 PDF tayyorlanmoqda, tez orada yuboraman.", ru: "📄 Готовлю PDF, скоро пришлю.", en: "📄 Preparing your PDF, I will send it shortly." },
  linked: { uz: "🔗 Telegram veb-hisobingizga ulandi. Endi loyihalar ikkala joyda sinxron.", ru: "🔗 Telegram привязан к веб-аккаунту. Проекты теперь синхронизированы.", en: "🔗 Telegram is now linked to your web account. Projects are synchronized." },
  linkFailed: { uz: "❌ Havola yaroqsiz yoki muddati o‘tgan. Veb-saytda yangisini yarating.", ru: "❌ Ссылка недействительна или устарела. Создайте новую на сайте.", en: "❌ The link is invalid or expired. Create a new one on the website." },
  webLogin: {
    uz: "Bir martalik kirish havolasi (10 daqiqa amal qiladi). Uni hech kimga bermang:",
    ru: "Одноразовая ссылка для входа (действует 10 минут). Никому её не передавайте:",
    en: "One-time sign-in link (valid for 10 minutes). Do not share it:",
  },
  help: {
    uz: "Savollarga javob bering; bilmasangiz «O‘tkazib yuborish»ni bosing — bu ma’lumot NOMA’LUM bo‘lib qoladi va hech qachon o‘ylab topilmaydi. /menu — asosiy menyu, /start — boshidan.",
    ru: "Отвечайте на вопросы; если не знаете — нажмите «Пропустить»: данные останутся НЕИЗВЕСТНЫМИ и не будут выдуманы. /menu — главное меню, /start — сначала.",
    en: "Answer the questions; if you do not know, press “Skip” — the value stays UNKNOWN and is never invented. /menu — main menu, /start — start over.",
  },
  error: { uz: "Xatolik yuz berdi. Qayta urinib ko‘ring.", ru: "Произошла ошибка. Попробуйте ещё раз.", en: "Something went wrong. Please try again." },
  rateLimited: { uz: "Juda ko‘p so‘rov. Bir daqiqadan so‘ng urinib ko‘ring.", ru: "Слишком много запросов. Попробуйте через минуту.", en: "Too many requests. Please try again in a minute." },
  required: { uz: "Bu savol majburiy:", ru: "Это обязательный вопрос:", en: "This question is required:" },
  compareTitle: { uz: "📊 G‘oyalarni solishtirish", ru: "📊 Сравнение идей", en: "📊 Comparing business ideas" },
  settingsTitle: { uz: "Tilni o‘zgartirish:", ru: "Сменить язык:", en: "Change language:" },
};

const FORM_OFFER = {
  uz: "Tezroq usul: barcha savollarni bitta formada to‘ldiring (majburiylari * bilan belgilangan). Yoki shu yerda birma-bir javob bering.",
  ru: "Быстрее: заполните все вопросы в одной форме (обязательные отмечены *). Или отвечайте здесь по одному.",
  en: "Faster: fill in all questions in one form (required ones are marked *). Or answer them here one by one.",
};
const FORM_BUTTON = { uz: "Bitta formada to‘ldirish", ru: "Заполнить одной формой", en: "Fill in one form" };

// ───────────────────────── entry point ─────────────────────────

/** Process one update exactly once. Returns false when the update was a duplicate. */
export async function handleUpdate(update: TgUpdate): Promise<boolean> {
  try {
    await db.telegramUpdate.create({ data: { updateId: BigInt(update.update_id) } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false; // duplicate delivery
    throw err;
  }
  try {
    if (update.message?.from && update.message.chat.type === "private") await onMessage(update.message);
    else if (update.callback_query) await onCallback(update.callback_query);
    await db.telegramUpdate.update({ where: { updateId: BigInt(update.update_id) }, data: { processedAt: new Date() } });
  } catch (err) {
    log.error("telegram_update_failed", { err, updateId: update.update_id });
    await db.telegramUpdate.update({ where: { updateId: BigInt(update.update_id) }, data: { error: String(err instanceof Error ? err.message : err).slice(0, 1000) } });
    const chat = update.message?.chat.id ?? update.callback_query?.message?.chat.id;
    if (chat) await sendMessage(chat, tr(T.error, "en")).catch(() => undefined);
  }
  return true;
}

async function account(from: TgUser, chatId: number) {
  const tid = BigInt(from.id);
  const existing = await db.telegramAccount.findUnique({ where: { telegramUserId: tid }, include: { user: true } });
  if (existing) {
    if (existing.chatId !== BigInt(chatId)) await db.telegramAccount.update({ where: { id: existing.id }, data: { chatId: BigInt(chatId) } });
    return existing;
  }
  // First contact: a bot-only user, linkable to a web account later.
  const user = await db.user.create({ data: { name: from.first_name ?? from.username ?? null, telegram: { create: { telegramUserId: tid, chatId: BigInt(chatId), username: from.username, firstName: from.first_name } } }, include: { telegram: { include: { user: true } } } });
  return user.telegram!;
}

const stateOf = (a: TelegramAccount) => (a.state ?? {}) as BotState;
async function setState(a: TelegramAccount, patch: BotState) {
  const next = { ...stateOf(a), ...patch };
  await db.telegramAccount.update({ where: { id: a.id }, data: { state: next as Prisma.InputJsonValue } });
  a.state = next as Prisma.JsonValue;
}

// ───────────────────────── handlers ─────────────────────────

async function onMessage(m: TgMessage) {
  const from = m.from!;
  if (!(await rateLimit(`tg:${from.id}`, 40, 60))) return void (await sendMessage(m.chat.id, tr(T.rateLimited, "en")));
  const acc = await account(from, m.chat.id);
  const st = stateOf(acc);
  const L = st.locale ?? "uz";
  const text = (m.text ?? "").trim();

  if (text.startsWith("/start")) {
    const payload = text.split(/\s+/)[1];
    if (payload?.startsWith("link_")) {
      try {
        const { user } = await linkTelegramToUser(payload.slice(5), { telegramUserId: BigInt(from.id), chatId: BigInt(m.chat.id), username: from.username, firstName: from.first_name });
        const fresh = await db.telegramAccount.findUniqueOrThrow({ where: { telegramUserId: BigInt(from.id) } });
        await setState(fresh, { locale: user.locale, step: "menu" });
        await sendMessage(m.chat.id, tr(T.linked, user.locale));
        return showMenu(m.chat.id, user.locale);
      } catch (err) {
        if (err instanceof HttpError) return void (await sendMessage(m.chat.id, tr(T.linkFailed, L)));
        throw err;
      }
    }
    await setState(acc, { step: "menu", questionKey: undefined });
    return sendMessage(m.chat.id, T.chooseLang, [[{ text: LOCALE_LABEL.uz, callback_data: "lang:uz" }], [{ text: LOCALE_LABEL.ru, callback_data: "lang:ru" }], [{ text: LOCALE_LABEL.en, callback_data: "lang:en" }]]);
  }
  if (!st.locale) return sendMessage(m.chat.id, T.chooseLang, [[{ text: LOCALE_LABEL.uz, callback_data: "lang:uz" }], [{ text: LOCALE_LABEL.ru, callback_data: "lang:ru" }], [{ text: LOCALE_LABEL.en, callback_data: "lang:en" }]]);
  if (text === "/menu") return showMenu(m.chat.id, L);
  if (text === "/help") return sendMessage(m.chat.id, tr(T.help, L));
  const command = COMMANDS[text.split(/[\s@]/)[0]];
  if (command) return runAction(acc, m.chat.id, command);

  if (st.step === "question" && st.projectId && st.questionKey) return submitAnswer(acc, m.chat.id, { value: text });
  return showMenu(m.chat.id, L);
}

async function onCallback(cb: TgCallback) {
  const chatId = cb.message?.chat.id;
  if (!chatId || !cb.data) return answerCallback(cb.id);
  if (!(await rateLimit(`tg:${cb.from.id}`, 40, 60))) return answerCallback(cb.id, tr(T.rateLimited, "en"));
  await answerCallback(cb.id);
  const acc = await account(cb.from, chatId);
  return runAction(acc, chatId, cb.data);
}

/** Slash commands registered by scripts/set-webhook.ts, mapped to menu actions. */
const COMMANDS: Record<string, string> = { "/new": "new", "/plans": "list:open", "/continue": "continue", "/compare": "compare", "/web": "web", "/settings": "settings" };

async function runAction(acc: Awaited<ReturnType<typeof account>>, chatId: number, data: string) {
  const st = stateOf(acc);
  const [cmd, arg, arg2] = data.split(":");
  const L = st.locale ?? "uz";

  switch (cmd) {
    case "lang": {
      if (!isLocale(arg)) return;
      await setState(acc, { locale: arg, step: "menu" });
      await db.user.update({ where: { id: acc.userId }, data: { locale: arg } });
      await sendMessage(chatId, tr(T.intro, arg));
      return showMenu(chatId, arg);
    }
    case "menu":
      await setState(acc, { step: "menu" });
      return showMenu(chatId, L);
    case "new": {
      const project = await createProject(acc.userId, { locale: L, channel: "TELEGRAM" });
      await setState(acc, { step: "question", projectId: project.id });
      // Fastest way: the whole questionnaire as one web form, signed in with a one-time link.
      const token = await issueToken(acc.userId, "login");
      await sendMessage(chatId, tr(FORM_OFFER, L), [[{ text: `📝 ${tr(FORM_BUTTON, L)}`, url: `${env.appUrl}/auth/telegram?token=${token}&next=${encodeURIComponent(`/app/projects/${project.id}?section=info`)}` }]]);
      await sendMessage(chatId, `ℹ️ ${tr(UI.capitalHint, L)}`);
      return askNext(acc, chatId, project);
    }
    case "a": // answer via button: a:<value>  (choice / yes / no / skip / zero)
      if (st.step !== "question") return showMenu(chatId, L);
      if (arg === "__skip") return submitAnswer(acc, chatId, { skip: true });
      if (arg === "__zero") return submitAnswer(acc, chatId, { zero: true });
      return submitAnswer(acc, chatId, { value: arg === "__yes" ? true : arg === "__no" ? false : arg });
    case "list":
      return listProjects(acc, chatId, arg ?? "open");
    case "continue": {
      const p = await db.businessProject.findFirst({ where: { userId: acc.userId, archivedAt: null, status: "COLLECTING" }, orderBy: { updatedAt: "desc" } });
      if (!p) return listProjects(acc, chatId, "open");
      await setState(acc, { step: "question", projectId: p.id });
      return askNext(acc, chatId, p);
    }
    case "open":
    case "research":
    case "fin":
    case "pdf":
    case "resume": {
      const p = await db.businessProject.findFirst({ where: { id: arg, userId: acc.userId, archivedAt: null } });
      if (!p) return sendMessage(chatId, tr(T.noProjects, L));
      if (cmd === "open") return projectCard(chatId, p, L);
      if (cmd === "research") return startResearch(acc, chatId, p, L);
      if (cmd === "fin") return sendSummary(chatId, p);
      if (cmd === "pdf") {
        await enqueue("report", { projectId: p.id, telegramChatId: String(chatId) }, { userId: acc.userId, projectId: p.id });
        return sendMessage(chatId, tr(T.pdfQueued, L));
      }
      await setState(acc, { step: "question", projectId: p.id });
      return askNext(acc, chatId, p);
    }
    case "compare":
      return compare(acc, chatId, L);
    case "web": {
      const token = await issueToken(acc.userId, "login");
      return sendMessage(chatId, tr(T.webLogin, L), [[{ text: tr(UI.openWeb, L), url: `${env.appUrl}/auth/telegram?token=${token}` }]]);
    }
    case "settings":
      return sendMessage(chatId, tr(T.settingsTitle, L), [[{ text: LOCALE_LABEL.uz, callback_data: "lang:uz" }, { text: LOCALE_LABEL.ru, callback_data: "lang:ru" }, { text: LOCALE_LABEL.en, callback_data: "lang:en" }], [{ text: `⬅️ ${tr(UI.back, L)}`, callback_data: "menu" }]]);
    case "help":
      return sendMessage(chatId, tr(T.help, L), [[{ text: `⬅️ ${tr(UI.back, L)}`, callback_data: "menu" }]]);
    default:
      void arg2;
      return showMenu(chatId, L);
  }
}

// ───────────────────────── views ─────────────────────────

function showMenu(chatId: number, L: Locale) {
  const kb: Keyboard = [
    [{ text: `➕ ${tr(UI.createPlan, L)}`, callback_data: "new" }],
    [{ text: `📁 ${tr(UI.myPlans, L)}`, callback_data: "list:open" }, { text: `▶️ ${tr(UI.continueProject, L)}`, callback_data: "continue" }],
    [{ text: `🔎 ${tr(UI.marketResearch, L)}`, callback_data: "list:research" }, { text: `📈 ${tr(UI.financialAnalysis, L)}`, callback_data: "list:fin" }],
    [{ text: `📊 ${tr(UI.compareIdeas, L)}`, callback_data: "compare" }, { text: `📄 ${tr(UI.exportPdf, L)}`, callback_data: "list:pdf" }],
    [{ text: `🌐 ${tr(UI.openWeb, L)}`, callback_data: "web" }],
    [{ text: `⚙️ ${tr(UI.settings, L)}`, callback_data: "settings" }, { text: `❓ ${tr(UI.help, L)}`, callback_data: "help" }],
  ];
  return sendMessage(chatId, tr(T.menuTitle, L), kb);
}

async function listProjects(acc: TelegramAccount, chatId: number, action: string) {
  const L = stateOf(acc).locale ?? "uz";
  const ps = await db.businessProject.findMany({ where: { userId: acc.userId, archivedAt: null }, orderBy: { updatedAt: "desc" }, take: 10 });
  if (!ps.length) return sendMessage(chatId, tr(T.noProjects, L), [[{ text: `➕ ${tr(UI.createPlan, L)}`, callback_data: "new" }]]);
  const cmd = ["open", "research", "fin", "pdf"].includes(action) ? action : "open";
  return sendMessage(chatId, tr(T.chooseProject, L), [...ps.map((p) => [{ text: `${p.name} · ${p.city ?? ""}`.slice(0, 60), callback_data: `${cmd}:${p.id}` }]), [{ text: `⬅️ ${tr(UI.back, L)}`, callback_data: "menu" }]]);
}

function projectCard(chatId: number, p: BusinessProject, L: Locale) {
  return sendMessage(chatId, `<b>${esc(p.name)}</b>\n${esc([p.district, p.city, p.country].filter(Boolean).join(", "))}\nv${p.version} · ${p.status}`, [
    [{ text: `▶️ ${tr(UI.continueProject, L)}`, callback_data: `resume:${p.id}` }],
    [{ text: `📈 ${tr(UI.financialAnalysis, L)}`, callback_data: `fin:${p.id}` }, { text: `🔎 ${tr(UI.marketResearch, L)}`, callback_data: `research:${p.id}` }],
    [{ text: `📄 ${tr(UI.exportPdf, L)}`, callback_data: `pdf:${p.id}` }],
    [{ text: `🌐 ${tr(UI.openWeb, L)}`, url: `${env.appUrl}/app/projects/${p.id}` }],
    [{ text: `⬅️ ${tr(UI.back, L)}`, callback_data: "menu" }],
  ]);
}

function questionKeyboard(q: Question, L: Locale): Keyboard {
  const rows: Keyboard = [];
  if (q.type === "yesno") {
    rows.push([{ text: tr(UI.yes, L), callback_data: "a:__yes" }, { text: tr(UI.no, L), callback_data: "a:__no" }]);
  } else if (q.options) {
    // Two buttons per row; long lists (regions, districts) stay readable.
    for (let i = 0; i < q.options.length; i += 2) rows.push(q.options.slice(i, i + 2).map((o) => ({ text: tr(o.label, L), callback_data: `a:${o.value}` })));
  }
  const tail = [];
  if (q.allowZero && (q.type === "money" || q.type === "number" || q.type === "percent")) tail.push({ text: tr(UI.notApplicable, L), callback_data: "a:__zero" });
  if (!q.required) tail.push({ text: `⏭ ${tr(UI.skip, L)}`, callback_data: "a:__skip" });
  if (tail.length) rows.push(tail);
  rows.push([{ text: `🏠 /menu`, callback_data: "menu" }]);
  return rows;
}

function progressBar(pct: number) {
  const n = Math.round(pct / 10);
  return "▰".repeat(n) + "▱".repeat(10 - n) + ` ${pct}%`;
}

async function askNext(acc: TelegramAccount, chatId: number, project: BusinessProject) {
  const L = stateOf(acc).locale ?? project.locale;
  const s = await questionnaireState(project);
  if (!s.next) {
    await setState(acc, { step: "menu", questionKey: undefined });
    await sendMessage(chatId, tr(T.questionnaireDone, L));
    await recalculate(project);
    await startResearch(acc, chatId, project, L, true);
    return sendSummary(chatId, project);
  }
  await setState(acc, { questionKey: s.next.key });
  const q = s.next;
  const prog = `${tr(UI.progress, L)}: ${progressBar(s.progress.total)}`;
  const hint = q.hint ? `\n<i>${esc(tr(q.hint, L))}</i>` : "";
  return sendMessage(chatId, `${prog}\n\n<b>${esc(tr(q.prompt, L))}</b>${hint}`, questionKeyboard(q, L));
}

async function submitAnswer(acc: TelegramAccount, chatId: number, action: { value: unknown } | { skip: true } | { zero: true }) {
  const st = stateOf(acc);
  const L = st.locale ?? "uz";
  const project = await db.businessProject.findFirst({ where: { id: st.projectId, userId: acc.userId } });
  if (!project || !st.questionKey) return showMenu(chatId, L);
  try {
    await answerQuestion(project, st.questionKey, action, "TELEGRAM");
    await logMessage(acc, project.id, st.questionKey, "value" in action ? String(action.value) : "skip" in action ? "[skip]" : "0");
  } catch (err) {
    if (err instanceof HttpError) {
      const s = await questionnaireState(project);
      const q = s.questions.find((x) => x.key === st.questionKey);
      if (err.code === "required_question" && q?.why) return sendMessage(chatId, `${tr(T.required, L)} ${esc(tr(q.why, L))}`);
      if (q && (q.type === "choice" || q.type === "yesno")) return sendMessage(chatId, tr(UI.invalidChoice, L), questionKeyboard(q, L));
      if (q && ["money", "number", "percent"].includes(q.type)) return sendMessage(chatId, tr(UI.invalidNumber, L));
      return sendMessage(chatId, tr(T.error, L));
    }
    throw err;
  }
  if (st.questionKey === "category") {
    const fresh = await db.businessProject.findUniqueOrThrow({ where: { id: project.id } });
    return askNext(acc, chatId, fresh);
  }
  if (st.questionKey === "category_description" && features.ai())
    await enqueue("adaptive_questions", { projectId: project.id }, { userId: acc.userId, projectId: project.id });
  return askNext(acc, chatId, await db.businessProject.findUniqueOrThrow({ where: { id: project.id } }));
}

async function logMessage(acc: TelegramAccount, projectId: string, key: string, content: string) {
  let s = await db.conversationSession.findFirst({ where: { userId: acc.userId, projectId, channel: "TELEGRAM", active: true } });
  if (!s) s = await db.conversationSession.create({ data: { userId: acc.userId, projectId, channel: "TELEGRAM", locale: stateOf(acc).locale ?? "uz" } });
  await db.conversationMessage.create({ data: { sessionId: s.id, role: "user", content: content.slice(0, 2000), questionKey: key } });
}

async function startResearch(acc: TelegramAccount, chatId: number, p: BusinessProject, L: Locale, silent = false) {
  const topics = features.ai() ? ["official", "market", "costs", "legal", ...(await ownsNot(p.id) ? ["rental"] : [])] : ["official"];
  for (const topic of topics) await enqueue("research", { projectId: p.id, topic, telegramChatId: String(chatId), notify: topic === topics[topics.length - 1] }, { userId: acc.userId, projectId: p.id });
  if (features.ai()) await enqueue("narrative", { projectId: p.id }, { userId: acc.userId, projectId: p.id, runAt: new Date(Date.now() + 5_000) });
  if (!silent || !features.ai()) await sendMessage(chatId, tr(features.ai() ? T.researchStarted : T.researchUnavailable, L));
  else await sendMessage(chatId, tr(T.researchStarted, L));
}

async function ownsNot(projectId: string) {
  const r = await db.businessInformation.findUnique({ where: { projectId_key: { projectId, key: "owns_property" } } });
  return r?.value === false;
}

/** Text summary with unicode bar charts (full vector charts are in the PDF). */
export async function sendSummary(chatId: number | string, project: BusinessProject) {
  const L = project.locale;
  const a = await analyse(project);
  const r = a.result;
  const cur = project.currency;
  const v = feasibility(r, a.extraMissing.length, a.fundingGap);
  const maxBar = Math.max(1, ...r.months.map((m) => Math.max(m.revenue, m.cogs + m.operatingExpenses)));
  const bar = (x: number) => "█".repeat(Math.max(0, Math.round((x / maxBar) * 12))).padEnd(12, "·");
  const chart = r.months.filter((_, i) => i % 3 === 0 || i === 11).map((m) => `${m.period.padEnd(3)} ${bar(m.revenue)} ${fmtNum(m.revenue, true)}\n    ${bar(m.cogs + m.operatingExpenses)} ${fmtNum(m.cogs + m.operatingExpenses, true)}`).join("\n");
  const missing = [...r.completeness.missing, ...a.extraMissing];
  const m = moneySummary(r);
  const M = MONEY_LABELS;
  const money = (v: number | null) => (v === null ? "—" : `${fmtMoney(v, cur)}${v < 0 ? ` (${tr(M.loss, L)})` : ""}`);
  const lines = [
    `<b>${esc(project.name)}</b> — ${tr(UI.financialAnalysis, L)}`,
    "",
    `💵 <b>${tr(M.totalNeeded, L)}: ${m.noStartupCosts && m.cashReserve === 0 ? "—" : fmtMoney(m.totalNeeded, cur)}</b>`,
    `   • ${tr(M.startup, L)}: ${fmtMoney(m.startup, cur)}`,
    ...(m.cashReserve > 0 ? [`   • ${tr(M.reserve, L)}: ${fmtMoney(m.cashReserve, cur)}`] : []),
    "",
    `✅ <b>${tr(M.monthlySteady, L)}: ${money(m.monthlyProfitSteady)}</b>`,
    `   • ${tr(M.monthlyY1, L)}: ${money(m.monthlyProfitY1)}`,
    `   • ${tr(M.yearY1, L)}: ${money(m.yearlyProfitY1)}`,
    ...(m.yearlyProfitY2 !== null ? [`   • ${tr(M.yearY2, L)}: ${money(m.yearlyProfitY2)}`] : []),
    `⏱ ${tr(M.payback, L)}: ${m.noStartupCosts ? "—" : m.paybackMonths === null ? tr(M.notRecovered, L) : `${fmtNum(m.paybackMonths, false, 1)} ${tr(M.months, L)}`}`,
    ...(m.incomplete || m.beforeTax || m.noStartupCosts ? [`ℹ️ ${[m.noStartupCosts && tr(M.noStartup, L), m.incomplete && tr(M.incomplete, L), m.beforeTax && tr(M.beforeTax, L)].filter(Boolean).join(" ")}`] : []),
    ...(a.fundingGap ? [`⚠️ Funding gap: ${fmtMoney(a.fundingGap, cur)}`] : []),
    "",
    `<b>${tr(VERDICT_LABEL[v.verdict], L)}</b>`,
    ...v.reasons.map((x) => `• ${esc(x)}`),
    "",
    `<pre>Revenue ▸ top, expenses ▸ bottom (${cur})\n${chart}</pre>`,
    ...(missing.length ? ["", `❓ ${tr(UI.unknown, L)}: ${esc(missing.map((m) => m.label).join(", "))}`] : []),
  ];
  return sendMessage(chatId, lines.join("\n"), [
    [{ text: `📄 ${tr(UI.exportPdf, L)}`, callback_data: `pdf:${project.id}` }, { text: `🌐 ${tr(UI.openWeb, L)}`, url: `${env.appUrl}/app/projects/${project.id}` }],
    [{ text: `🏠 /menu`, callback_data: "menu" }],
  ]);
}

async function compare(acc: TelegramAccount, chatId: number, L: Locale) {
  const ps = await db.businessProject.findMany({ where: { userId: acc.userId, archivedAt: null }, orderBy: { updatedAt: "desc" }, take: 6 });
  if (!ps.length) return sendMessage(chatId, tr(T.noProjects, L));
  const rows: string[] = [];
  for (const p of ps) {
    const a = await analyse(p);
    const v = feasibility(a.result, a.extraMissing.length, a.fundingGap);
    rows.push(`<b>${esc(p.name)}</b>\n  invest ${fmtMoney(a.result.startup.total, p.currency)} · net Y1 ${fmtMoney(a.result.year1.netProfit, p.currency)}\n  payback ${a.result.payback.recovered ? `${fmtNum(a.result.payback.months!, false, 1)} m` : "✗"} · ${tr(VERDICT_LABEL[v.verdict], L)}`);
  }
  return sendMessage(chatId, `${tr(T.compareTitle, L)}\n\n${rows.join("\n\n")}`, [[{ text: `⬅️ ${tr(UI.back, L)}`, callback_data: "menu" }]]);
}
