import "server-only";
import { cookies, headers } from "next/headers";
import { isLocale, type Locale } from "../i18n";
import { getSessionUser } from "./auth";

/** Signed-in users: their saved language. Visitors: cookie, then browser language, then Uzbek. */
export async function getLocale(): Promise<Locale> {
  const user = await getSessionUser();
  if (user) return user.locale;
  const c = (await cookies()).get("abp_locale")?.value;
  if (isLocale(c)) return c;
  const al = (await headers()).get("accept-language") ?? "";
  if (/^ru|,\s*ru/.test(al)) return "ru";
  if (/^en/.test(al)) return "en";
  return "uz";
}
