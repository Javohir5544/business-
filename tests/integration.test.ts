/**
 * Database integration tests. They need a reachable PostgreSQL (DATABASE_URL);
 * locally `npm run db:start && npm run db:deploy`. Skipped when unreachable.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/server/db";
import { hashPassword, verifyPassword } from "../src/lib/server/auth";
import { answerMany, answerQuestion, createProject, getOwnedProject, recalculate } from "../src/lib/server/projects";
import { rateLimit } from "../src/lib/server/rate-limit";
import { consumeToken, issueToken, linkTelegramToUser } from "../src/lib/telegram/link";
import { handleUpdate } from "../src/lib/telegram/bot";
import { HttpError } from "../src/lib/server/errors";

const tag = `it-${Date.now().toString(36)}`;
let up = false;
const userIds: string[] = [];
const mkUser = async (email: string | null) => {
  const u = await db.user.create({ data: { email: email ? `${email}+${tag}@abp.test` : null, name: "IT", passwordHash: email ? await hashPassword("integration-pass") : null } });
  userIds.push(u.id);
  return u;
};

before(async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    up = true;
  } catch {
    up = false;
  }
});
after(async () => {
  if (up) {
    await db.telegramAccount.deleteMany({ where: { userId: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.telegramUpdate.deleteMany({ where: { updateId: { gte: BigInt(9_000_000_000) } } }).catch(() => {});
  }
  await db.$disconnect();
});

describe("database integration", () => {
  test("password hashing", async (t) => {
    if (!up) return t.skip("database unavailable");
    const h = await hashPassword("s3cret-pass");
    assert.notEqual(h, "s3cret-pass");
    assert.equal(await verifyPassword("s3cret-pass", h), true);
    assert.equal(await verifyPassword("wrong", h), false);
  });

  test("project data isolation: another user's project is a 404", async (t) => {
    if (!up) return t.skip("database unavailable");
    const a = await mkUser("owner");
    const b = await mkUser("intruder");
    const p = await createProject(a.id, { locale: "en", channel: "WEB" });
    assert.equal((await getOwnedProject(a.id, p.id)).id, p.id);
    await assert.rejects(getOwnedProject(b.id, p.id), (e) => e instanceof HttpError && e.status === 404);
  });

  test("optimistic concurrency: stale version is rejected with 409", async (t) => {
    if (!up) return t.skip("database unavailable");
    const u = await mkUser("concurrency");
    const p = await createProject(u.id, { locale: "en", channel: "WEB" });
    await answerQuestion(p, "business_name", { value: "FIRST" }, "WEB", p.version);
    await assert.rejects(answerQuestion(p, "business_name", { value: "SECOND" }, "WEB", p.version), (e) => e instanceof HttpError && e.status === 409);
    const fresh = await db.businessProject.findUniqueOrThrow({ where: { id: p.id } });
    assert.equal(fresh.name, "FIRST");
  });

  test("answers sync to financial inputs and the engine recalculates", async (t) => {
    if (!up) return t.skip("database unavailable");
    const u = await mkUser("calc");
    let p = await createProject(u.id, { locale: "en", channel: "TELEGRAM" });
    const steps: [string, unknown][] = [["category", "coffee_shop"], ["owns_property", false], ["rent_monthly", "10 mln"], ["daily_customers", "100"], ["avg_check", "25000"], ["operating_days", "30"], ["variable_cost_pct", "30"]];
    for (const [k, v] of steps) {
      await answerQuestion(p, k, { value: v }, "TELEGRAM");
      p = await db.businessProject.findUniqueOrThrow({ where: { id: p.id } });
    }
    const rent = await db.financialInput.findUnique({ where: { projectId_key: { projectId: p.id, key: "monthly.rent" } } });
    assert.equal(Number(rent?.value), 10_000_000);
    assert.equal(rent?.status, "USER_PROVIDED");
    await recalculate(p);
    const res = await db.financialResult.findFirstOrThrow({ where: { projectId: p.id }, orderBy: { createdAt: "desc" } });
    assert.equal((res.result as { year1: { revenue: number } }).year1.revenue, 100 * 25_000 * 30 * 12);
  });

  test("one-form save: required fields are reported, valid form saves everything at once", async (t) => {
    if (!up) return t.skip("database unavailable");
    const u = await mkUser("form");
    const p = await createProject(u.id, { locale: "uz", channel: "WEB" });
    await assert.rejects(
      answerMany(p, { business_name: "CAFE", category: "coffee_shop", country: "Uzbekistan" }, "WEB"),
      (e: unknown) => e instanceof HttpError && e.status === 422 && "city" in ((e.details as { fields: Record<string, string> }).fields),
    );
    await answerMany(
      p,
      {
        business_name: "  CAFE   ONE ", category: "coffee_shop", products_services: "coffee", country: "Uzbekistan", city: "Samarqand viloyati",
        district: "Urgut", mahalla: "", currency: "UZS", investment_available: "200 mln", owns_property: false, rent_monthly: "8 mln",
        daily_customers: "120", avg_check: "20000", operating_days: "30", variable_cost_pct: "35", salaries_monthly: "12 mln", tax_regime: "turnover",
      },
      "WEB",
      p.version,
    );
    const fresh = await db.businessProject.findUniqueOrThrow({ where: { id: p.id } });
    assert.equal(fresh.name, "CAFE ONE");
    assert.equal(fresh.city, "Samarqand viloyati");
    assert.equal(fresh.district, "Urgut");
    assert.equal(fresh.version, p.version + 1);
    const rent = await db.financialInput.findUnique({ where: { projectId_key: { projectId: p.id, key: "monthly.rent" } } });
    assert.equal(Number(rent?.value), 8_000_000);
    assert.equal(rent?.status, "USER_PROVIDED");
    const mahalla = await db.businessInformation.findUnique({ where: { projectId_key: { projectId: p.id, key: "mahalla" } } });
    assert.equal(mahalla?.skipped, true);
  });

  test("rate limiting: fixed window blocks after the limit", async (t) => {
    if (!up) return t.skip("database unavailable");
    const key = `test:${tag}`;
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await rateLimit(key, 3, 60));
    assert.deepEqual(r, [true, true, true, false]);
    await db.rateLimit.deleteMany({ where: { key } });
  });

  test("link tokens are single-use, purpose-bound and expire", async (t) => {
    if (!up) return t.skip("database unavailable");
    const u = await mkUser("token");
    const tok = await issueToken(u.id, "link");
    assert.equal(await consumeToken(tok, "login"), null, "wrong purpose");
    assert.ok(await consumeToken(tok, "link"));
    assert.equal(await consumeToken(tok, "link"), null, "second use");
    const old = await issueToken(u.id, "link");
    await db.telegramLinkToken.updateMany({ where: { userId: u.id, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal(await consumeToken(old, "link"), null, "expired");
    const stored = await db.telegramLinkToken.findMany({ where: { userId: u.id } });
    assert.ok(stored.every((s) => s.tokenHash !== tok && s.tokenHash !== old), "only hashes stored");
  });

  test("linking merges a bot-only (shadow) account's plans into the web account", async (t) => {
    if (!up) return t.skip("database unavailable");
    const web = await mkUser("web");
    const shadow = await mkUser(null);
    const tgId = BigInt(Date.now());
    await db.telegramAccount.create({ data: { telegramUserId: tgId, chatId: tgId, userId: shadow.id, state: {} } });
    const plan = await createProject(shadow.id, { locale: "uz", channel: "TELEGRAM" });
    await linkTelegramToUser(await issueToken(web.id, "link"), { telegramUserId: tgId, chatId: tgId });
    assert.equal((await db.businessProject.findUniqueOrThrow({ where: { id: plan.id } })).userId, web.id);
    assert.equal(await db.user.findUnique({ where: { id: shadow.id } }), null);
    assert.equal((await db.telegramAccount.findUniqueOrThrow({ where: { telegramUserId: tgId } })).userId, web.id);
  });

  test("linking never hijacks a Telegram identity owned by another real account", async (t) => {
    if (!up) return t.skip("database unavailable");
    const a = await mkUser("first");
    const b = await mkUser("second");
    const tgId = BigInt(Date.now() + 7);
    await db.telegramAccount.create({ data: { telegramUserId: tgId, chatId: tgId, userId: a.id, state: {} } });
    await assert.rejects(linkTelegramToUser(await issueToken(b.id, "link"), { telegramUserId: tgId, chatId: tgId }), (e) => e instanceof HttpError && e.status === 409);
  });

  test("webhook updates are processed exactly once", async (t) => {
    if (!up) return t.skip("database unavailable");
    const id = 9_000_000_000 + Math.floor(Math.random() * 1e6);
    const upd = { update_id: id, message: { message_id: 1, date: 1, chat: { id: 1, type: "private" }, from: { id: 1, is_bot: false, first_name: "T" }, text: "/help" } };
    assert.equal(await handleUpdate(upd as never), true);
    assert.equal(await handleUpdate(upd as never), false);
  });
});
