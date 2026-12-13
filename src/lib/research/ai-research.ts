import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env } from "../server/env";
import { log } from "../server/logger";
import { gemini, resolveGroundingUrl } from "../ai/gemini";
import { countryCodes } from "./official";
import { hostOf, isOfficial, normUrl } from "./domains";

export type ResearchTopic = "market" | "rental" | "costs" | "legal";

export interface ResearchContext {
  businessName: string;
  category: string;
  description?: string;
  products?: string;
  country: string;
  city: string;
  district?: string | null;
  /** Mahalla, village or street (Uzbekistan). */
  mahalla?: string | null;
  preferredArea?: string | null;
  areaSqm?: number | null;
  currency: string;
  locale: "uz" | "ru" | "en";
}

/** Prose field: some models return a list of sentences instead of one string. */
const Text = z.preprocess((v) => (Array.isArray(v) ? v.map(String).join("; ") : v), z.string());

const Finding = z.object({
  metric: z.string(),
  inputKey: z.string().nullish(),
  value: z.number().nullish(),
  currency: z.string().nullish(),
  unit: z.string().nullish(),
  status: z.enum(["VERIFIED_FACT", "OBSERVED_MARKET_OFFER", "ESTIMATE", "UNKNOWN"]),
  sourceUrl: z.string().nullish(),
  sourceTitle: z.string().nullish(),
  publisher: z.string().nullish(),
  publishedAt: z.string().nullish(),
  geography: z.string().nullish(),
  confidence: z.enum(["high", "medium", "low"]).catch("low"),
  note: Text.nullish(),
});
const Output = z.object({
  summary: Text.default(""),
  findings: z.array(Finding).default([]),
  competitors: z.array(z.object({ name: z.string(), address: z.string().nullish(), priceInfo: z.string().nullish(), notes: Text.nullish(), sourceUrl: z.string() })).default([]),
  rentals: z
    .array(z.object({ title: z.string(), district: z.string().nullish(), areaSqm: z.number().nullish(), monthlyPrice: z.number().nullish(), currency: z.string().nullish(), listingDate: z.string().nullish(), url: z.string() }))
    .default([]),
  legal: z
    .array(z.object({ requirement: Text, authority: z.string().nullish(), effectiveDate: z.string().nullish(), sourceUrl: z.string(), needsProfessionalVerification: z.boolean().default(true) }))
    .default([]),
  risks: z
    .array(z.object({ title: Text, probability: Text, impact: Text, indicators: Text, mitigation: Text, sourceUrls: z.array(z.string()).default([]) }))
    .default([]),
});
export type ResearchOutput = z.infer<typeof Output>;

const str = { type: "string" };
const nstr = { type: ["string", "null"] };
const nnum = { type: ["number", "null"] };
const obj = (properties: Record<string, object>, required: string[]) => ({ type: "object", properties, required });
const arr = (items: object) => ({ type: "array", items });
/** JSON schema for Gemini's constrained output (mirrors Output). */
const OUTPUT_JSON_SCHEMA = obj(
  {
    summary: str,
    findings: arr(
      obj(
        {
          metric: str,
          inputKey: nstr,
          value: nnum,
          currency: nstr,
          unit: nstr,
          status: { type: "string", enum: ["VERIFIED_FACT", "OBSERVED_MARKET_OFFER", "ESTIMATE", "UNKNOWN"] },
          sourceUrl: nstr,
          sourceTitle: nstr,
          publisher: nstr,
          publishedAt: nstr,
          geography: nstr,
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          note: nstr,
        },
        ["metric", "value", "status", "sourceUrl", "confidence"],
      ),
    ),
    competitors: arr(obj({ name: str, address: nstr, priceInfo: nstr, notes: nstr, sourceUrl: str }, ["name", "sourceUrl"])),
    rentals: arr(obj({ title: str, district: nstr, areaSqm: nnum, monthlyPrice: nnum, currency: nstr, listingDate: nstr, url: str }, ["title", "url"])),
    legal: arr(obj({ requirement: str, authority: nstr, effectiveDate: nstr, sourceUrl: str, needsProfessionalVerification: { type: "boolean" } }, ["requirement", "sourceUrl"])),
    risks: arr(obj({ title: str, probability: str, impact: str, indicators: str, mitigation: str, sourceUrls: arr(str) }, ["title", "probability", "impact", "indicators", "mitigation"])),
  },
  ["summary", "findings", "competitors", "rentals", "legal", "risks"],
);

