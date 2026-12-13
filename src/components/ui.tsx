import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} aria-label="AI BUSINESS PLANNER" className={clsx("flex shrink-0 items-center gap-2.5 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 64 64" className="size-7 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="14" className="fill-ink" />
        <path d="M14 46 L26 32 L35 39 L50 20" fill="none" stroke="#2DD4BF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="50" cy="20" r="4" fill="#F59E0B" />
      </svg>
      <span className="hidden whitespace-nowrap text-[13px] tracking-[0.14em] min-[420px]:inline">AI BUSINESS PLANNER</span>
    </Link>
  );
}

type BtnProps = { variant?: "primary" | "ghost" | "outline" | "danger"; size?: "sm" | "md" | "lg" };
const btn = (variant: BtnProps["variant"] = "primary", size: BtnProps["size"] = "md") =>
  clsx(
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    size === "sm" && "h-8 px-3 text-[13px]",
    size === "md" && "h-10 px-4 text-sm",
    size === "lg" && "h-12 px-6 text-[15px]",
    variant === "primary" && "bg-ink text-bg hover:-translate-y-px hover:shadow-[0_8px_20px_-8px_var(--ink)]",
    variant === "outline" && "border border-line-2 bg-surface text-ink hover:border-ink",
    variant === "ghost" && "text-ink-2 hover:bg-bg-2 hover:text-ink",
    variant === "danger" && "bg-neg text-white hover:opacity-90",
  );
export function Button({ variant, size, className, ...p }: ComponentProps<"button"> & BtnProps) {
  return <button className={clsx(btn(variant, size), className)} {...p} />;
}
export function ButtonLink({ variant, size, className, ...p }: ComponentProps<typeof Link> & BtnProps) {
  return <Link className={clsx(btn(variant, size), className)} {...p} />;
}

export function Card({ className, children, ...p }: ComponentProps<"div">) {
  return (
    <div className={clsx("rounded-2xl border border-line bg-surface shadow-card", className)} {...p}>
      {children}
    </div>
  );
}

export function CardHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div>
        <h3 className="font-semibold">{title}</h3>
        {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: "pos" | "neg" | "warn" }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="text-[12px] font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className={clsx("num mt-2 text-xl font-semibold", tone === "pos" && "text-pos", tone === "neg" && "text-neg", tone === "warn" && "text-warn")}>{value}</div>
      {hint && <div className="mt-1 text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  VERIFIED_FACT: "bg-brand-soft text-brand border-brand/30",
  USER_PROVIDED: "bg-info-soft text-info border-info/30",
  OBSERVED_MARKET_OFFER: "bg-accent-soft text-accent border-accent/30",
  ESTIMATE: "bg-warn-soft text-warn border-warn/30",
  ASSUMPTION: "bg-bg-2 text-ink-2 border-line-2",
  UNKNOWN: "bg-neg-soft text-neg border-neg/30",
};
export function StatusChip({ status, label }: { status: string; label: string }) {
  return <span className={clsx("inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide whitespace-nowrap", STATUS_STYLE[status] ?? STATUS_STYLE.UNKNOWN)}>{label}</span>;
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  );
}
export const inputCls = "h-11 w-full rounded-xl border border-line-2 bg-surface px-3.5 text-[15px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";
