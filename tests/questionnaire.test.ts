import { test } from "node:test";
import assert from "node:assert/strict";
import { CORE_QUESTIONS, nextQuestion, parseNumber, progress, questionsFor, validateAnswer } from "../src/lib/questionnaire/questions";

const q = (key: string) => questionsFor({ category: "coffee_shop", owns_property: false, has_loan: true }).find((x) => x.key === key)!;

test("parseNumber handles spaces, separators and magnitude suffixes", () => {
  assert.equal(parseNumber("12 000 000"), 12_000_000);
  assert.equal(parseNumber("12,000,000"), 12_000_000);
  assert.equal(parseNumber("12,5"), 12.5);
  assert.equal(parseNumber("1.5 mln"), 1_500_000);
  assert.equal(parseNumber("3 млн"), 3_000_000);
  assert.equal(parseNumber("500k"), 500_000);
  assert.equal(parseNumber("2 mlrd"), 2_000_000_000);
  assert.equal(parseNumber("abc"), null);
  assert.equal(parseNumber(""), null);
});

test("first question asks for the business name with the CAPITAL LETTERS hint, lowercase is accepted", () => {
  const first = nextQuestion({})!;
  assert.equal(first.key, "business_name");
  assert.match(first.hint!.en, /CAPITAL LETTERS/);
  assert.deepEqual(validateAnswer(first, "bean & brew"), { ok: true, value: "bean & brew" });
});

test("validation: money, percent, choice, yes/no, date", () => {
  const money = q("rent_monthly");
  assert.equal(validateAnswer(money, "-5").ok, false);
  assert.deepEqual(validateAnswer(money, "12 mln"), { ok: true, value: 12_000_000 });
  const pct = q("variable_cost_pct");
  assert.equal(validateAnswer(pct, "140").ok, false);
  assert.deepEqual(validateAnswer(pct, "32"), { ok: true, value: 32 });
  const cat = CORE_QUESTIONS.find((x) => x.key === "category")!;
  assert.equal(validateAnswer(cat, "not-a-category").ok, false);
  assert.deepEqual(validateAnswer(cat, "coffee_shop"), { ok: true, value: "coffee_shop" });
  const own = CORE_QUESTIONS.find((x) => x.key === "owns_property")!;
  assert.deepEqual(validateAnswer(own, "ha"), { ok: true, value: true });
  assert.deepEqual(validateAnswer(own, "нет"), { ok: true, value: false });
  const date = CORE_QUESTIONS.find((x) => x.key === "launch_date")!;
  assert.equal(validateAnswer(date, "2027-13").ok, false);
  assert.equal(validateAnswer(date, "2027-04").ok, true);
});

test("owned property: no rent questions, maintenance instead", () => {
  const owned = questionsFor({ category: "coffee_shop", owns_property: true }).map((x) => x.key);
  assert.ok(!owned.includes("rent_monthly"));
  assert.ok(!owned.includes("rent_deposit_months"));
  const rented = questionsFor({ category: "coffee_shop", owns_property: false }).map((x) => x.key);
  assert.ok(rented.includes("rent_monthly"));
});

test("category drives the revenue questions", () => {
  const cafe = questionsFor({ category: "coffee_shop" }).map((x) => x.key);
  assert.ok(cafe.includes("daily_customers") && cafe.includes("avg_check"));
  const shop = questionsFor({ category: "online_store" }).map((x) => x.key);
  assert.ok(!shop.includes("daily_customers"));
});

test("progress reaches 100% only when every applicable question is answered or skipped", () => {
  const answers: Record<string, unknown> = {};
  assert.equal(progress(answers).total, 0);
  for (let i = 0; i < 100; i++) {
    const n = nextQuestion(answers);
    if (!n) break;
    answers[n.key] = n.type === "choice" ? n.options![0].value : n.type === "yesno" ? false : null;
  }
  assert.equal(nextQuestion(answers), null);
  assert.equal(progress(answers).total, 100);
});

test("Uzbekistan: region → district of that region → mahalla; other countries get free text", async () => {
  const { UZ_REGIONS } = await import("../src/lib/questionnaire/uz-locations");
  assert.equal(UZ_REGIONS.length, 14); // 12 regions + Karakalpakstan + Tashkent city
  const base = { business_name: "X", category: "coffee_shop", products_services: "coffee" };
  for (const country of ["Uzbekistan", "O‘zbekiston", "Узбекистан"]) {
    const region = nextQuestion({ ...base, country })!;
    assert.equal(region.key, "city");
    assert.equal(region.type, "choice");
    assert.equal(region.options!.length, 14);
  }
  const district = nextQuestion({ ...base, country: "Uzbekistan", city: "Samarqand viloyati" })!;
  assert.equal(district.key, "district");
  assert.ok(district.required);
  assert.ok(district.options!.some((o) => o.value === "Urgut"));
  assert.ok(!district.options!.some((o) => o.value === "Chilonzor"));
  assert.deepEqual(validateAnswer(district, "Yangi qishloq"), { ok: true, value: "Yangi qishloq" }); // not in list: still accepted
  assert.equal(nextQuestion({ ...base, country: "Uzbekistan", city: "Samarqand viloyati", district: "Urgut" })!.key, "mahalla");

  const abroad = nextQuestion({ ...base, country: "Kazakhstan" })!;
  assert.equal(abroad.key, "city");
  assert.equal(abroad.type, "text");
  assert.ok(!questionsFor({ ...base, country: "Kazakhstan" }).some((x) => x.key === "mahalla"));
});
