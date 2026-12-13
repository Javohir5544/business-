import { test } from "node:test";
import assert from "node:assert/strict";
import { validate, type AccessedSource, type ResearchOutput } from "../src/lib/research/ai-research";
import { isOfficial, normUrl } from "../src/lib/research/domains";

const src = (url: string, official = isOfficial(url)): [string, AccessedSource] => [normUrl(url), { url, title: null, pageAge: null, fetched: true, official }];
const accessed = new Map([src("https://stat.uz/en/press-center/news"), src("https://www.olx.uz/d/obyavlenie/office-1")]);

const out = (o: Partial<ResearchOutput>): ResearchOutput => ({ summary: "", findings: [], competitors: [], rentals: [], legal: [], risks: [], ...o });

test("official domains are recognised", () => {
  assert.equal(isOfficial("https://stat.uz/x"), true);
  assert.equal(isOfficial("https://lex.uz/docs/1"), true);
  assert.equal(isOfficial("https://www.olx.uz/x"), false);
});

test("a value whose source was never retrieved becomes UNKNOWN with no value", () => {
  const r = validate(out({ findings: [{ metric: "Avg rent", value: 99, status: "VERIFIED_FACT", sourceUrl: "https://made-up.example/page", confidence: "high" }] }), accessed);
  assert.equal(r.output.findings[0].status, "UNKNOWN");
  assert.equal(r.output.findings[0].value, null);
  assert.equal(r.rejected, 1);
});

test("VERIFIED_FACT from a non-official site is downgraded to ESTIMATE", () => {
  const r = validate(out({ findings: [{ metric: "Rent", value: 10, status: "VERIFIED_FACT", sourceUrl: "https://www.olx.uz/d/obyavlenie/office-1", confidence: "medium" }] }), accessed);
  assert.equal(r.output.findings[0].status, "ESTIMATE");
  assert.equal(r.output.findings[0].value, 10);
});

test("official retrieved source keeps VERIFIED_FACT", () => {
  const r = validate(out({ findings: [{ metric: "CPI", value: 8.8, status: "VERIFIED_FACT", sourceUrl: "https://stat.uz/en/press-center/news", confidence: "high" }] }), accessed);
  assert.equal(r.output.findings[0].status, "VERIFIED_FACT");
  assert.equal(r.sources.length, 1);
});

test("competitors, listings and legal items without a retrieved source are dropped", () => {
  const r = validate(
    out({
      competitors: [{ name: "Real", sourceUrl: "https://www.olx.uz/d/obyavlenie/office-1" }, { name: "Invented", sourceUrl: "https://nowhere.example" }],
      rentals: [{ title: "Fake listing", url: "https://nowhere.example/2" }],
      legal: [{ requirement: "License", sourceUrl: "https://nowhere.example/3", needsProfessionalVerification: true }],
    }),
    accessed,
  );
  assert.deepEqual(r.output.competitors.map((c) => c.name), ["Real"]);
  assert.equal(r.output.rentals.length, 0);
  assert.equal(r.output.legal.length, 0);
  assert.equal(r.rejected, 3);
});

test("input keys outside the researchable allow-list are stripped", () => {
  const r = validate(out({ findings: [{ metric: "x", value: 1, status: "ESTIMATE", inputKey: "startup.equipment", sourceUrl: "https://www.olx.uz/d/obyavlenie/office-1", confidence: "low" }] }), accessed);
  assert.equal(r.output.findings[0].inputKey, null);
});
