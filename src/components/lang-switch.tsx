"use client";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n";

export function LangSwitch({ locale, signedIn = false }: { locale: Locale; signedIn?: boolean }) {
  const router = useRouter();
  const set = async (l: Locale) => {
    writeLocaleCookie(l);
    if (signedIn) await fetch("/api/account", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ locale: l }) });
    router.refresh();
  };
  return (
    <div className="flex rounded-xl border border-line bg-surface p-0.5 text-[12px] font-semibold">
      {(["uz", "ru", "en"] as const).map((l) => (
        <button key={l} onClick={() => set(l)} aria-pressed={l === locale} className={`rounded-lg px-2 py-1 uppercase ${l === locale ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function writeLocaleCookie(l: string) {
  document.cookie = `abp_locale=${l}; path=/; max-age=31536000; samesite=lax`;
}
