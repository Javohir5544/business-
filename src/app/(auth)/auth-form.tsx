"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button, Field, inputCls } from "@/components/ui";
import { api, ApiError } from "@/lib/client-api";
import { tr, type Locale } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";

const ERR: Record<string, Record<Locale, string>> = {
  invalid_credentials: { uz: "Email yoki parol noto‘g‘ri.", ru: "Неверный email или пароль.", en: "Wrong email or password." },
  email_taken: { uz: "Bu email allaqachon ro‘yxatdan o‘tgan.", ru: "Этот email уже зарегистрирован.", en: "This email is already registered." },
  rate_limited: { uz: "Juda ko‘p urinish. Keyinroq qayta urining.", ru: "Слишком много попыток. Попробуйте позже.", en: "Too many attempts. Try again later." },
  validation_error: { uz: "Ma’lumotlarni tekshiring (parol kamida 8 belgi).", ru: "Проверьте данные (пароль от 8 символов).", en: "Check the fields (password: at least 8 characters)." },
  invalid_or_expired_token: { uz: "Havola yaroqsiz yoki muddati o‘tgan.", ru: "Ссылка недействительна или устарела.", en: "The link is invalid or expired." },
  link_expired: { uz: "Kirish havolasi muddati o‘tgan.", ru: "Ссылка для входа устарела.", en: "The sign-in link has expired." },
};

export function AuthForm({ mode, locale: L }: { mode: "login" | "register" | "forgot" | "reset"; locale: Locale }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(sp.get("error"));
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await api("/api/auth/login", { body: f });
      if (mode === "register") await api("/api/auth/register", { body: { ...f, locale: L } });
      if (mode === "forgot") {
        await api("/api/auth/password/forgot", { body: f });
        return setDone(true);
      }
      if (mode === "reset") {
        await api("/api/auth/password/reset", { body: { token: sp.get("token"), password: f.password } });
        return router.push("/login");
      }
      const next = sp.get("next");
      router.push(next && next.startsWith("/app") ? next : mode === "register" ? "/app/new" : "/app");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.code : "error");
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="rounded-xl bg-brand-soft p-4 text-sm text-brand">{tr(W.resetSent, L)}</p>;
  return (
    <form onSubmit={submit} className="space-y-4">
      {mode === "register" && (
        <Field label={tr(W.name, L)}>
          <input name="name" className={inputCls} autoComplete="name" />
        </Field>
      )}
      {mode !== "reset" && (
        <Field label={tr(W.email, L)}>
          <input name="email" type="email" required className={inputCls} autoComplete="email" />
        </Field>
      )}
      {mode !== "forgot" && (
        <Field label={mode === "reset" ? tr(W.newPassword, L) : tr(W.password, L)}>
          <input name="password" type="password" required minLength={mode === "login" ? 1 : 8} className={inputCls} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </Field>
      )}
      {error && <p role="alert" className="rounded-xl bg-neg-soft px-3 py-2 text-sm text-neg">{ERR[error]?.[L] ?? error}</p>}
      <Button type="submit" disabled={busy} className="w-full" size="lg">
        {busy ? "…" : mode === "login" ? tr(W.login, L) : mode === "register" ? tr(W.register, L) : tr(W.resetPassword, L)}
      </Button>
      <div className="flex justify-between text-sm text-muted">
        {mode === "login" && (
          <>
            <Link href="/register" className="hover:text-ink">{tr(W.noAccount, L)} <b className="text-ink">{tr(W.register, L)}</b></Link>
            <Link href="/forgot" className="hover:text-ink">{tr(W.forgot, L)}</Link>
          </>
        )}
        {mode === "register" && <Link href="/login" className="hover:text-ink">{tr(W.haveAccount, L)} <b className="text-ink">{tr(W.login, L)}</b></Link>}
      </div>
    </form>
  );
}