export interface AccessedSource {
  url: string;
  title: string | null;
  pageAge: string | null;
  fetched: boolean;
  official: boolean;
}

/** Input keys the research is allowed to propose values for. */
export const RESEARCHABLE_KEYS = ["tax.rate", "payroll.contribution_rate", "startup.registration", "monthly.utilities", "monthly.internet", "payroll.monthly_gross", "revenue.avg_check", "revenue.price_per_unit"];

const LANG = { uz: "Uzbek (Latin script)", ru: "Russian", en: "English" };

const SYSTEM = `You are a meticulous market and financial research analyst working for an evidence-based business planning product.

Rules you must follow without exception:
- Use the web_search and web_fetch tools to find real, current information. Prefer official sources: for Uzbekistan stat.uz, soliq.uz, lex.uz, cbu.uz, my.gov.uz, license.gov.uz, gov.uz; for other countries the equivalent national statistics, tax and legal portals; then the World Bank and other international bodies. For prices and rentals use real listing sites and real company pages.
- Every number you report must come from a page you actually retrieved in this session. Put that page's exact URL in sourceUrl. Never invent a URL, a number, a company or a listing.
- If you cannot find a reliable number, report it with value null and status UNKNOWN. Do not compute averages that no source publishes; do not fill gaps with typical values.
- status meanings: VERIFIED_FACT = stated by an official or primary source; OBSERVED_MARKET_OFFER = a price/listing/offer seen on a real page; ESTIMATE = a figure a source itself presents as an estimate or forecast; UNKNOWN = not found.
- Record the publication date when the page shows one (publishedAt, ISO format or as shown), and the geographic coverage of the figure.
- Legal and tax information must cite the official act or portal and its effective date when shown; mark needsProfessionalVerification true unless the requirement is unambiguous.
- Money values are plain numbers in the currency the source uses (currency field = ISO code). Percentages are numbers like 12 for 12%.

Finish with a single \`\`\`json code block and nothing after it, matching exactly:
{"summary": string, "findings": [{"metric","inputKey","value","currency","unit","status","sourceUrl","sourceTitle","publisher","publishedAt","geography","confidence","note"}],
 "competitors": [{"name","address","priceInfo","notes","sourceUrl"}],
 "rentals": [{"title","district","areaSqm","monthlyPrice","currency","listingDate","url"}],
 "legal": [{"requirement","authority","effectiveDate","sourceUrl","needsProfessionalVerification"}],
 "risks": [{"title","probability","impact","indicators","mitigation","sourceUrls"}]}
Use empty arrays for sections that do not apply. Use inputKey only from this list when the finding directly gives that plan input, otherwise null: ${RESEARCHABLE_KEYS.join(", ")}.`;

function topicPrompt(topic: ResearchTopic, c: ResearchContext): string {
  const where = [c.mahalla, c.district, c.city, c.country].filter(Boolean).join(", ");
  const biz = `Business: "${c.businessName}", category: ${c.category}${c.description ? ` (${c.description})` : ""}${c.products ? `, products/services: ${c.products}` : ""}. Location: ${where}. Plan currency: ${c.currency}.`;
  const lang = `Write summary, notes, indicators, mitigation and legal requirement texts in ${LANG[c.locale]}.`;
  switch (topic) {
    case "market":
      return `${biz}
Research the local market: demand drivers, market size indicators, customer demographics of the city, seasonality, published price levels of comparable products/services, and real competitors operating in ${c.city} (name, address/area, published prices, source page). Report 3–10 competitors only if you find real pages for them. Add market-specific risks (competition, demand, seasonality) with sources. ${lang}`;
    case "rental":
      return `${biz}
Find CURRENT commercial rental listings suitable for this business in ${[c.preferredArea, c.mahalla, c.district, c.city].filter(Boolean).join(", ")}, ${c.country}${c.areaSqm ? `, ideally around ${c.areaSqm} m²` : ""}. Prefer listings in that exact mahalla/street, then elsewhere in the same district, and only then in the same region; never use listings from another region. Use real listing sites (for Uzbekistan e.g. olx.uz, uybor.uz and similar). For each listing give title, district, area m², monthly price, currency, listing date (if shown) and the listing URL. Report up to 10 listings; never invent one. In findings, include any official or published average commercial rent per m² for the city if a source publishes it. ${lang}`;
    case "costs":
      return `${biz}
Research real operating cost evidence in ${c.city}, ${c.country}: published salary levels for the key roles of this business, prices of the main equipment (real shop/listing pages), supplier/wholesale prices of main inputs, utility tariffs for businesses (electricity, gas, water — official tariff pages), and typical internet plans for businesses. One finding per data point with its source. ${lang}`;
    case "legal":
      return `${biz}
Research the legal and tax requirements to open and run this business in ${c.country}: business registration procedure and state fees, the applicable tax regimes and their CURRENT rates (e.g. turnover tax vs profit tax and their thresholds), the employer social tax / payroll contributions rate, VAT thresholds, required licenses or permits for this activity, sanitary, fire-safety and environmental requirements. Cite the official act or portal and effective date for each. For the turnover/profit tax rate and employer payroll contribution rate, add findings with inputKey "tax.rate" / "payroll.contribution_rate" when an official source states them. Add regulatory risks. ${lang}`;
  }
}

