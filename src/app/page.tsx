import { ArrowRight, BadgeCheck, Building2, Calculator, FileText, Landmark, LineChart, MessageCircle, Search, ShieldCheck, Sparkles, Store } from "lucide-react";
import { Logo, ButtonLink, Card, StatusChip } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { LangSwitch } from "@/components/lang-switch";
import { getLocale } from "@/lib/server/locale";
import { getSessionUser } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { STATUS_LABEL, tr, type L } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";
import { SECTION_TITLES } from "@/lib/report/labels";
import { calculate, runScenarios, type FinanceModelInput } from "@/lib/finance/engine";
import { fmtNum, fmtPct } from "@/lib/format";
import { PreviewChart } from "./preview-chart";

/** Sample inputs for the illustrative preview — clearly labelled as an example on the page. */
const SAMPLE: FinanceModelInput = {
  currency: "UZS",
  startup: [
    { key: "e", label: "Equipment", amount: 180_000_000, depreciationYears: 5 },
    { key: "r", label: "Renovation", amount: 90_000_000, depreciationYears: 5 },
    { key: "w", label: "Working capital", amount: 40_000_000 },
  ],
  monthlyFixed: [
    { key: "rent", label: "Rent", amount: 14_000_000 },
    { key: "u", label: "Utilities", amount: 3_000_000 },
    { key: "m", label: "Marketing", amount: 4_000_000 },
  ],
  payroll: { monthlyGross: 24_000_000, employerContributionRate: 0.12 },
  products: [{ name: "Average ticket", price: 32_000, unitCost: 10_500, monthlyVolume: 3_600 }],
  operatingDaysPerMonth: 30,
  tax: { regime: "turnover", rate: 0.04 },
  growth: { rampUpMonths: 4, rampUpStartShare: 0.55, monthlyGrowth: 0.01, annualGrowth: 0.08, fixedCostInflation: 0.08, priceInflation: 0.06 },
};

