import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../server/env";
import { geminiJson } from "./gemini";
import type { Locale } from "../i18n";

const LANG: Record<Locale, string> = { uz: "Uzbek (Latin script)", ru: "Russian", en: "English" };

export const NARRATIVE_SECTIONS = [
  "executiveSummary",
  "businessOverview",
  "productsServices",
  "targetMarket",
  "operationalPlan",
  "supplierStrategy",
  "staffing",
  "marketingStrategy",
  "implementationTimeline",
] as const;
export type Narrative = Record<(typeof NARRATIVE_SECTIONS)[number], string>;

const schema = {
  type: "object",
  additionalProperties: false,
  required: [...NARRATIVE_SECTIONS],
  properties: Object.fromEntries(NARRATIVE_SECTIONS.map((k) => [k, { type: "string" }])),
};

/** JSON generation through whichever provider is configured. Returns null when AI is off or the model declined. */
async function generateJson<T>(system: string, user: string, jsonSchema: { [k: string]: unknown }, effort: "low" | "medium"): Promise<{ data: T; model: string } | null> {
  if (env.aiProvider === "gemini") {
    if (!env.geminiKey) return null;
    return geminiJson<T>(system, user, jsonSchema);
  }
  if (!env.anthropicKey) return null;
  const client = new Anthropic({ apiKey: env.anthropicKey });
  const res = await client.beta.messages.create({
    model: env.aiModel,
    max_tokens: effort === "low" ? 4000 : 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort, format: { type: "json_schema", schema: jsonSchema } },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (res.stop_reason === "refusal") return null;
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return { data: JSON.parse(text) as T, model: res.model };
}

/**
 * Writes the prose sections of the plan. The model receives the calculated
 * figures and research summaries as data and must not introduce new numbers.
 */
export async function writeNarrative(locale: Locale, facts: unknown): Promise<{ narrative: Narrative; model: string }> {
  const system = `You are an experienced business consultant writing sections of a professional business plan in ${LANG[locale]}.
Strict rules:
- Use ONLY the figures in the provided data. Never introduce a new number, price, percentage, market size or source. If something is unknown in the data, say it is unknown and what to do to find out.
- Keep the evidence labels honest: user-provided data is the owner's own estimate; research findings carry their own status.
- Each section: 1–3 short paragraphs of plain prose (no markdown headings). implementationTimeline: a numbered list of steps with relative weeks before/after launch.
- executiveSummary must state the feasibility verdict exactly as given and its reasons.`;
  const configured = env.aiProvider === "gemini" ? env.geminiKey : env.anthropicKey;
  if (!configured) throw new Error(`AI is not configured (${env.aiProvider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"} missing)`);
  const res = await generateJson<Narrative>(system, `Plan data (JSON):\n${JSON.stringify(facts)}`, schema, "medium");
  if (!res) throw new Error("Narrative request declined by the model");
  return { narrative: res.data, model: res.model };
}

/** Adaptive questionnaire for categories without a built-in one. */
export async function adaptiveQuestions(locale: Locale, description: string) {
  const qSchema = {
    type: "object",
    additionalProperties: false,
    required: ["questions"],
    properties: {
      questions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["key", "type", "prompt_uz", "prompt_ru", "prompt_en"],
          properties: {
            key: { type: "string" },
            type: { type: "string", enum: ["text", "number", "money", "percent"] },
            prompt_uz: { type: "string" },
            prompt_ru: { type: "string" },
            prompt_en: { type: "string" },
          },
        },
      },
    },
  };
  type Q = { questions: { key: string; type: string; prompt_uz: string; prompt_ru: string; prompt_en: string }[] };
  const res = await generateJson<Q>(
    "You design short, relevant intake questionnaires for business planning. Return 3–6 operational questions specific to the described business that are NOT about: name, location, rent, salaries, equipment, startup costs, taxes, loans, customers per month, price per client or variable cost % (those are asked already). Keys are snake_case ASCII.",
    `Business description: ${description}\nPrimary user language: ${LANG[locale]}`,
    qSchema,
    "low",
  );
  if (!res) return [];
  return res.data.questions.slice(0, 6).map((q) => ({
    key: `x_${q.key.replace(/[^a-z0-9_]/gi, "").toLowerCase().slice(0, 40)}`,
    type: q.type as "text" | "number" | "money" | "percent",
    section: "profile" as const,
    prompt: { uz: q.prompt_uz, ru: q.prompt_ru, en: q.prompt_en },
    allowZero: true,
  }));
}