function extractJson(text: string): unknown {
  const blocks = [...text.matchAll(/```json\s*([\s\S]*?)```/g)];
  const raw = blocks.length ? blocks[blocks.length - 1][1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw);
}

export interface ValidatedResearch {
  output: ResearchOutput;
  sources: AccessedSource[];
  rejected: number;
  model: string;
}

export async function runAiResearch(topic: ResearchTopic, ctx: ResearchContext): Promise<ValidatedResearch> {
  if (env.aiProvider === "gemini") return runGeminiResearch(topic, ctx);
  if (!env.anthropicKey) throw new Error("AI research is not configured (ANTHROPIC_API_KEY missing)");
  const client = new Anthropic({ apiKey: env.anthropicKey });
  const cc = countryCodes(ctx.country);
  const tools: Anthropic.Beta.BetaToolUnion[] = [
    {
      type: "web_search_20260209",
      name: "web_search",
      max_uses: 8,
      ...(cc ? { user_location: { type: "approximate" as const, country: cc.iso2, city: ctx.city } } : {}),
    },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 8 },
  ];
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: topicPrompt(topic, ctx) }];

  const accessed = new Map<string, AccessedSource>();
  let finalText = "";
  let model: string = env.aiModel;
  for (let i = 0; i < 6; i++) {
    const res = await client.beta.messages.create({
      model: env.aiModel,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "high" },
      tools,
      messages,
    });
    model = res.model;
    for (const b of res.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) {
          const k = normUrl(r.url);
          if (!accessed.has(k)) accessed.set(k, { url: r.url, title: r.title, pageAge: r.page_age, fetched: false, official: isOfficial(r.url) });
        }
      } else if (b.type === "web_fetch_tool_result" && b.content.type === "web_fetch_result") {
        const k = normUrl(b.content.url);
        const prev = accessed.get(k);
        accessed.set(k, { url: b.content.url, title: prev?.title ?? b.content.content.title ?? null, pageAge: prev?.pageAge ?? null, fetched: true, official: isOfficial(b.content.url) });
      } else if (b.type === "text") {
        finalText += b.text;
      }
    }
    if (res.stop_reason === "refusal") throw new Error("The research request was declined by the model");
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      finalText = "";
      continue;
    }
    break;
  }

  let parsed: ResearchOutput;
  try {
    parsed = Output.parse(extractJson(finalText));
  } catch (err) {
    log.error("research_parse_failed", { topic, err, tail: finalText.slice(-500) });
    throw new Error("Research output could not be parsed");
  }
  return { ...validate(parsed, accessed), model };
}

/**
 * Gemini (free tier) path, in two calls:
 *  1. Google Search + URL context gather evidence. The sources the API reports
 *     as retrieved become the only citable URLs.
 *  2. A JSON-only call turns those notes into the output, citing only from the
 *     numbered source list. validate() then applies the same gate as above.
 */
