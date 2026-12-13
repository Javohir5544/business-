"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Send, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import type { L, Locale } from "@/lib/i18n";
import { LOCALES, LOCALE_LABEL, tr } from "@/lib/i18n";
import { Button, Card, CardHeader, Field, inputCls } from "@/components/ui";

const T = {
  profile: { uz: "Profil", ru: "Профиль", en: "Profile" },
  name: { uz: "Ism", ru: "Имя", en: "Name" },
  language: { uz: "Til", ru: "Язык", en: "Language" },
  currency: { uz: "Asosiy valyuta", ru: "Основная валюта", en: "Default currency" },
  country: { uz: "Mamlakat", ru: "Страна", en: "Country" },
  city: { uz: "Shahar", ru: "Город", en: "City" },
  save: { uz: "Saqlash", ru: "Сохранить", en: "Save" },
  saved: { uz: "Saqlandi", ru: "Сохранено", en: "Saved" },
  security: { uz: "Kirish ma’lumotlari", ru: "Данные для входа", en: "Sign-in credentials" },
  addCreds: { uz: "Bu hisob Telegram orqali yaratilgan. Veb-saytga kirish uchun email va parol qo‘shing.", ru: "Аккаунт создан через Telegram. Добавьте email и пароль, чтобы входить на сайт.", en: "This account was created in Telegram. Add an email and password to sign in on the web." },
  current: { uz: "Joriy parol", ru: "Текущий пароль", en: "Current password" },
  newPass: { uz: "Yangi parol (kamida 8 belgi)", ru: "Новый пароль (мин. 8 символов)", en: "New password (min. 8 characters)" },
  telegram: { uz: "Telegram", ru: "Telegram", en: "Telegram" },
  linked: { uz: "Ulangan", ru: "Подключён", en: "Linked" },
  connect: { uz: "Telegram’ni ulash", ru: "Подключить Telegram", en: "Connect Telegram" },
  linkHint: { uz: "Havola 10 daqiqa amal qiladi va faqat bir marta ishlatiladi. Uni ochib, botda «Start» ni bosing.", ru: "Ссылка действует 10 минут и одноразовая. Откройте её и нажмите «Start» в боте.", en: "The link is valid for 10 minutes and works once. Open it and press “Start” in the bot." },
  tgOff: { uz: "Telegram bot hali sozlanmagan (TELEGRAM_BOT_TOKEN).", ru: "Telegram-бот ещё не настроен (TELEGRAM_BOT_TOKEN).", en: "The Telegram bot is not configured yet (TELEGRAM_BOT_TOKEN)." },
  data: { uz: "Ma’lumotlar", ru: "Данные", en: "Your data" },
  export: { uz: "Barcha ma’lumotlarimni yuklab olish (JSON)", ru: "Скачать все мои данные (JSON)", en: "Download all my data (JSON)" },
  del: { uz: "Hisobni o‘chirish", ru: "Удалить аккаунт", en: "Delete account" },
  delHint: { uz: "Barcha rejalar, hisobotlar va tadqiqotlar butunlay o‘chiriladi. Qaytarib bo‘lmaydi. Tasdiqlash uchun DELETE deb yozing.", ru: "Все планы, отчёты и исследования будут удалены безвозвратно. Для подтверждения введите DELETE.", en: "All plans, reports and research are permanently deleted. This cannot be undone. Type DELETE to confirm." },
} satisfies Record<string, L>;

interface U { email: string | null; name: string; locale: Locale; currency: string; hasPassword: boolean; country: string; city: string; telegram: { username: string | null; firstName: string | null; linkedAt: string | null } | null }

