import "server-only";
import { env } from "../server/env";
import { log } from "../server/logger";

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}
export type Keyboard = InlineButton[][];

export class TelegramError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

/** Telegram Bot API call with retry on 429 (honours retry_after) and transient 5xx/network errors. */
export async function tg<T = unknown>(method: string, params: Record<string, unknown> | FormData, attempt = 0): Promise<T> {
  if (!env.telegramToken) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const url = `https://api.telegram.org/bot${env.telegramToken}/${method}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      ...(params instanceof FormData ? { body: params } : { headers: { "content-type": "application/json" }, body: JSON.stringify(params) }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      return tg(method, params, attempt + 1);
    }
    throw err;
  }
  const data = (await res.json().catch(() => ({}))) as { ok: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } };
  if (data.ok) return data.result as T;
  const code = data.error_code ?? res.status;
  if ((code === 429 || code >= 500) && attempt < 3) {
    const wait = (data.parameters?.retry_after ?? 2 ** attempt) * 1000;
    log.warn("telegram_retry", { method, code, wait });
    await new Promise((r) => setTimeout(r, Math.min(wait, 30_000)));
    return tg(method, params, attempt + 1);
  }
  throw new TelegramError(code, data.description ?? `Telegram ${method} failed`);
}

const kb = (keyboard?: Keyboard) => (keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {});

export const sendMessage = (chatId: bigint | number | string, text: string, keyboard?: Keyboard) =>
  tg("sendMessage", { chat_id: String(chatId), text: text.slice(0, 4096), parse_mode: "HTML", disable_web_page_preview: true, ...kb(keyboard) });

export const answerCallback = (id: string, text?: string) => tg("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) }).catch(() => undefined);

export async function sendDocument(chatId: bigint | number | string, file: Buffer, filename: string, caption?: string) {
  const form = new FormData();
  form.set("chat_id", String(chatId));
  if (caption) form.set("caption", caption.slice(0, 1024));
  form.set("document", new Blob([new Uint8Array(file)], { type: "application/pdf" }), filename);
  return tg("sendDocument", form);
}

/** HTML-escape user-provided text for parse_mode=HTML. */
export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