async function runGeminiResearch(topic: ResearchTopic, ctx: ResearchContext): Promise<ValidatedResearch> {
  if (!env.geminiKey) throw new Error("AI research is not configured (GEMINI_API_KEY missing)");
  const ai = gemini();
  const system = SYSTEM.replace("Use the web_search and web_fetch tools", "Use Google Search and the URL context tool");
  const gatherRules = `\n\nThis is the evidence-gathering step: search thoroughly, open the most relevant pages, and write detailed notes. For every figure write the exact value, its unit/currency, date, geography and the page it came from. Do not output JSON yet.`;
  const gatherSystem = system.split("Finish with a single")[0] + gatherRules;
  let r1;
  try {
    r1 = await withRetry(() =>
      ai.models.generateContent({ model: env.geminiModel, contents: topicPrompt(topic, ctx), config: { systemInstruction: gatherSystem, tools: [{ googleSearch: {} }, { urlContext: {} }] } }),
    );
  } catch (err) {
    // Free API keys often have no Google Search quota (429). Fall back to reading
    // a fixed list of official portals and listing sites with URL context only.
    if (statusOf(err) !== 429) throw err;
    const seeds = seedUrls(topic, ctx);
    if (!seeds.length) throw new Error("Web search quota is not available for this Gemini key, and there is no source list for this country.");
    log.warn("gemini_search_unavailable_using_url_context", { topic, seeds: seeds.length });
    r1 = await withRetry(() =>
      ai.models.generateContent({
        model: env.geminiModel,
        contents: `${topicPrompt(topic, ctx)}\n\nWeb search is not available. Read these pages with the URL context tool and use only what they actually show:\n${seeds.join("\n")}`,
        config: { systemInstruction: gatherSystem.replace("Use Google Search and the URL context tool", "Use the URL context tool on the listed pages"), tools: [{ urlContext: {} }] },
      }),
    );
  }
  const c1 = r1.candidates?.[0];
  if (c1?.finishReason === "SAFETY" || c1?.finishReason === "PROHIBITED_CONTENT") throw new Error("The research request was declined by the model");
  const notes = r1.text ?? "";

  const accessed = new Map<string, AccessedSource>();
  const chunks = c1?.groundingMetadata?.groundingChunks ?? [];
  const resolved = await Promise.all(chunks.map(async (ch) => (ch.web?.uri ? { url: await resolveGroundingUrl(ch.web.uri), title: ch.web.title ?? null } : null)));
  for (const s of resolved) {
    if (!s?.url) continue;
    const k = normUrl(s.url);
    if (!accessed.has(k)) accessed.set(k, { url: s.url, title: s.title, pageAge: null, fetched: false, official: isOfficial(s.url) });
  }
  for (const m of c1?.urlContextMetadata?.urlMetadata ?? []) {
    if (!m.retrievedUrl || m.urlRetrievalStatus !== "URL_RETRIEVAL_STATUS_SUCCESS") continue;
    const k = normUrl(m.retrievedUrl);
    const prev = accessed.get(k);
    accessed.set(k, { url: m.retrievedUrl, title: prev?.title ?? null, pageAge: null, fetched: true, official: isOfficial(m.retrievedUrl) });
  }

  const list = [...accessed.values()].map((s, i) => `[S${i + 1}] ${s.url}${s.title ? ` — ${s.title}` : ""}`).join("\n");
  const r2 = await withRetry(() => ai.models.generateContent({
    model: env.geminiModel,
    contents: `${topicPrompt(topic, ctx)}

Research notes from the previous step:
"""
${notes}
"""

Retrieved sources (the ONLY URLs you may cite, copy them exactly):
${list || "(none — every value must be null / UNKNOWN and lists must be empty)"}`,
    config: {
      systemInstruction: `${system}\n\nThis is the final step: output ONLY the JSON object (no code fence). Every sourceUrl/url must be one of the listed retrieved sources; if a note has no matching source, use value null and status UNKNOWN.`,
      responseMimeType: "application/json",
      responseJsonSchema: OUTPUT_JSON_SCHEMA,
    },
  }));
  const text = r2.text ?? "";
  let parsed: ResearchOutput;
  try {
    parsed = Output.parse(text.trim().startsWith("{") ? JSON.parse(text) : extractJson(text));
  } catch (err) {
    log.error("research_parse_failed", { topic, err, tail: text.slice(-500) });
    throw new Error("Research output could not be parsed");
  }
  return { ...validate(parsed, accessed), model: r2.modelVersion ?? env.geminiModel };
}

const statusOf = (err: unknown): number | undefined => {
  const e = err as { status?: number; code?: number; message?: string };
  return e?.status ?? e?.code ?? Number(/"code":\s*(\d{3})/.exec(String(e?.message ?? ""))?.[1]) ?? undefined;
};

