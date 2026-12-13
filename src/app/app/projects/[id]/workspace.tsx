"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import { AlertTriangle, Loader2, RefreshCw, Save } from "lucide-react";
import type { WorkspacePayload } from "@/lib/server/workspace";
import { api, ApiError } from "@/lib/client-api";
import { STATUS_LABEL, tr, type L, type Locale } from "@/lib/i18n";
import { SECTIONS, W } from "@/lib/web-i18n";
import { X } from "@/lib/ws-i18n";
import { VERDICT_LABEL } from "@/lib/report/labels";
import { Button, StatusChip } from "@/components/ui";
import { VIEWS } from "./sections";

export type WS = WorkspacePayload;

interface Ctx {
  data: WS;
  L: Locale;
  t: (l: L) => string;
  reload: () => Promise<void>;
  /** Runs a mutation; on 409 (changed in Telegram/another tab) reloads and tells the user. */
  mutate: (fn: (version: number) => Promise<unknown>) => Promise<boolean>;
  busy: boolean;
  goto: (s: string) => void;
}
const C = createContext<Ctx | null>(null);
export const useWS = () => useContext(C)!;

export function Workspace({ initial, locale }: { initial: WS; locale: Locale }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const router = useRouter();
  const sp = useSearchParams();
  const section = sp.get("section") ?? "overview";
  const t = useCallback((l: L) => tr(l, locale), [locale]);

  const reload = useCallback(async () => {
    setData(await api<WS>(`/api/projects/${initial.project.id}`));
  }, [initial.project.id]);

  const mutate = useCallback(
    async (fn: (version: number) => Promise<unknown>) => {
      setBusy(true);
      setNotice(null);
      try {
        await fn(data.project.version);
        await reload();
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setNotice(t(W.conflict));
          await reload();
        } else setNotice(err instanceof ApiError ? err.code : "error");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [data.project.version, reload, t],
  );

  // Poll while background jobs run, and every 30 s to pick up Telegram edits.
  useEffect(() => {
    const ms = data.jobs.length ? 3000 : 30000;
    const id = setInterval(() => reload().catch(() => undefined), ms);
    return () => clearInterval(id);
  }, [data.jobs.length, reload]);

  const goto = useCallback((s: string) => router.replace(`?section=${s}`, { scroll: false }), [router]);
  const ctx = useMemo(() => ({ data, L: locale, t, reload, mutate, busy, goto }), [data, locale, t, reload, mutate, busy, goto]);
  const r = data.analysis.result;
  const missing = [...r.completeness.missing, ...data.analysis.extraMissing];
  const Section = VIEWS[section] ?? VIEWS.overview;

  return (
    <C.Provider value={ctx}>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
            <span className="rounded-md bg-bg-2 px-2 py-0.5 font-semibold">{data.project.status}</span>
            <span className="num">v{data.project.version}</span>
            <span>· {data.project.currency}</span>
            <span>· {data.project.createdVia === "TELEGRAM" ? "Telegram" : "Web"}</span>
          </div>
          <h1 className="mt-1 truncate font-display text-3xl tracking-tight sm:text-4xl">{data.project.name}</h1>
          <p className="text-sm text-muted">{[data.project.district, data.project.city, data.project.country].filter(Boolean).join(", ") || "—"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={clsx("rounded-lg px-3 py-1.5 text-[11px] font-bold tracking-wider", data.verdict.verdict === "FEASIBLE" ? "bg-brand-soft text-pos" : data.verdict.verdict === "NOT_FEASIBLE" ? "bg-neg-soft text-neg" : "bg-warn-soft text-warn")}>
            {t(VERDICT_LABEL[data.verdict.verdict])}
          </span>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => mutate(() => api(`/api/projects/${data.project.id}/versions`, { body: {} }))}>
            <Save className="size-4" /> {t(W.saveVersion)}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => reload()}>
            <RefreshCw className="size-4" />
          </Button>
        </div>
      </div>

      {notice && (
        <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-sm text-warn">
          <AlertTriangle className="size-4" /> {notice}
        </div>
      )}
      {data.jobs.length > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-info/30 bg-info-soft px-4 py-2.5 text-sm text-info">
          <Loader2 className="size-4 animate-spin" /> {t(X.jobsRunning)}: {data.jobs.map((j) => `${j.type}${(j.payload as { topic?: string })?.topic ? `:${(j.payload as { topic?: string }).topic}` : ""}`).join(", ")}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[232px_1fr]">
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:sticky lg:top-20 lg:mx-0 lg:h-fit lg:flex-col lg:overflow-visible lg:px-0">
          {SECTIONS.map((s, i) => (
            <button
              key={s.id}
              onClick={() => goto(s.id)}
              className={clsx(
                "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] transition",
                section === s.id ? "bg-ink font-semibold text-bg" : "text-ink-2 hover:bg-bg-2 hover:text-ink",
              )}
            >
              <span className={clsx("num w-5 text-[11px]", section === s.id ? "text-bg/60" : "text-muted")}>{String(i + 1).padStart(2, "0")}</span>
              {t(s.label)}
              {s.id === "info" && data.questionnaire.progress.total < 100 && <span className="num ml-auto text-[11px] text-accent">{data.questionnaire.progress.total}%</span>}
            </button>
          ))}
        </nav>
        <section className="min-w-0 space-y-5" key={section}>
          {missing.length > 0 && section !== "info" && section !== "sources" && (
            <details className="rounded-2xl border border-neg/25 bg-neg-soft/60 px-4 py-3 text-sm">
              <summary className="cursor-pointer font-semibold text-neg">
                {t(X.missingTitle)}: {missing.length}
              </summary>
              <p className="mt-2 text-ink-2">{t(X.missingBody)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {missing.map((m) => (
                  <span key={m.key} className="rounded-md border border-neg/25 bg-surface px-2 py-0.5 text-[12px]">
                    {m.label}
                  </span>
                ))}
              </div>
            </details>
          )}
          <div className="rise">
            <Section />
          </div>
        </section>
      </div>
    </C.Provider>
  );
}

export function Status({ s }: { s: string }) {
  const { t } = useWS();
  return <StatusChip status={s} label={t(STATUS_LABEL[s] ?? STATUS_LABEL.UNKNOWN)} />;
}
