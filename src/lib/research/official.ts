/**
 * Direct integrations with official open-data APIs (no API key needed).
 * Every value returned here was actually retrieved, with its URL and date.
 */
export interface OfficialFact {
  metric: string;
  inputKey?: string;
  value: number;
  unit: string;
  currency?: string;
  sourceName: string;
  publisher: string;
  url: string;
  publishedAt: string | null;
  geography: string;
  accessedAt: string;
}

const COUNTRIES: Record<string, { iso3: string; iso2: string }> = {
  uzbekistan: { iso3: "UZB", iso2: "UZ" }, "o‘zbekiston": { iso3: "UZB", iso2: "UZ" }, "o'zbekiston": { iso3: "UZB", iso2: "UZ" }, узбекистан: { iso3: "UZB", iso2: "UZ" },
  kazakhstan: { iso3: "KAZ", iso2: "KZ" }, казахстан: { iso3: "KAZ", iso2: "KZ" },
  kyrgyzstan: { iso3: "KGZ", iso2: "KG" }, кыргызстан: { iso3: "KGZ", iso2: "KG" },
  tajikistan: { iso3: "TJK", iso2: "TJ" }, таджикистан: { iso3: "TJK", iso2: "TJ" },
  turkmenistan: { iso3: "TKM", iso2: "TM" },
  russia: { iso3: "RUS", iso2: "RU" }, россия: { iso3: "RUS", iso2: "RU" },
  turkey: { iso3: "TUR", iso2: "TR" }, "türkiye": { iso3: "TUR", iso2: "TR" },
  "united states": { iso3: "USA", iso2: "US" }, usa: { iso3: "USA", iso2: "US" },
  "united kingdom": { iso3: "GBR", iso2: "GB" }, uk: { iso3: "GBR", iso2: "GB" },
  germany: { iso3: "DEU", iso2: "DE" }, "united arab emirates": { iso3: "ARE", iso2: "AE" }, uae: { iso3: "ARE", iso2: "AE" },
  china: { iso3: "CHN", iso2: "CN" }, india: { iso3: "IND", iso2: "IN" },
};

export const countryCodes = (country?: string | null) => (country ? COUNTRIES[country.trim().toLowerCase()] ?? null : null);

async function getJson(url: string, timeoutMs = 15000): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json", "user-agent": "AI-Business-Planner/1.0" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

/** Central Bank of Uzbekistan official exchange rate (UZS per unit of currency). */
export async function cbuRate(ccy: string): Promise<OfficialFact | null> {
  const url = `https://cbu.uz/uz/arkhiv-kursov-valyut/json/${encodeURIComponent(ccy)}/`;
  const data = (await getJson(url)) as { Ccy: string; Rate: string; Nominal: string; Date: string }[];
  const row = data?.[0];
  if (!row) return null;
  const [d, m, y] = row.Date.split(".");
  return {
    metric: `Official exchange rate ${row.Ccy}/UZS`,
    value: Number(row.Rate) / Number(row.Nominal || 1),
    unit: `UZS per ${row.Ccy}`,
    currency: "UZS",
    sourceName: "Central Bank of the Republic of Uzbekistan",
    publisher: "cbu.uz",
    url,
    publishedAt: `${y}-${m}-${d}`,
    geography: "Uzbekistan",
    accessedAt: new Date().toISOString(),
  };
}

const WB_INDICATORS: { id: string; metric: string; unit: string; inputKey?: string }[] = [
  { id: "FP.CPI.TOTL.ZG", metric: "Consumer price inflation", unit: "% per year" },
  { id: "SP.POP.TOTL", metric: "Population", unit: "people" },
  { id: "NY.GDP.PCAP.CD", metric: "GDP per capita", unit: "current USD" },
  { id: "NY.GDP.MKTP.KD.ZG", metric: "Real GDP growth", unit: "% per year" },
  { id: "SL.UEM.TOTL.ZS", metric: "Unemployment (ILO estimate)", unit: "% of labour force" },
];

/** Latest non-empty observation for core macro indicators from the World Bank API. */
export async function worldBankIndicators(country: string | null | undefined): Promise<OfficialFact[]> {
  const c = countryCodes(country);
  if (!c) return [];
  const out: OfficialFact[] = [];
  await Promise.all(
    WB_INDICATORS.map(async (ind) => {
      const url = `https://api.worldbank.org/v2/country/${c.iso3}/indicator/${ind.id}?format=json&mrnev=1`;
      try {
        const data = (await getJson(url)) as [unknown, { value: number | null; date: string; country: { value: string } }[] | null];
        const row = data?.[1]?.[0];
        if (row && typeof row.value === "number")
          out.push({
            metric: ind.metric,
            inputKey: ind.inputKey,
            value: row.value,
            unit: ind.unit,
            currency: ind.unit.includes("USD") ? "USD" : undefined,
            sourceName: `World Bank — ${ind.id}`,
            publisher: "worldbank.org",
            url: `https://data.worldbank.org/indicator/${ind.id}?locations=${c.iso2}`,
            publishedAt: row.date,
            geography: row.country.value,
            accessedAt: new Date().toISOString(),
          });
      } catch {
        /* one failed indicator must not fail the others */
      }
    }),
  );
  return out.sort((a, b) => a.metric.localeCompare(b.metric));
}