/** Gemini returns 503 under load; retry twice with a short pause. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (statusOf(err) !== 503 || i >= 2) throw err;
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
  }
}

/**
 * Starting pages for research without web search. Only pages to read: nothing
 * from them is trusted unless the API reports the page as actually retrieved.
 */
export function seedUrls(topic: ResearchTopic, ctx: ResearchContext): string[] {
  const cc = countryCodes(ctx.country);
  const q = (s: string) => encodeURIComponent(s.trim().slice(0, 80));
  const olx = (s: string) => `https://www.olx.uz/list/q-${s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60)}/`;
  const what = (ctx.products || ctx.category || ctx.businessName).split(/[,;\n]/)[0];
  if (cc?.iso2 !== "UZ") return cc ? [`https://data.worldbank.org/country/${cc.iso2.toLowerCase()}`] : [];
  switch (topic) {
    case "market":
      return ["https://stat.uz/en/", "https://stat.uz/en/official-statistics/", "https://cbu.uz/en/", olx(what)];
    case "rental":
      return ["https://www.olx.uz/nedvizhimost/kommercheskie-pomeshcheniya/arenda/", olx(`аренда помещения ${(ctx.district ?? ctx.city).replace(/ (sh\.|tumani)$/, "")}`), olx(`аренда ${(ctx.district ?? ctx.city).replace(/ (sh\.|tumani)$/, "")} ${ctx.mahalla ?? ""}`), "https://uybor.uz/", "https://stat.uz/en/"];
    case "costs":
      return [`https://hh.uz/search/vacancy?text=${q(what)}`, olx(`${what} оборудование`), "https://stat.uz/en/", "https://cbu.uz/en/"];
    case "legal":
      return ["https://soliq.uz/", "https://lex.uz/", `https://lex.uz/search/all?query=${q(what)}`, "https://my.gov.uz/en", "https://license.gov.uz/", "https://gov.uz/en"];
  }
}

/**
 * Anti-fabrication gate: anything that cites a URL our system did not actually
 * retrieve in this session is rejected or downgraded to UNKNOWN.
 */
export function validate(out: ResearchOutput, accessed: Map<string, AccessedSource>): Omit<ValidatedResearch, "model"> {
  let rejected = 0;
  const seen = (u?: string | null) => (u ? accessed.get(normUrl(u)) : undefined);
  const findings = out.findings.map((f) => {
    const src = seen(f.sourceUrl);
    if (!src) {
      if (f.value !== null && f.value !== undefined) rejected++;
      return { ...f, value: null, status: "UNKNOWN" as const, sourceUrl: null, note: [f.note, "No retrieved source supports this value."].filter(Boolean).join(" ") };
    }
    if (f.status === "VERIFIED_FACT" && !src.official) return { ...f, status: "ESTIMATE" as const, note: [f.note, `Non-official source (${hostOf(src.url)}).`].filter(Boolean).join(" ") };
    if (f.inputKey && !RESEARCHABLE_KEYS.includes(f.inputKey)) return { ...f, inputKey: null };
    return f;
  });
  const keep = <T>(xs: T[], url: (x: T) => string) => xs.filter((x) => (seen(url(x)) ? true : (rejected++, false)));
  const output: ResearchOutput = {
    summary: out.summary,
    findings,
    competitors: keep(out.competitors, (c) => c.sourceUrl),
    rentals: keep(out.rentals, (r) => r.url),
    legal: keep(out.legal, (l) => l.sourceUrl),
    risks: out.risks.map((r) => ({ ...r, sourceUrls: r.sourceUrls.filter((u) => seen(u)) })),
  };
  // Only sources actually cited by kept items are worth storing.
  const cited = new Set<string>();
  for (const f of output.findings) if (f.sourceUrl) cited.add(normUrl(f.sourceUrl));
  for (const c of output.competitors) cited.add(normUrl(c.sourceUrl));
  for (const r of output.rentals) cited.add(normUrl(r.url));
  for (const l of output.legal) cited.add(normUrl(l.sourceUrl));
  for (const r of output.risks) r.sourceUrls.forEach((u) => cited.add(normUrl(u)));
  const sources = [...accessed.entries()].filter(([k]) => cited.has(k)).map(([, s]) => s);
  return { output, sources, rejected };
}