const T: Record<string, L> = {
  s1: { uz: "Savollarga javob bering", ru: "Ответьте на вопросы", en: "Answer guided questions" },
  s1b: { uz: "Kategoriyangizga moslashgan savollar — vebda yoki Telegramda, bittadan.", ru: "Вопросы под вашу категорию — на сайте или в Telegram, по одному.", en: "Questions tailored to your category — on the web or in Telegram, one at a time." },
  s2: { uz: "Bozor o‘rganiladi", ru: "Исследуем рынок", en: "We research the market" },
  s2b: { uz: "Rasmiy statistika, soliq va qonunchilik, haqiqiy ijara e’lonlari va raqobatchilar — manbasi bilan.", ru: "Официальная статистика, налоги и законы, реальные объявления об аренде и конкуренты — со ссылками.", en: "Official statistics, tax and law, real rental listings and competitors — each with its link." },
  s3: { uz: "Raqamlar hisoblanadi", ru: "Считаем цифры", en: "Numbers are calculated" },
  s3b: { uz: "Deterministik dvigatel: P&L, pul oqimi, zararsizlik, qoplanish, 3 ssenariy.", ru: "Детерминированный движок: P&L, денежный поток, безубыточность, окупаемость, 3 сценария.", en: "A deterministic engine: P&L, cash flow, break-even, payback and three scenarios." },
  s4: { uz: "Reja tayyor", ru: "План готов", en: "Your plan is ready" },
  s4b: { uz: "25 bo‘limli professional PDF, veb-hisobot va tuzilgan ma’lumotlar.", ru: "Профессиональный PDF из 25 разделов, веб-отчёт и структурированные данные.", en: "A 25-section professional PDF, a web report and structured data." },
  c1: { uz: "Haqiqiy manbalar", ru: "Реальные источники", en: "Real sources" },
  c1b: { uz: "stat.uz, soliq.uz, lex.uz, cbu.uz, my.gov.uz, license.gov.uz va Jahon banki. Har bir raqam — havola, sana, qamrov.", ru: "stat.uz, soliq.uz, lex.uz, cbu.uz, my.gov.uz, license.gov.uz и Всемирный банк. Каждая цифра — ссылка, дата, охват.", en: "stat.uz, soliq.uz, lex.uz, cbu.uz, my.gov.uz, license.gov.uz and the World Bank. Every number has a link, date and coverage." },
  c2: { uz: "Shaffof hisob-kitob", ru: "Прозрачные расчёты", en: "Transparent calculations" },
  c2b: { uz: "AI hech qachon yakuniy raqamni hisoblamaydi. Formulalar ochiq va testlangan.", ru: "ИИ никогда не считает итоговые цифры. Формулы открыты и протестированы.", en: "The AI never computes final figures. Formulas are explicit and tested." },
  c3: { uz: "Ijara tadqiqoti", ru: "Исследование аренды", en: "Rental research" },
  c3b: { uz: "Joy sizniki bo‘lsa — ijara hisoblanmaydi. Aks holda haqiqiy e’lonlar, m² narxi va sana.", ru: "Своё помещение — аренда не считается. Иначе — реальные объявления, цена за м² и дата.", en: "Own the premises — no rent. Otherwise real listings, price per m² and dates." },
  c4: { uz: "Veb + Telegram, bitta tizim", ru: "Сайт + Telegram, одна система", en: "Web + Telegram, one system" },
  c4b: { uz: "Telegramda boshlang, vebda davom eting — bitta baza, bitta hisob dvigateli.", ru: "Начните в Telegram, продолжите на сайте — одна база, один движок расчётов.", en: "Start in Telegram, continue on the web — one database, one calculation engine." },
  c5: { uz: "Xavf va huquqiy tahlil", ru: "Риски и право", en: "Risk & legal analysis" },
  c5b: { uz: "Ehtimollik, ta’sir, ogohlantiruvchi belgilar va choralar; rasmiy aktlar va kuchga kirish sanalari.", ru: "Вероятность, влияние, сигналы и меры; официальные акты и даты вступления в силу.", en: "Probability, impact, warning signs and mitigation; official acts with effective dates." },
  c6: { uz: "Versiyalar va eksport", ru: "Версии и экспорт", en: "Versions & export" },
  c6b: { uz: "Har bir o‘zgarish versiyalanadi. PDF, JSON va CSV eksport.", ru: "Каждое изменение версионируется. Экспорт PDF, JSON и CSV.", en: "Every change is versioned. Export to PDF, JSON and CSV." },
  preview: { uz: "Moliyaviy tahlil namunasi", ru: "Пример финансового анализа", en: "Financial analysis preview" },
  previewNote: {
    uz: "Namuna: qahvaxona uchun shartli kirish ma’lumotlari. Raqamlar haqiqiy dvigatel tomonidan hisoblangan, ammo bozor ma’lumoti emas.",
    ru: "Пример: условные входные данные кофейни. Цифры посчитаны настоящим движком, но это не рыночные данные.",
    en: "Example: sample inputs for a coffee shop. Figures are computed by the real engine, but they are not market data.",
  },
  evidence: { uz: "Har bir raqamning dalil darajasi", ru: "Уровень доказательности каждой цифры", en: "Every number carries its evidence level" },
  evidenceB: {
    uz: "Taxmin hech qachon fakt sifatida ko‘rsatilmaydi. Manba tizimimiz tomonidan haqiqatda ochilmagan bo‘lsa, raqam rad etiladi.",
    ru: "Оценка никогда не выдаётся за факт. Если источник не был реально открыт нашей системой, цифра отклоняется.",
    en: "An estimate is never shown as a fact. If our system did not actually retrieve a source, the number is rejected.",
  },
  plansB: { uz: "Har bir reja quyidagi bo‘limlarni o‘z ichiga oladi:", ru: "Каждый план включает разделы:", en: "Every plan contains these sections:" },
  free: { uz: "Beta davrida bepul", ru: "Бесплатно в бета-версии", en: "Free during beta" },
  freeB: { uz: "Cheksiz rejalar, tadqiqot va PDF.", ru: "Неограниченные планы, исследования и PDF.", en: "Unlimited plans, research and PDF exports." },
  team: { uz: "Jamoa va konsalting", ru: "Команды и консалтинг", en: "Teams & consultancies" },
  teamB: { uz: "Bir nechta mijoz loyihalari, brendlangan hisobotlar — tez orada.", ru: "Несколько клиентских проектов, брендированные отчёты — скоро.", en: "Multiple client projects and branded reports — coming soon." },
  q1: { uz: "Raqamlar qayerdan olinadi?", ru: "Откуда берутся цифры?", en: "Where do the numbers come from?" },
  a1: { uz: "Sizning javoblaringizdan (FOYDALANUVCHI MA’LUMOTI), rasmiy manbalardan (TASDIQLANGAN FAKT) va haqiqiy e’lonlardan (BOZORDAGI TAKLIF). Topilmagani — NOMA’LUM.", ru: "Из ваших ответов (ДАННЫЕ ПОЛЬЗОВАТЕЛЯ), официальных источников (ПОДТВЕРЖДЁННЫЙ ФАКТ) и реальных объявлений (РЫНОЧНОЕ ПРЕДЛОЖЕНИЕ). Не найденное — НЕИЗВЕСТНО.", en: "From your answers (USER-PROVIDED), official sources (VERIFIED FACT) and real listings (OBSERVED MARKET OFFER). Anything not found is UNKNOWN." },
  q2: { uz: "AI hisob-kitob qiladimi?", ru: "ИИ делает расчёты?", en: "Does the AI do the maths?" },
  a2: { uz: "Yo‘q. AI tadqiqot qiladi va matn yozadi; barcha hisob-kitoblar testlangan deterministik modulda.", ru: "Нет. ИИ исследует и пишет текст; все расчёты — в протестированном детерминированном модуле.", en: "No. The AI researches and writes prose; all maths runs in a tested deterministic module." },
  q3: { uz: "Telegram va veb sinxronmi?", ru: "Telegram и сайт синхронизированы?", en: "Are Telegram and the web in sync?" },
  a3: { uz: "Ha. Ikkalasi bitta backend va bazadan foydalanadi. Hisoblarni bir martalik xavfsiz havola bilan bog‘laysiz.", ru: "Да. Оба используют один бэкенд и базу. Аккаунты связываются одноразовой защищённой ссылкой.", en: "Yes. Both use one backend and database. Accounts are linked with a secure one-time link." },
  q4: { uz: "Huquqiy ma’lumot yuridik maslahatmi?", ru: "Правовая информация — это юридическая консультация?", en: "Is the legal section legal advice?" },
  a4: { uz: "Yo‘q. Rasmiy manbalarga havolalar beriladi, lekin mutaxassis tekshiruvi tavsiya etiladi.", ru: "Нет. Даются ссылки на официальные источники, но рекомендуется проверка специалистом.", en: "No. We link official sources, but a qualified professional should verify them." },
};

