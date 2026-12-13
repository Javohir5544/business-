/**
 * Registers the Telegram webhook (with secret token) and the bot command menu.
 *   APP_URL=https://your-domain npm run telegram:set-webhook
 * Requires TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in the environment.
 */
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
const appUrl = process.env.APP_URL?.trim().replace(/\/$/, "");

async function call(method: string, body: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json()) as { ok: boolean; description?: string; result?: unknown };
  if (!json.ok) throw new Error(`${method}: ${json.description}`);
  return json.result;
}

async function main() {
  if (!token || !secret || !appUrl) throw new Error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and APP_URL first.");
  if (!appUrl.startsWith("https://")) throw new Error("Telegram webhooks require an https:// APP_URL.");
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) throw new Error("TELEGRAM_WEBHOOK_SECRET may contain only A-Z, a-z, 0-9, _ and - (1–256 chars).");
  await call("setWebhook", { url: `${appUrl}/api/telegram/webhook`, secret_token: secret, allowed_updates: ["message", "callback_query"], drop_pending_updates: false, max_connections: 40 });
  const commands = {
    en: [["start", "Start / language"], ["menu", "Main menu"], ["new", "Create a business plan"], ["plans", "My plans"], ["web", "Open web dashboard"], ["settings", "Settings"], ["help", "Help"]],
    ru: [["start", "Старт / язык"], ["menu", "Главное меню"], ["new", "Создать бизнес-план"], ["plans", "Мои планы"], ["web", "Открыть веб-панель"], ["settings", "Настройки"], ["help", "Помощь"]],
    uz: [["start", "Boshlash / til"], ["menu", "Asosiy menyu"], ["new", "Biznes-reja yaratish"], ["plans", "Rejalarim"], ["web", "Veb-panelni ochish"], ["settings", "Sozlamalar"], ["help", "Yordam"]],
  };
  for (const [lang, list] of Object.entries(commands))
    await call("setMyCommands", { commands: list.map(([command, description]) => ({ command, description })), ...(lang === "en" ? {} : { language_code: lang }) });
  const info = (await call("getWebhookInfo", {})) as { url: string; pending_update_count: number; last_error_message?: string };
  console.log(JSON.stringify({ ok: true, url: info.url, pending: info.pending_update_count, lastError: info.last_error_message ?? null }));
}

main().catch((e) => {
  console.error(String(e instanceof Error ? e.message : e));
  process.exit(1);
});
