import { LayoutDashboard, Plus, GitCompareArrows, Settings } from "lucide-react";
import Link from "next/link";
import { Logo } from "./ui";
import { ThemeToggle } from "./theme-toggle";
import { LangSwitch } from "./lang-switch";
import { LogoutButton } from "./logout-button";
import { tr, UI, type Locale } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";

export function AppShell({ locale: L, userName, children }: { locale: Locale; userName: string; children: React.ReactNode }) {
  const nav = [
    { href: "/app", icon: LayoutDashboard, label: tr(W.dashboard, L) },
    { href: "/app/compare", icon: GitCompareArrows, label: tr(W.compare, L) },
    { href: "/app/settings", icon: Settings, label: tr(W.settings, L) },
  ];
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-3 sm:gap-4 sm:px-4">
          <Logo href="/app" />
          <nav className="ml-4 hidden items-center gap-1 md:flex">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-ink-2 hover:bg-bg-2 hover:text-ink">
                <n.icon className="size-4" /> {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link href="/app/new" className="hidden h-9 items-center gap-1.5 rounded-xl bg-brand px-3 text-[13px] font-semibold text-white shadow-sm hover:opacity-90 sm:flex dark:text-[#06201d]">
              <Plus className="size-4" /> {tr(UI.createPlan, L)}
            </Link>
            <LangSwitch locale={L} signedIn />
            <ThemeToggle />
            <span className="hidden max-w-32 truncate text-sm text-muted lg:block">{userName}</span>
            <LogoutButton label={tr(W.logout, L)} />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-line px-3 py-1.5 md:hidden">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] text-ink-2">
              <n.icon className="size-3.5" /> {n.label}
            </Link>
          ))}
          <Link href="/app/new" className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-[13px] font-semibold text-white">
            <Plus className="size-3.5" /> {tr(UI.createPlan, L)}
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