export default async function Landing() {
  const [L, user] = [await getLocale(), await getSessionUser()];
  const r = calculate(SAMPLE);
  const sc = runScenarios(SAMPLE);
  const chart = r.months.map((m) => ({ period: m.period, revenue: Math.round(m.revenue), expenses: Math.round(m.cogs + m.operatingExpenses), cumulative: m.cumulativeCashPosition === null ? null : Math.round(m.cumulativeCashPosition) }));
  const tgUrl = env.telegramUsername ? `https://t.me/${env.telegramUsername}` : null;

  return (
    <div className="overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-ink-2 md:flex">
            <a href="#how" className="hover:text-ink">{tr(W.howItWorks, L)}</a>
            <a href="#capabilities" className="hover:text-ink">{tr(W.capabilities, L)}</a>
            <a href="#pricing" className="hover:text-ink">{tr(W.pricing, L)}</a>
            <a href="#faq" className="hover:text-ink">{tr(W.faq, L)}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LangSwitch locale={L} signedIn={!!user} />
            <ThemeToggle />
            {user ? (
              <ButtonLink href="/app" size="sm">{tr(W.dashboard, L)}</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">{tr(W.login, L)}</ButtonLink>
                <ButtonLink href="/register" size="sm">{tr(W.register, L)}</ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div className="rise">
            <div className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-brand">
              <Sparkles className="size-3.5" /> {tr(W.heroKicker, L)}
            </div>
            <h1 className="mt-6 font-display text-[44px] leading-[1.02] tracking-[-0.02em] sm:text-6xl lg:text-[68px]">{tr(W.heroTitle, L)}</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">{tr(W.heroSub, L)}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href={user ? "/app/new" : "/register"} size="lg">
                {tr(W.ctaStart, L)} <ArrowRight className="size-4" />
              </ButtonLink>
              {tgUrl && (
                <ButtonLink href={tgUrl} variant="outline" size="lg" target="_blank">
                  <MessageCircle className="size-4" /> {tr(W.ctaTelegram, L)}
                </ButtonLink>
              )}
            </div>
            <p className="mt-6 flex max-w-lg items-start gap-2 text-sm text-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" /> {tr(W.noFabrication, L)}
            </p>
          </div>

          <Card className="rise overflow-hidden [animation-delay:120ms]">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <div className="text-[13px] font-semibold">{tr(T.preview, L)}</div>
              <span className="rounded-md bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">EXAMPLE</span>
            </div>
            <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
              {[
                ["Revenue Y1", `${fmtNum(r.year1.revenue, true)}`],
                ["Net margin", fmtPct(r.year1.netMargin)],
                ["Payback", r.payback.recovered ? `${fmtNum(r.payback.months!, false, 1)} mo` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="px-4 py-3">
                  <div className="text-[11px] uppercase tracking-wider text-muted">{k}</div>
                  <div className="num mt-1 text-lg font-semibold">{v}</div>
                </div>
              ))}
            </div>
            <div className="h-56 px-2 pt-3">
              <PreviewChart data={chart} />
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-line p-4">
              {sc.map((s) => (
                <div key={s.kind} className="rounded-xl bg-surface-2 p-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">{s.kind}</div>
                  <div className="num mt-1 text-sm font-semibold">{fmtNum(s.year1NetProfit, true)}</div>
                </div>
              ))}
            </div>
            <p className="border-t border-line px-5 py-3 text-[12px] text-muted">{tr(T.previewNote, L)}</p>
          </Card>
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-20">
          <h2 className="font-display text-4xl tracking-tight">{tr(W.howItWorks, L)}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-4">
            {[
              [MessageCircle, T.s1, T.s1b],
              [Search, T.s2, T.s2b],
              [Calculator, T.s3, T.s3b],
              [FileText, T.s4, T.s4b],
            ].map(([Icon, t, b], i) => {
              const I = Icon as typeof Search;
              return (
                <div key={i} className="relative">
                  <div className="num text-[13px] text-muted">0{i + 1}</div>
                  <I className="mt-3 size-6 text-brand" />
                  <h3 className="mt-3 font-semibold">{tr(t as L, L)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{tr(b as L, L)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* capabilities */}
      <section id="capabilities" className="mx-auto max-w-7xl px-5 py-20">
        <h2 className="font-display text-4xl tracking-tight">{tr(W.capabilities, L)}</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [Landmark, T.c1, T.c1b],
            [Calculator, T.c2, T.c2b],
            [Building2, T.c3, T.c3b],
            [MessageCircle, T.c4, T.c4b],
            [ShieldCheck, T.c5, T.c5b],
            [LineChart, T.c6, T.c6b],
          ].map(([Icon, t, b], i) => {
            const I = Icon as typeof Search;
            return (
              <Card key={i} className="p-6 transition hover:-translate-y-0.5">
                <div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
                  <I className="size-5" />
                </div>
                <h3 className="mt-4 font-semibold">{tr(t as L, L)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{tr(b as L, L)}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* market research preview: evidence taxonomy */}
      <section className="border-y border-line bg-ink text-bg">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-4xl tracking-tight">{tr(T.evidence, L)}</h2>
            <p className="mt-4 max-w-md text-bg/70">{tr(T.evidenceB, L)}</p>
          </div>
          <div className="grid gap-3">
            {["VERIFIED_FACT", "USER_PROVIDED", "OBSERVED_MARKET_OFFER", "ESTIMATE", "UNKNOWN"].map((s) => (
              <div key={s} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                <StatusChip status={s} label={tr(STATUS_LABEL[s], L)} />
                <BadgeCheck className="size-4 text-bg/40" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* plan examples */}
      <section className="mx-auto max-w-7xl px-5 py-20">
        <h2 className="font-display text-4xl tracking-tight">{tr(W.examples, L)}</h2>
        <p className="mt-3 text-ink-2">{tr(T.plansB, L)}</p>
        <ol className="mt-8 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {SECTION_TITLES.map((s, i) => (
            <li key={i} className="flex gap-3 border-b border-line py-2">
              <span className="num w-6 text-muted">{String(i + 1).padStart(2, "0")}</span> {tr(s, L)}
            </li>
          ))}
        </ol>
      </section>

      {/* pricing */}
      <section id="pricing" className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-20 md:grid-cols-[1fr_1fr_1fr]">
          <h2 className="font-display text-4xl tracking-tight">{tr(W.pricing, L)}</h2>
          <Card className="p-6">
            <Store className="size-6 text-brand" />
            <h3 className="mt-3 text-lg font-semibold">{tr(T.free, L)}</h3>
            <p className="mt-2 text-sm text-ink-2">{tr(T.freeB, L)}</p>
            <ButtonLink href={user ? "/app/new" : "/register"} className="mt-6 w-full">{tr(W.ctaStart, L)}</ButtonLink>
          </Card>
          <Card className="p-6 opacity-80">
            <Building2 className="size-6 text-accent" />
            <h3 className="mt-3 text-lg font-semibold">{tr(T.team, L)}</h3>
            <p className="mt-2 text-sm text-ink-2">{tr(T.teamB, L)}</p>
          </Card>
        </div>
      </section>

      {/* faq */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
        <h2 className="font-display text-4xl tracking-tight">{tr(W.faq, L)}</h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {[["q1", "a1"], ["q2", "a2"], ["q3", "a3"], ["q4", "a4"]].map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
                {tr(T[q], L)} <span className="text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">{tr(T[a], L)}</p>
            </details>
          ))}
        </div>
        <div className="mt-12 flex justify-center">
          <ButtonLink href={user ? "/app/new" : "/register"} size="lg">
            {tr(W.ctaStart, L)} <ArrowRight className="size-4" />
          </ButtonLink>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center">
          <Logo />
          <p>© {new Date().getFullYear()} AI Business Planner · {tr(W.noFabrication, L)}</p>
        </div>
      </footer>
    </div>
  );
}
