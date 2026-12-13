"use client";
import { useState } from "react";
import clsx from "clsx";
import { Check, Download, ExternalLink, FileText, Loader2, Plus, Search, Sparkles } from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import { STATUS_LABEL, UI, type L } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";
import { X } from "@/lib/ws-i18n";
import { SECTION_TITLES, VERDICT_LABEL } from "@/lib/report/labels";
import { fmtMoney, fmtNum, fmtPct } from "@/lib/format";
import { MONEY_LABELS, moneySummary } from "@/lib/finance/summary";
import { Button, Card, CardHeader, Stat, inputCls } from "@/components/ui";
import { CORE_QUESTIONS, REVENUE_QUESTIONS, questionsFor, type Question } from "@/lib/questionnaire/questions";
import { useWS, Status, type WS } from "./workspace";
import * as Ch from "./charts";

type Input = WS["inputs"][number];
const H = ({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) => (
  <div className="mb-1">
    <h2 className="font-display text-2xl tracking-tight">{children}</h2>
    {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
  </div>
);

function Table({ head, rows, right = [] }: { head: React.ReactNode[]; rows: React.ReactNode[][]; right?: number[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
      <table className="w-full min-w-[560px] text-[13px]">
        <thead>
          <tr className="border-b border-line bg-surface-2 text-left text-[11px] uppercase tracking-wider text-muted">
            {head.map((h, i) => (
              <th key={i} className={clsx("px-3 py-2.5 font-semibold", right.includes(i) && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 && (
            <tr>
              <td colSpan={head.length} className="px-3 py-6 text-center text-muted">—</td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-surface-2">
              {r.map((c, j) => (
                <td key={j} className={clsx("px-3 py-2 align-top", right.includes(j) && "num text-right")}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SrcLink = ({ url, label }: { url?: string | null; label?: string | null }) =>
  url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-[260px] items-center gap-1 truncate text-info hover:underline">
      <ExternalLink className="size-3 shrink-0" /> <span className="truncate">{label || new URL(url).hostname}</span>
    </a>
  ) : (
    <span className="text-muted">—</span>
  );

// ───────────────────────── editable inputs ─────────────────────────

function InputRow({ i }: { i: Input }) {
  const { data, mutate, busy, t } = useWS();
  const [v, setV] = useState(i.value === null ? "" : String(i.value));
  const dirty = v !== (i.value === null ? "" : String(i.value));
  const save = () => {
    if (!dirty) return;
    const n = v.trim() === "" ? null : Number(v.replace(/\s/g, "").replace(",", "."));
    if (n !== null && (!Number.isFinite(n) || n < 0)) return;
    mutate((version) => api(`/api/projects/${data.project.id}/inputs`, { method: "PUT", body: { key: i.key, value: n, version } }));
  };
  return (
    <tr className="hover:bg-surface-2">
      <td className="px-3 py-2">
        <div className="font-medium">{i.label}</div>
        {i.note && <div className="mt-0.5 max-w-md text-[11.5px] text-muted">{i.note}</div>}
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-1.5">
          <input
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            inputMode="decimal"
            placeholder={t(STATUS_LABEL.UNKNOWN)}
            disabled={busy}
            aria-label={i.label}
            className={clsx("num h-9 w-40 rounded-lg border bg-surface px-2.5 text-right text-[13px] outline-none focus:border-brand", dirty ? "border-accent" : "border-line-2", i.value === null && "placeholder:text-neg")}
          />
          <span className="w-14 text-[12px] text-muted">{i.unit ?? (i.group === "startup" || i.group === "monthly" || i.key.includes("gross") ? data.project.currency : "")}</span>
        </div>
      </td>
      <td className="px-3 py-2"><Status s={i.status} /></td>
      <td className="px-3 py-2 text-[12px]"><SrcLink url={i.source?.url} label={i.source?.publisher ?? i.source?.title} /></td>
    </tr>
  );
}

function InputTable({ filter, add }: { filter: (i: Input) => boolean; add?: "startup" | "monthly" }) {
  const { data, mutate, t } = useWS();
  const list = data.inputs.filter(filter);
  const [label, setLabel] = useState("");
  const addLine = () => {
    const slug = label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || `item_${Date.now().toString(36)}`;
    mutate((version) => api(`/api/projects/${data.project.id}/inputs`, { method: "PUT", body: { key: `${add}.custom.${slug}`, label: label.trim() || slug, value: null, group: add, version } })).then(() => setLabel(""));
  };
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
      <table className="w-full min-w-[640px] text-[13px]">
        <thead>
          <tr className="border-b border-line bg-surface-2 text-left text-[11px] uppercase tracking-wider text-muted">
            <th className="px-3 py-2.5">{t(X.item)}</th>
            <th className="px-3 py-2.5">{t(W.value)}</th>
            <th className="px-3 py-2.5">{t(W.status)}</th>
            <th className="px-3 py-2.5">{t(W.source)}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {list.map((i) => <InputRow key={`${i.key}:${i.updatedAt}`} i={i} />)}
          {list.length === 0 && (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-muted">—</td>
            </tr>
          )}
        </tbody>
      </table>
      {add && (
        <div className="flex gap-2 border-t border-line p-3">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t(X.addLine)} className={clsx(inputCls, "h-9 text-sm")} maxLength={80} />
          <Button size="sm" variant="outline" onClick={addLine} disabled={!label.trim()}>
            <Plus className="size-4" /> {t(X.addLine)}
          </Button>
        </div>
      )}
    </div>
  );
}

// ───────────────────────── 1. overview ─────────────────────────

function V_overview() {
  const { data, t, goto } = useWS();
  const r = data.analysis.result;
  const cur = data.project.currency;
  const p = data.questionnaire.progress;
  const researchDone = new Set(data.research.filter((x) => x.status === "SUCCEEDED").map((x) => x.topic)).size;
  const steps = [
    [t(SECTIONS_LABEL.info), p.total],
    [t(SECTIONS_LABEL.market), Math.round((researchDone / (data.features.ai ? 4 : 1)) * 100)],
    [t(SECTIONS_LABEL.fin), r.completeness.revenueComputable ? (r.completeness.complete ? 100 : 60) : 0],
    [t(SECTIONS_LABEL.report), data.reports.length ? 100 : 0],
  ] as const;
  return (
    <div className="space-y-5">
      <MoneyCard />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={t(X.investment)} value={fmtMoney(r.startup.total, cur)} hint={data.analysis.fundingGap ? `${t(X.fundingGap)}: ${fmtNum(data.analysis.fundingGap)}` : undefined} tone={data.analysis.fundingGap ? "warn" : undefined} />
        <Stat label={t(X.revenueY1)} value={fmtMoney(r.year1.revenue, cur)} hint={`${t(X.grossMargin)} ${fmtPct(r.year1.grossMargin)}`} />
        <Stat label={t(X.netProfitY1)} value={fmtMoney(r.year1.netProfit, cur)} tone={r.year1.netProfit === null ? undefined : r.year1.netProfit >= 0 ? "pos" : "neg"} hint={`${t(X.netMargin)} ${fmtPct(r.year1.netMargin)}`} />
        <Stat label={t(X.payback)} value={r.payback.recovered ? `${fmtNum(r.payback.months, false, 1)} ${t(X.months)}` : "—"} hint={r.payback.recovered ? undefined : t(X.notRecovered)} />
      </div>
      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-4">
          {steps.map(([label, pct]) => (
            <div key={label}>
              <div className="flex justify-between text-[13px]">
                <span className="font-medium">{label}</span>
                <span className="num text-muted">{pct === 0 ? t(UI.pending) : `${pct}%`}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-2">
                <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Ch.Frame title={`${t(X.revenue)} / ${t(X.expenses)}`} note={t(X.forecast)}>
          <Ch.RevenueVsExpenses data={r.months.map((m) => ({ period: m.period, revenue: m.revenue, expenses: m.cogs + m.operatingExpenses }))} cur={cur} labels={[t(X.revenue), t(X.expenses)]} />
        </Ch.Frame>
        <Card className="p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t(X.verdict)}</div>
          <div className={clsx("mt-2 text-lg font-bold", data.verdict.verdict === "FEASIBLE" ? "text-pos" : data.verdict.verdict === "NOT_FEASIBLE" ? "text-neg" : "text-warn")}>{t(VERDICT_LABEL[data.verdict.verdict])}</div>
          <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
            {data.verdict.reasons.map((x) => <li key={x}>• {x}</li>)}
          </ul>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={() => goto("info")}>{t(SECTIONS_LABEL.info)}</Button>
            <Button variant="outline" size="sm" onClick={() => goto("market")}>{t(W.runResearch)}</Button>
            <Button variant="outline" size="sm" onClick={() => goto("plan")}>{t(W.generatePdf)}</Button>
            <Button variant="outline" size="sm" onClick={() => goto("scenarios")}>{t(SECTIONS_LABEL.scen)}</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
/** The two answers the owner wants first: money needed, and profit left. */
function MoneyCard() {
  const { data, t } = useWS();
  const m = moneySummary(data.analysis.result);
  const cur = data.project.currency;
  const M = MONEY_LABELS;
  const profit = (v: number | null) =>
    v === null ? "—" : <span className={v >= 0 ? "text-pos" : "text-neg"}>{fmtMoney(v, cur)}{v < 0 ? ` (${t(M.loss)})` : ""}</span>;
  return (
    <Card className="p-5 sm:p-6">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t(M.title)}</div>
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        <div>
          <div className="text-[13px] text-ink-2">{t(M.totalNeeded)}</div>
          <div className="num mt-1 text-3xl font-bold">{m.noStartupCosts && m.cashReserve === 0 ? "—" : fmtMoney(m.totalNeeded, cur)}</div>
          <div className="mt-2 space-y-0.5 text-[12.5px] text-muted">
            <div>{t(M.startup)}: <span className="num">{fmtMoney(m.startup, cur)}</span></div>
            {m.cashReserve > 0 && <div>{t(M.reserve)}: <span className="num">{fmtMoney(m.cashReserve, cur)}</span></div>}
          </div>
        </div>
        <div>
          <div className="text-[13px] text-ink-2">{t(M.monthlySteady)}</div>
          <div className="num mt-1 text-3xl font-bold">{profit(m.monthlyProfitSteady)}</div>
          <div className="mt-2 space-y-0.5 text-[12.5px] text-muted">
            <div>{t(M.monthlyY1)}: <span className="num">{profit(m.monthlyProfitY1)}</span></div>
            <div>{t(M.yearY1)}: <span className="num">{profit(m.yearlyProfitY1)}</span></div>
            {m.yearlyProfitY2 !== null && <div>{t(M.yearY2)}: <span className="num">{profit(m.yearlyProfitY2)}</span></div>}
            <div>{t(M.payback)}: <span className="num">{m.noStartupCosts ? "—" : m.paybackMonths === null ? t(M.notRecovered) : `${fmtNum(m.paybackMonths, false, 1)} ${t(M.months)}`}</span></div>
          </div>
        </div>
      </div>
      {(m.beforeTax || m.incomplete || m.noStartupCosts) && (
        <p className="mt-4 rounded-lg bg-bg-2 px-3 py-2 text-[12.5px] text-warn">{[m.noStartupCosts && t(M.noStartup), m.incomplete && t(M.incomplete), m.beforeTax && t(M.beforeTax)].filter(Boolean).join(" ")}</p>
      )}
    </Card>
  );
}

const SECTIONS_LABEL = {
  info: { uz: "Biznes ma’lumotlari", ru: "Информация", en: "Business information" },
  market: { uz: "Bozor tadqiqoti", ru: "Исследование рынка", en: "Market research" },
  fin: { uz: "Moliyaviy tahlil", ru: "Финансовый анализ", en: "Financial analysis" },
  report: { uz: "Yakuniy hisobot", ru: "Итоговый отчёт", en: "Final report" },
  scen: { uz: "Ssenariylar", ru: "Сценарии", en: "Scenarios" },
} satisfies Record<string, L>;

// ───────────────────────── 2. business information (one form) ─────────────────────────

const STATIC_KEYS = new Set([...CORE_QUESTIONS, ...Object.values(REVENUE_QUESTIONS).flat()].map((q) => q.key));
const FORM_SECTIONS: Record<Question["section"], L> = {
  business: { uz: "Biznes", ru: "Бизнес", en: "Business" },
  location: { uz: "Joylashuv", ru: "Местоположение", en: "Location" },
  revenue: { uz: "Daromad", ru: "Выручка", en: "Revenue" },
  startup: { uz: "Ochilish xarajatlari", ru: "Затраты на открытие", en: "Opening costs" },
  monthly: { uz: "Oylik xarajatlar", ru: "Ежемесячные расходы", en: "Monthly costs" },
  finance: { uz: "Moliya", ru: "Финансы", en: "Finance" },
  profile: { uz: "Siz haqingizda", ru: "О вас", en: "About you" },
};
const F = {
  required: { uz: "Iltimos, to‘ldiring", ru: "Пожалуйста, заполните", en: "Please fill this in" },
  invalid: { uz: "Noto‘g‘ri qiymat", ru: "Неверное значение", en: "Invalid value" },
  choose: { uz: "— tanlang —", ru: "— выберите —", en: "— choose —" },
  save: { uz: "Saqlash va hisoblash", ru: "Сохранить и рассчитать", en: "Save and calculate" },
  legend: { uz: "belgisi bor maydonlar majburiy. Qolganlarini bilsangiz to‘ldiring.", ru: "— обязательные поля. Остальные заполните, если знаете.", en: "marks required fields. Fill in the rest if you know them." },
  missing: { uz: "Majburiy maydonlar to‘ldirilmagan", ru: "Не заполнены обязательные поля", en: "Required fields are empty" },
  saved: { uz: "Saqlandi, hisob yangilandi.", ru: "Сохранено, расчёт обновлён.", en: "Saved, the plan is recalculated." },
} satisfies Record<string, L>;

type Draft = Record<string, string | boolean>;
const toAnswers = (d: Draft) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== ""));

function Field({ q, value, set, error, cur }: { q: Question; value: string | boolean | undefined; set: (v: string | boolean) => void; error?: string; cur: string }) {
  const { t } = useWS();
  const num = ["money", "number", "percent"].includes(q.type);
  return (
    <div id={`f-${q.key}`} className="scroll-mt-24">
      <label className="block text-[13.5px] font-medium">
        {t(q.prompt)}
        {q.required && <span className="ml-0.5 text-neg">*</span>}
      </label>
      {q.hint && <p className="mt-0.5 text-[12px] text-muted">{t(q.hint)}</p>}
      <div className="mt-1.5">
        {q.type === "yesno" ? (
          <div className="flex gap-2">
            {[true, false].map((b) => (
              <Button key={String(b)} type="button" size="sm" variant={value === b ? "primary" : "outline"} onClick={() => set(b)}>
                {t(b ? UI.yes : UI.no)}
              </Button>
            ))}
          </div>
        ) : q.type === "choice" ? (
          <select value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value)} className={clsx(inputCls, error && "border-neg")}>
            <option value="">{t(F.choose)}</option>
            {(q.options ?? []).map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
          </select>
        ) : (
          <div className="relative">
            <input
              type={q.type === "date" ? "month" : "text"}
              value={typeof value === "string" ? value : ""}
              onChange={(e) => set(e.target.value)}
              list={q.options ? `opts-${q.key}` : undefined}
              inputMode={num ? "decimal" : undefined}
              className={clsx(inputCls, num && "num pr-16", error && "border-neg")}
            />
            {num && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[12px] text-muted">{q.type === "money" ? cur : q.type === "percent" ? "%" : q.input?.unit ?? ""}</span>}
            {q.options && (
              <datalist id={`opts-${q.key}`}>
                {q.options.map((o) => <option key={o.value} value={o.value} />)}
              </datalist>
            )}
          </div>
        )}
      </div>
      {error && <p className="mt-1 text-[12px] font-medium text-neg">{error}</p>}
    </div>
  );
}

function V_info() {
  const { data, t, reload, goto } = useWS();
  const { answers } = data.questionnaire;
  const adaptive = data.questionnaire.questions.filter((q) => !STATIC_KEYS.has(q.key));
  const [draft, setDraft] = useState<Draft>(() =>
    Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, v === null || v === undefined ? "" : typeof v === "boolean" ? v : String(v)])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const visible = questionsFor(toAnswers(draft), adaptive);
  const cur = typeof draft.currency === "string" && draft.currency ? draft.currency : data.project.currency;
  const set = (k: string) => (v: string | boolean) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors((e) => (e[k] ? Object.fromEntries(Object.entries(e).filter(([x]) => x !== k)) : e));
  };
  const showErrors = (fields: Record<string, string>) => {
    setErrors(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, t(v === "invalid" ? F.invalid : F.required)])));
    setMsg({ ok: false, text: t(F.missing) });
    const first = visible.find((q) => q.key in fields);
    if (first) document.getElementById(`f-${first.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const missing = Object.fromEntries(visible.filter((q) => q.required && (draft[q.key] === undefined || draft[q.key] === "")).map((q) => [q.key, "required"]));
    if (Object.keys(missing).length) return showErrors(missing);
    setSaving(true);
    try {
      const values = Object.fromEntries(visible.filter((q) => q.key in draft).map((q) => [q.key, draft[q.key] === "" ? null : draft[q.key]]));
      await api(`/api/projects/${data.project.id}/answers/bulk`, { body: { values, version: data.project.version } });
      setErrors({});
      await reload();
      setMsg({ ok: true, text: t(F.saved) });
      goto("overview");
    } catch (err) {
      const fields = err instanceof ApiError ? (err.details as { fields?: Record<string, string> } | undefined)?.fields : undefined;
      if (fields) showErrors(fields);
      else {
        if (err instanceof ApiError && err.status === 409) await reload();
        setMsg({ ok: false, text: err instanceof ApiError && err.status === 409 ? t(W.conflict) : err instanceof ApiError ? err.code : "error" });
      }
    } finally {
      setSaving(false);
    }
  };
  const sections = (Object.keys(FORM_SECTIONS) as Question["section"][]).map((s) => [s, visible.filter((q) => q.section === s)] as const).filter(([, qs]) => qs.length);
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <p className="text-[13px] text-muted">
        <span className="font-semibold text-neg">*</span> {t(F.legend)}
      </p>
      {sections.map(([s, qs]) => (
        <Card key={s} className="p-5 sm:p-6">
          <h3 className="mb-4 text-[15px] font-semibold">{t(FORM_SECTIONS[s])}</h3>
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            {qs.map((q) => (
              <Field key={q.key + (q.options?.length ?? "")} q={q} value={draft[q.key]} set={set(q.key)} error={errors[q.key]} cur={cur} />
            ))}
          </div>
        </Card>
      ))}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-bg/95 p-3 backdrop-blur">
        <Button type="submit" size="lg" disabled={saving}>
          {saving && <Loader2 className="size-4 animate-spin" />} {t(F.save)}
        </Button>
        {msg && <span className={clsx("text-sm font-medium", msg.ok ? "text-pos" : "text-neg")}>{msg.text}</span>}
      </div>
    </form>
  );
}

// ───────────────────────── research ─────────────────────────

interface Finding { metric: string; value?: number | null; unit?: string | null; currency?: string | null; status: string; sourceUrl?: string | null; publisher?: string | null; publishedAt?: string | null; geography?: string | null; note?: string | null; kind?: string; authority?: string | null; effectiveDate?: string | null; needsProfessionalVerification?: boolean }
const TOPIC_LABEL: Record<string, L> = { official: X.topic_official, market: X.topic_market, costs: X.topic_costs, legal: X.topic_legal, rental: X.topic_rental };

function latest(data: WS, topic: string) {
  return data.research.find((r) => r.topic === topic);
}

function ResearchPanel({ topics }: { topics: string[] }) {
  const { data, mutate, busy, t } = useWS();
  const running = new Set(data.jobs.filter((j) => j.type === "research").map((j) => (j.payload as { topic?: string }).topic));
  return (
    <div className="space-y-4">
      {!data.features.ai && <p className="rounded-xl bg-warn-soft px-4 py-2.5 text-sm text-warn">{t(W.aiOff)}</p>}
      {topics.map((topic) => {
        const run = latest(data, topic);
        const ok = data.research.find((r) => r.topic === topic && r.status === "SUCCEEDED");
        const findings = ((ok?.findings as unknown as Finding[]) ?? []).filter((f) => f.kind !== "legal");
        const disabled = busy || running.has(topic) || (topic !== "official" && !data.features.ai);
        return (
          <Card key={topic}>
            <CardHeader
              title={t(TOPIC_LABEL[topic])}
              sub={run ? `${run.status} · ${(run.completedAt ?? run.createdAt).toString().slice(0, 16).replace("T", " ")}${run.model ? ` · ${run.model}` : ""}` : t(X.noResearch)}
              right={
                <Button size="sm" variant="outline" disabled={disabled} onClick={() => mutate(() => api(`/api/projects/${data.project.id}/research`, { body: { topics: [topic] } }))}>
                  {running.has(topic) ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} {t(W.runResearch)}
                </Button>
              }
            />
            {run?.status === "FAILED" && <p className="border-b border-line bg-neg-soft px-5 py-2 text-[13px] text-neg">{run.error}</p>}
            {ok?.summary && <p className="whitespace-pre-line px-5 py-4 text-sm leading-relaxed text-ink-2">{ok.summary}</p>}
            {findings.length > 0 && (
              <div className="p-3 pt-0">
                <Table
                  head={["Metric", t(W.value), t(W.status), t(X.published), t(W.source)]}
                  right={[1]}
                  rows={findings.map((f) => [
                    <div key="m"><div className="font-medium">{f.metric}</div>{f.note && <div className="text-[11.5px] text-muted">{f.note}</div>}{f.geography && <div className="text-[11px] text-muted">{f.geography}</div>}</div>,
                    f.value === null || f.value === undefined ? "—" : `${fmtNum(f.value)} ${f.unit ?? f.currency ?? ""}`,
                    <Status key="s" s={f.status} />,
                    f.publishedAt ?? "—",
                    <SrcLink key="l" url={f.sourceUrl} label={f.publisher} />,
                  ])}
                />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function V_market() {
  const { t } = useWS();
  return (
    <div className="space-y-4">
      <H sub={t(W.noFabrication)}>{t({ uz: "Bozor tadqiqoti", ru: "Исследование рынка", en: "Market research" })}</H>
      <ResearchPanel topics={["official", "market", "costs"]} />
    </div>
  );
}

function V_competitors() {
  const { data, t } = useWS();
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Raqobatchilar tahlili", ru: "Анализ конкурентов", en: "Competitor analysis" })}</H>
      <Table head={["Name", "Address / area", "Prices", "Notes", t(W.source)]} rows={data.competitors.map((c) => [<b key="n">{c.name}</b>, c.address ?? "—", c.priceInfo ?? "—", c.notes ?? "—", <SrcLink key="s" url={c.source?.url} />])} />
      <ResearchPanel topics={["market"]} />
    </div>
  );
}

function V_location() {
  const { data, t } = useWS();
  const owns = data.questionnaire.answers.owns_property;
  const rent = data.inputs.find((i) => i.key === "monthly.rent");
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Joy va ijara tahlili", ru: "Анализ локации и аренды", en: "Location and rental analysis" })}</H>
      {owns === true && <p className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand">{t(X.ownedNoRent)}</p>}
      {owns === undefined && <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">{t(X.ownershipUnknown)}</p>}
      <InputTable filter={(i) => i.key === "location.area_sqm" || (owns === false && (i.key === "monthly.rent" || i.key === "startup.rent_deposit_months")) || (owns === true && i.key === "monthly.maintenance")} />
      {owns === false && (
        <>
          {rent?.status === "OBSERVED_MARKET_OFFER" && <p className="text-sm text-muted">{t(X.rentDerived)}: {rent.note}</p>}
          <Table
            head={["Listing", "District", "m²", "Price / month", `Per m²`, "Date", t(W.source)]}
            right={[2, 3, 4]}
            rows={data.rentals.map((l) => [l.title, l.district ?? "—", l.areaSqm ? fmtNum(l.areaSqm) : "—", l.monthlyPrice ? `${fmtNum(l.monthlyPrice)} ${l.currency ?? ""}` : "—", l.pricePerSqm ? fmtNum(l.pricePerSqm) : "—", l.listingDate ?? "—", <SrcLink key="s" url={l.url} />])}
          />
          <ResearchPanel topics={["rental"]} />
        </>
      )}
    </div>
  );
}

// ───────────────────────── finance sections ─────────────────────────

function V_startup() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  return (
    <div className="space-y-4">
      <H sub={`${t(X.total)}: ${fmtMoney(r.startup.total, data.project.currency)}`}>{t({ uz: "Boshlang‘ich investitsiya", ru: "Стартовые инвестиции", en: "Startup investment" })}</H>
      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <InputTable filter={(i) => i.group === "startup" || i.key.startsWith("startup.custom.")} add="startup" />
        <Ch.Frame title={t({ uz: "Investitsiya tarkibi", ru: "Структура инвестиций", en: "Startup investment breakdown" })} h={300}>
          <Ch.StartupDonut items={r.startup.items} cur={data.project.currency} />
        </Ch.Frame>
      </div>
    </div>
  );
}

function V_opex() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  const total = r.monthlyExpenseStructure.reduce((a, b) => a + b.amount, 0);
  return (
    <div className="space-y-4">
      <H sub={`${t(X.total)}: ${fmtMoney(total, data.project.currency)} ${t(X.perMonth)}`}>{t({ uz: "Operatsion xarajatlar", ru: "Операционные расходы", en: "Operating expenses" })}</H>
      <InputTable filter={(i) => (i.group === "monthly" && i.key !== "monthly.rent") || i.group === "payroll" || i.key.startsWith("monthly.custom.") || (i.key === "monthly.rent" && data.questionnaire.answers.owns_property === false) || i.group === "tax"} add="monthly" />
      <Ch.Frame title={t({ uz: "Oylik xarajatlar tuzilmasi", ru: "Структура ежемесячных расходов", en: "Monthly expense structure" })} note={t(X.forecast)} h={300}>
        <Ch.ExpenseBars items={r.monthlyExpenseStructure} cur={data.project.currency} />
      </Ch.Frame>
    </div>
  );
}

function V_revenue() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  return (
    <div className="space-y-4">
      <H sub={`${t(X.formula)}: ${formulaFor(data.project.category)}`}>{t({ uz: "Daromad prognozi", ru: "Прогноз выручки", en: "Revenue forecast" })}</H>
      <InputTable filter={(i) => i.group === "revenue"} />
      <Ch.Frame title={`${t(X.revenue)} / ${t(X.expenses)} — M1–M12`} note={t(X.forecast)}>
        <Ch.RevenueVsExpenses data={r.months.map((m) => ({ period: m.period, revenue: m.revenue, expenses: m.cogs + m.operatingExpenses }))} cur={data.project.currency} labels={[t(X.revenue), t(X.expenses)]} />
      </Ch.Frame>
      <h3 className="pt-2 font-semibold">{t(X.assumptions)}</h3>
      <InputTable filter={(i) => i.group === "assumption" && i.key !== "startup.rent_deposit_months"} />
      <Table head={["", ...r.years.map((y) => y.period)]} right={[1, 2, 3, 4, 5]} rows={[[t(X.revenue), ...r.years.map((y) => fmtNum(y.revenue))]]} />
    </div>
  );
}

function PL({ rows }: { rows: WS["analysis"]["result"]["months"] }) {
  const q = (n: number | null) => (n === null ? "?" : fmtNum(n));
  return (
    <Table
      head={["", "Revenue", "COGS", "Gross", "OpEx", "EBITDA", "Dep.", "Interest", "Tax", "Net"]}
      right={[1, 2, 3, 4, 5, 6, 7, 8, 9]}
      rows={rows.map((m) => [<b key="p">{m.period}</b>, fmtNum(m.revenue), fmtNum(m.cogs), fmtNum(m.grossProfit), fmtNum(m.operatingExpenses), fmtNum(m.ebitda), fmtNum(m.depreciation), fmtNum(m.interest), q(m.tax), <span key="n" className={clsx((m.netProfit ?? 0) < 0 && "text-neg")}>{q(m.netProfit)}</span>])}
    />
  );
}

function V_profit() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Rentabellik (foyda va zarar)", ru: "Рентабельность (P&L)", en: "Profitability (profit & loss)" })}</H>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={t(X.grossMargin)} value={fmtPct(r.year1.grossMargin)} />
        <Stat label="EBITDA Y1" value={fmtNum(r.year1.ebitda)} />
        <Stat label={t(X.netProfitY1)} value={fmtNum(r.year1.netProfit)} tone={(r.year1.netProfit ?? 0) >= 0 ? "pos" : "neg"} />
        <Stat label={t(X.netMargin)} value={fmtPct(r.year1.netMargin)} />
      </div>
      <Ch.Frame title={t({ uz: "Oylik sof foyda", ru: "Ежемесячная чистая прибыль", en: "Monthly net profit" })} note={t(X.forecast)}>
        <Ch.NetProfitBars data={r.months.map((m) => ({ period: m.period, value: m.netProfit }))} cur={data.project.currency} label={t(X.netProfit)} />
      </Ch.Frame>
      <PL rows={r.months} />
      <PL rows={r.years} />
    </div>
  );
}

function V_cashflow() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  const q = (n: number | null) => (n === null ? "?" : fmtNum(n));
  return (
    <div className="space-y-4">
      <H sub={t({ uz: "Pul oqimi buxgalteriya foydasi emas: amortizatsiya qo‘shiladi, kredit asosiy qarzi ayriladi.", ru: "Денежный поток — не бухгалтерская прибыль: амортизация добавляется, тело кредита вычитается.", en: "Cash flow is not accounting profit: depreciation is added back, loan principal is deducted." })}>{t({ uz: "Pul oqimi", ru: "Денежный поток", en: "Cash flow" })}</H>
      <Ch.Frame title={t({ uz: "Pul oqimi prognozi", ru: "Прогноз денежного потока", en: "Cash flow forecast" })} note={t(X.forecast)}>
        <Ch.CashFlowChart data={r.months.map((m) => ({ period: m.period, flow: m.operatingCashFlow, cumulative: m.cumulativeCashPosition }))} cur={data.project.currency} labels={[t(X.cashFlow), t(X.cumulative)]} />
      </Ch.Frame>
      <Table head={["", "Operating CF", "Debt service", "Net CF", t(X.cumulative)]} right={[1, 2, 3, 4]} rows={[...r.months, ...r.years.slice(1)].map((m) => [<b key="p">{m.period}</b>, q(m.operatingCashFlow), fmtNum(m.interest + m.principalRepayment), q(m.netCashFlow), q(m.cumulativeCashPosition)])} />
      <h3 className="pt-2 font-semibold">{t({ uz: "Kredit", ru: "Кредит", en: "Financing" })}</h3>
      <InputTable filter={(i) => i.group === "finance"} />
    </div>
  );
}

function V_breakeven() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  const be = r.breakEven;
  const m12 = r.months[11];
  const units = be.unitsPerMonth && be.revenuePerMonth ? be.revenuePerMonth / be.unitsPerMonth : null; // avg price
  const unitCost = units && be.contributionMarginRatio !== null ? units * (1 - be.contributionMarginRatio) : null;
  const steadyUnits = units && m12 ? m12.revenue / units : 0;
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Zararsizlik tahlili", ru: "Анализ безубыточности", en: "Break-even analysis" })}</H>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <Stat label={t(X.breakEven)} value={fmtMoney(be.revenuePerMonth, data.project.currency)} hint={t(X.perMonth)} />
        <Stat label={t(X.units)} value={be.unitsPerMonth === null ? "—" : fmtNum(be.unitsPerMonth, false, 0)} hint={t(X.perMonth)} />
        <Stat label={t(X.perDay)} value={be.unitsPerDay === null ? "—" : fmtNum(be.unitsPerDay, false, 1)} />
        <Stat label={t(X.cmr)} value={fmtPct(be.contributionMarginRatio)} />
        <Stat label={t(X.fixedCash)} value={fmtNum(be.monthlyFixedCashCosts)} hint={t(X.perMonth)} />
        <Stat label={t(X.safetyMargin)} value={fmtPct(be.safetyMargin)} tone={be.safetyMargin === null ? undefined : be.safetyMargin < 0.2 ? "warn" : "pos"} />
      </div>
      {units && unitCost !== null && (
        <Ch.Frame title={t({ uz: "Zararsizlik grafigi", ru: "График безубыточности", en: "Break-even chart" })} note={t(X.forecast)}>
          <Ch.BreakEvenChart price={units} unitCost={unitCost} fixed={be.monthlyFixedCashCosts} beUnits={be.unitsPerMonth} maxUnits={steadyUnits} cur={data.project.currency} labels={[t(X.revenue), t(X.expenses)]} />
        </Ch.Frame>
      )}
      <p className="text-[12.5px] text-muted">{t({ uz: "Bir nechta mahsulotda o‘rtacha tortilgan marja daromadi ishlatiladi; aylanmadan soliq marjadan ayriladi.", ru: "Для нескольких продуктов используется средневзвешенный маржинальный доход; налог с оборота вычитается из маржи.", en: "With several products a sales-mix weighted contribution margin is used; turnover tax is deducted from the margin." })}</p>
    </div>
  );
}

function V_payback() {
  const { data, t } = useWS();
  const r = data.analysis.result;
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Investitsiyaning qoplanishi", ru: "Окупаемость инвестиций", en: "Investment payback" })}</H>
      <Card className={clsx("p-6", r.payback.recovered ? "" : "border-neg/30")}>
        <div className="text-[12px] uppercase tracking-wider text-muted">{t(X.payback)}</div>
        <div className={clsx("num mt-2 text-3xl font-semibold", !r.payback.recovered && "text-neg")}>
          {r.payback.recovered ? `${fmtNum(r.payback.months, false, 1)} ${t(X.months)}` : t(X.notRecovered)}
        </div>
        <p className="mt-2 text-sm text-muted">{t({ uz: "Jamlangan operatsion pul oqimi boshlang‘ich investitsiyani qoplaydigan oy (60 oylik gorizont).", ru: "Месяц, в котором накопленный операционный поток покрывает стартовые инвестиции (горизонт 60 мес.).", en: "Month in which cumulative operating cash flow covers the initial investment (60-month horizon)." })}</p>
      </Card>
      <Ch.Frame title={t({ uz: "Investitsiyani qaytarish grafigi", ru: "График возврата инвестиций", en: "Investment recovery timeline" })} note={t(X.forecast)}>
        <Ch.RecoveryChart data={r.recoveryTimeline.map((v, i) => ({ period: `M${i + 1}`, value: v }))} cur={data.project.currency} label={t(X.cumulative)} />
      </Ch.Frame>
    </div>
  );
}

function V_scenarios() {
  const { data, mutate, busy, t } = useWS();
  const sc = data.analysis.scenarios;
  const fields = ["volume", "price", "variableCost", "fixedCost", "startupCost", "growthDelta"] as const;
  return (
    <div className="space-y-4">
      <H sub={t(X.hypothetical)}>{t({ uz: "Moliyaviy ssenariylar", ru: "Финансовые сценарии", en: "Financial scenarios" })}</H>
      <div className="grid gap-4 lg:grid-cols-3">
        {sc.map((s) => (
          <Card key={s.kind} className="p-4">
            <div className="text-[12px] font-bold tracking-wider text-muted">{s.kind}</div>
            <form
              className="mt-3 grid grid-cols-2 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const assumptions = Object.fromEntries(fields.map((k) => [k, Number(f.get(k))]));
                mutate((version) => api(`/api/projects/${data.project.id}/scenarios`, { method: "PUT", body: { kind: s.kind, assumptions, version } }));
              }}
            >
              {fields.map((k) => (
                <label key={k} className="text-[11.5px] text-muted">
                  {k}
                  <input name={k} defaultValue={s.assumptions[k]} step="0.01" type="number" className="num mt-0.5 h-8 w-full rounded-lg border border-line-2 bg-surface px-2 text-[13px] text-ink" />
                </label>
              ))}
              <Button size="sm" variant="outline" className="col-span-2 mt-1" disabled={busy}>{t(W.recalculate)}</Button>
            </form>
            <dl className="mt-4 space-y-1 text-[13px]">
              <div className="flex justify-between"><dt className="text-muted">{t(X.revenueY1)}</dt><dd className="num">{fmtNum(s.year1Revenue)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t(X.expenses)}</dt><dd className="num">{fmtNum(s.year1Expenses)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t(X.netProfitY1)}</dt><dd className="num">{fmtNum(s.year1NetProfit)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t(X.cashFlow)}</dt><dd className="num">{fmtNum(s.year1CashFlow)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t(X.breakEven)}</dt><dd className="num">{fmtNum(s.breakEvenRevenue)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t(X.payback)}</dt><dd className="num">{s.paybackRecovered ? `${fmtNum(s.paybackMonths, false, 1)} ${t(X.months)}` : "✗"}</dd></div>
            </dl>
          </Card>
        ))}
      </div>
      <Ch.Frame title={t({ uz: "Uch ssenariy taqqoslash", ru: "Сравнение трёх сценариев", en: "Three-scenario comparison" })} note="Y1">
        <Ch.ScenarioBars data={sc.map((s) => ({ kind: s.kind, revenue: s.year1Revenue, profit: s.year1NetProfit, cash: s.year1CashFlow }))} cur={data.project.currency} labels={[t(X.revenue), t(X.netProfit), t(X.cashFlow)]} />
      </Ch.Frame>
    </div>
  );
}

function V_risks() {
  const { data, t } = useWS();
  const tone = (s: string) => (s === "high" ? "text-neg" : s === "medium" ? "text-warn" : "text-pos");
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Xavflarni baholash", ru: "Оценка рисков", en: "Risk assessment" })}</H>
      <div className="grid gap-3 md:grid-cols-2">
        {data.risks.map((r) => (
          <Card key={r.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <h4 className="font-semibold">{r.title}</h4>
              <span className="shrink-0 rounded-md bg-bg-2 px-2 py-0.5 text-[10.5px] font-semibold text-muted">{r.origin === "ai" ? t(X.aiRisk) : t(X.ruleRisk)}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
              <span>{t(X.probability)}: <b className={tone(r.probability)}>{r.probability}</b></span>
              <span>{t(X.impact)}: <b className={tone(r.impact)}>{r.impact}</b></span>
              {r.financialImpact && <span className="num text-muted">{r.financialImpact}</span>}
            </div>
            <p className="mt-3 text-[13px] text-ink-2"><b className="text-ink">{t(X.indicators)}:</b> {r.indicators}</p>
            <p className="mt-1.5 text-[13px] text-ink-2"><b className="text-ink">{t(X.mitigation)}:</b> {r.mitigation}</p>
            {Array.isArray(r.sourceUrls) && (r.sourceUrls as string[]).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2 text-[12px]">{(r.sourceUrls as string[]).map((u) => <SrcLink key={u} url={u} />)}</div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

function V_legal() {
  const { data, t } = useWS();
  const ok = data.research.find((r) => r.topic === "legal" && r.status === "SUCCEEDED");
  const items = ((ok?.findings as unknown as Finding[]) ?? []).filter((f) => f.kind === "legal");
  const taxes = ((ok?.findings as unknown as Finding[]) ?? []).filter((f) => f.kind !== "legal");
  return (
    <div className="space-y-4">
      <H sub={t(X.legalNote)}>{t({ uz: "Huquqiy talablar", ru: "Правовые требования", en: "Legal requirements" })}</H>
      <Table head={["Requirement", "Authority", "Effective", "Verify", t(W.source)]} rows={items.map((f) => [f.metric, f.authority ?? "—", f.effectiveDate ?? "—", f.needsProfessionalVerification ? "⚠︎" : "✓", <SrcLink key="s" url={f.sourceUrl} />])} />
      {taxes.length > 0 && <Table head={["Tax / rate", t(W.value), t(W.status), t(W.source)]} right={[1]} rows={taxes.map((f) => [f.metric, f.value === null || f.value === undefined ? "—" : `${fmtNum(f.value)} ${f.unit ?? ""}`, <Status key="s" s={f.status} />, <SrcLink key="l" url={f.sourceUrl} />])} />}
      <ResearchPanel topics={["legal"]} />
    </div>
  );
}

function V_sources() {
  const { data, t } = useWS();
  return (
    <div className="space-y-4">
      <H sub={t(W.noFabrication)}>{t({ uz: "Manbalar va dalillar", ru: "Источники и доказательства", en: "Sources and evidence" })}</H>
      <Table
        head={["#", t(W.source), t(X.accessed), t(X.published), ""]}
        rows={data.sources.map((s, i) => [i + 1, <div key="s"><div className="font-medium">{s.title ?? s.publisher}</div><SrcLink url={s.url} label={s.url} /></div>, s.accessedAt.toString().slice(0, 10), s.publishedAt ?? "—", s.isOfficial ? <span key="o" className="text-[11px] font-bold text-brand">{t(X.official)}</span> : ""])}
      />
      <h3 className="pt-2 font-semibold">{t({ uz: "Barcha kirish ma’lumotlari va ularning holati", ru: "Все входные данные и их статус", en: "All inputs and their evidence status" })}</h3>
      <InputTable filter={() => true} />
    </div>
  );
}

// ───────────────────────── final plan ─────────────────────────

const NARR_KEYS: [number, string][] = [
  [0, "executiveSummary"], [1, "businessOverview"], [2, "productsServices"], [3, "targetMarket"], [7, "operationalPlan"], [9, "supplierStrategy"], [10, "staffing"], [11, "marketingStrategy"], [22, "implementationTimeline"],
];

function V_plan() {
  const { data, mutate, busy, t } = useWS();
  const n = data.project.narrative as Record<string, string> | null;
  const pendingReport = data.jobs.some((j) => j.type === "report");
  const pendingNarr = data.jobs.some((j) => j.type === "narrative");
  const id = data.project.id;
  return (
    <div className="space-y-4">
      <H>{t({ uz: "Yakuniy biznes-reja", ru: "Итоговый бизнес-план", en: "Final business plan" })}</H>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || pendingReport} onClick={() => mutate(() => api(`/api/projects/${id}/reports`, { body: {} }))}>
          {pendingReport ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />} {t(W.generatePdf)}
        </Button>
        <Button variant="outline" disabled={busy || pendingNarr || !data.features.ai} onClick={() => mutate(() => api(`/api/projects/${id}/narrative`, { body: {} }))}>
          {pendingNarr ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {t(X.generateNarrative)}
        </Button>
        <a href={`/api/projects/${id}/export?format=json`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-2 bg-surface px-4 text-sm hover:border-ink"><Download className="size-4" /> {t(X.exportJson)}</a>
        <a href={`/api/projects/${id}/export?format=csv`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-2 bg-surface px-4 text-sm hover:border-ink"><Download className="size-4" /> {t(X.exportCsv)}</a>
      </div>
      {data.reports.length > 0 && (
        <Card>
          <CardHeader title={t(X.reports)} />
          <ul className="divide-y divide-line">
            {data.reports.map((r) => (
              <li key={r.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                <span className="num text-ink-2">{r.createdAt.toString().slice(0, 16).replace("T", " ")} · {(r.sizeBytes / 1024).toFixed(0)} KB · {r.locale}</span>
                <a href={`/api/reports/${r.id}`} className="inline-flex items-center gap-1.5 text-info hover:underline"><Download className="size-4" /> {t(W.download)}</a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!n && <p className="rounded-xl bg-bg-2 px-4 py-3 text-sm text-muted">{t(X.narrativeMissing)}</p>}
      <article className="space-y-4">
        {NARR_KEYS.map(([idx, key]) => (
          <Card key={key} className="p-6">
            <h3 className="font-display text-xl">{idx + 1}. {t(SECTION_TITLES[idx])}</h3>
            <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{n?.[key] ?? "—"}</p>
          </Card>
        ))}
      </article>
      {data.versions.length > 0 && (
        <Card>
          <CardHeader title={t(W.versions)} />
          <ul className="divide-y divide-line">
            {data.versions.map((v) => (
              <li key={v.id} className="flex justify-between px-5 py-2 text-sm">
                <span>v{v.version} {v.label ?? ""}</span>
                <span className="num text-muted">{v.channel} · {v.createdAt.toString().slice(0, 16).replace("T", " ")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function formulaFor(category: string) {
  if (["restaurant", "coffee_shop", "grocery", "retail", "beauty_salon"].includes(category)) return "daily customers × average transaction value × operating days";
  if (category === "online_store") return "orders × average order value";
  if (category === "manufacturing") return "units sold × selling price per unit";
  if (category === "agriculture") return "hectares × yield × harvests ÷ 12 × price per tonne";
  if (category === "poultry") return "eggs per day × days × price per egg";
  if (category === "livestock") return "animals sold × price per animal";
  if (category === "education") return "paying students × monthly fee";
  if (category === "it_services") return "billable hours × hourly rate";
  if (category === "tourism") return "guests × price per guest";
  if (["transportation", "logistics"].includes(category)) return "trips × revenue per trip";
  if (category === "construction") return "contracts × average contract value";
  return "clients × average price per client";
}


export const VIEWS: Record<string, () => React.ReactNode> = {
  overview: V_overview,
  info: V_info,
  market: V_market,
  competitors: V_competitors,
  location: V_location,
  startup: V_startup,
  opex: V_opex,
  revenue: V_revenue,
  profit: V_profit,
  cashflow: V_cashflow,
  breakeven: V_breakeven,
  payback: V_payback,
  scenarios: V_scenarios,
  risks: V_risks,
  legal: V_legal,
  sources: V_sources,
  plan: V_plan,
};