export function SettingsForm({ user, locale, telegramEnabled }: { user: U; locale: Locale; telegramEnabled: boolean }) {
  const t = (x: L) => tr(x, locale);
  const router = useRouter();
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const say = (k: string, v: string) => setMsg((m) => ({ ...m, [k]: v }));
  const run = async (k: string, fn: () => Promise<unknown>, ok = t(T.saved)) => {
    setBusy(true);
    say(k, "");
    try {
      await fn();
      say(k, ok);
      router.refresh();
    } catch (e) {
      say(k, e instanceof ApiError ? e.code : "error");
    } finally {
      setBusy(false);
    }
  };
  const form = (e: React.FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;

  return (
    <>
      <Card>
        <CardHeader title={t(T.profile)} sub={user.email ?? undefined} />
        <form
          className="grid gap-4 p-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = form(e);
            run("profile", () => api("/api/account", { method: "PATCH", body: f }));
          }}
        >
          <Field label={t(T.name)}><input name="name" defaultValue={user.name} className={inputCls} maxLength={100} /></Field>
          <Field label={t(T.language)}>
            <select name="locale" defaultValue={user.locale} className={inputCls}>
              {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_LABEL[l]}</option>)}
            </select>
          </Field>
          <Field label={t(T.currency)}>
            <select name="currency" defaultValue={user.currency} className={inputCls}>
              {["UZS", "USD", "EUR", "RUB", "KZT"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label={t(T.country)}><input name="country" defaultValue={user.country} className={inputCls} maxLength={80} /></Field>
          <Field label={t(T.city)}><input name="city" defaultValue={user.city} className={inputCls} maxLength={80} /></Field>
          <div className="flex items-end gap-3">
            <Button disabled={busy}>{t(T.save)}</Button>
            <span className="text-sm text-muted">{msg.profile}</span>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader title={t(T.security)} />
        <form
          className="grid gap-4 p-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = form(e);
            const b: Record<string, string> = { password: f.password };
            if (!user.email && f.email) b.email = f.email;
            if (user.hasPassword) b.currentPassword = f.currentPassword;
            run("security", () => api("/api/account", { method: "PATCH", body: b }));
          }}
        >
          {!user.email && <p className="text-sm text-muted sm:col-span-2">{t(T.addCreds)}</p>}
          {!user.email && <Field label="Email"><input name="email" type="email" required className={inputCls} autoComplete="email" /></Field>}
          {user.hasPassword && <Field label={t(T.current)}><input name="currentPassword" type="password" required className={inputCls} autoComplete="current-password" /></Field>}
          <Field label={t(T.newPass)}><input name="password" type="password" minLength={8} required className={inputCls} autoComplete="new-password" /></Field>
          <div className="flex items-end gap-3">
            <Button disabled={busy}>{t(T.save)}</Button>
            <span className="text-sm text-muted">{msg.security}</span>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader title={t(T.telegram)} />
        <div className="space-y-3 p-5 text-sm">
          {user.telegram ? (
            <p>
              <b className="text-pos">{t(T.linked)}</b> · {user.telegram.username ? `@${user.telegram.username}` : user.telegram.firstName}
              {user.telegram.linkedAt && <span className="text-muted"> · {user.telegram.linkedAt.slice(0, 10)}</span>}
            </p>
          ) : !telegramEnabled ? (
            <p className="text-muted">{t(T.tgOff)}</p>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => run("tg", async () => setLink(((await api("/api/telegram/link", { body: {} })) as { url: string }).url), "")}
              >
                <Send className="size-4" /> {t(T.connect)}
              </Button>
              {link && (
                <p>
                  <a href={link} target="_blank" rel="noopener noreferrer" className="font-medium text-info underline">{link}</a>
                  <br />
                  <span className="text-muted">{t(T.linkHint)}</span>
                </p>
              )}
              {msg.tg && <p className="text-neg">{msg.tg}</p>}
            </>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title={t(T.data)} />
        <div className="space-y-5 p-5">
          <a href="/api/account/export" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-2 px-4 text-sm hover:border-ink">
            <Download className="size-4" /> {t(T.export)}
          </a>
          <form
            className="space-y-3 rounded-xl border border-neg/30 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = form(e);
              run("del", async () => {
                await api("/api/account", { method: "DELETE", body: { confirm: f.confirm, password: f.password || undefined } });
                router.push("/");
              });
            }}
          >
            <p className="text-sm text-neg">{t(T.delHint)}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="confirm" required pattern="DELETE" placeholder="DELETE" className={inputCls} />
              {user.hasPassword && <input name="password" type="password" required placeholder={t(T.current)} className={inputCls} />}
            </div>
            <div className="flex items-center gap-3">
              <Button variant="danger" disabled={busy}><Trash2 className="size-4" /> {t(T.del)}</Button>
              <span className="text-sm text-neg">{msg.del}</span>
            </div>
          </form>
        </div>
      </Card>
    </>
  );
}
