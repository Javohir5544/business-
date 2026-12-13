import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveGroundingUrl } from "../src/lib/ai/gemini";

test("plain http(s) grounding URLs are kept without a request", async () => {
  assert.equal(await resolveGroundingUrl("https://stat.uz/en/official-statistics"), "https://stat.uz/en/official-statistics");
});

test("non-web schemes and garbage are rejected", async () => {
  assert.equal(await resolveGroundingUrl("javascript:alert(1)"), null);
  assert.equal(await resolveGroundingUrl("file:///etc/passwd"), null);
  assert.equal(await resolveGroundingUrl("not a url"), null);
});
