import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "../server/env";

let client: GoogleGenAI | null = null;
export function gemini(): GoogleGenAI {
  if (!env.geminiKey) throw new Error("GEMINI_API_KEY missing");
  client ??= new GoogleGenAI({ apiKey: env.geminiKey });
  return client;
}

/** Plain JSON generation (no tools) constrained by a JSON schema. */
export async function geminiJson<T>(system: string, user: string, schema: object): Promise<{ data: T; model: string }> {
  const res = await gemini().models.generateContent({
    model: env.geminiModel,
    contents: user,
    config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: schema },
  });
  const c = res.candidates?.[0];
  if (c?.finishReason && c.finishReason !== "STOP") throw new Error(`Gemini stopped: ${c.finishReason}`);
  const text = res.text ?? "";
  return { data: JSON.parse(text) as T, model: res.modelVersion ?? env.geminiModel };
}

const REDIRECT_HOST = "vertexaisearch.cloud.google.com";

/**
 * Google Search grounding returns redirect links instead of the page URL.
 * Resolve them (only on Google's own redirect host) so sources show the real page.
 */
export async function resolveGroundingUrl(uri: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return null;
  }
  if (u.hostname !== REDIRECT_HOST) return u.protocol === "https:" || u.protocol === "http:" ? uri : null;
  try {
    const r = await fetch(uri, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(8000) });
    const loc = r.headers.get("location");
    await r.body?.cancel();
    if (!loc) return null;
    const target = new URL(loc, uri);
    return target.protocol === "https:" || target.protocol === "http:" ? target.toString() : null;
  } catch {
    return null;
  }
}
