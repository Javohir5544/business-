import { Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { LangSwitch } from "@/components/lang-switch";
import { getLocale } from "@/lib/server/locale";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const L = await getLocale();
  return (
    <div className="relative grid min-h-dvh place-items-center px-5 py-10">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" />
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <LangSwitch locale={L} />
        <ThemeToggle />
      </div>
      <div className="rise relative w-full max-w-sm">
        <Logo className="mb-8" />
        <div className="rounded-2xl border border-line bg-surface p-7 shadow-card">{children}</div>
      </div>
    </div>
  );
}
