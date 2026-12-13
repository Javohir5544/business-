/** Domains treated as official / primary sources. */
const OFFICIAL = [
  "stat.uz", "soliq.uz", "lex.uz", "cbu.uz", "my.gov.uz", "license.gov.uz", "gov.uz", "mf.uz", "mehnat.uz", "president.uz",
  "worldbank.org", "imf.org", "un.org", "oecd.org", "adb.org", "ebrd.com",
];
export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}
export function isOfficial(url: string): boolean {
  const h = hostOf(url);
  if (!h) return false;
  return OFFICIAL.some((d) => h === d || h.endsWith(`.${d}`)) || /\.gov(\.[a-z]{2})?$/.test(h) || h.endsWith(".gov.uz") || h.endsWith(".gouv.fr") || h.endsWith(".gov.kz") || h.endsWith(".gov.ru");
}
/** Normalise for matching: drop fragment, trailing slash, utm params. */
export function normUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
    return u.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}
