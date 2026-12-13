// HTTP end-to-end check against a running server (local or deployed test environment).
//   BASE_URL=http://localhost:3100 npm run test:e2e
// Creates two throwaway accounts on that server, exercises the API, then deletes both.
import { randomBytes } from "node:crypto";

const BASE = (process.env.BASE_URL ?? "http://localhost:3100").replace(/\/$/, "");
let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
};

function client() {
  let cookie = "";
  return async (path, { method = "GET", body, raw = false } = {}) => {
    const res = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    if (raw) return res;
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  };
}

const pass = `E2e-${randomBytes(8).toString("hex")}`;
const a = client();
const b = client();
const emailA = `e2e-a-${Date.now()}@abp.test`;
const emailB = `e2e-b-${Date.now()}@abp.test`;

const h = await a("/api/health");
check("health endpoint", h.status === 200 && h.json?.database === "ok", JSON.stringify(h.json?.integrations));
check("API rejects anonymous access", (await client()("/api/projects")).status === 401);
const page = await client()("/app", { raw: true });
check("app pages redirect to login", page.status === 307 && (page.headers.get("location") ?? "").includes("/login"));

check("register A", (await a("/api/auth/register", { method: "POST", body: { email: emailA, password: pass, name: "E2E A", locale: "en" } })).status < 300);
check("register B", (await b("/api/auth/register", { method: "POST", body: { email: emailB, password: pass, locale: "ru" } })).status < 300);
check("duplicate email rejected", (await client()("/api/auth/register", { method: "POST", body: { email: emailA, password: pass } })).status === 409);
check("wrong password rejected", (await client()("/api/auth/login", { method: "POST", body: { email: emailA, password: "wrong-password" } })).status === 401);
check("session /me", (await a("/api/auth/me")).json?.email === emailA);

const created = await a("/api/projects", { method: "POST", body: {} });
const id = created.json?.project?.id ?? created.json?.id;
check("create project", created.status === 201 && Boolean(id));

let ws = (await a(`/api/projects/${id}`)).json;
check("first question asks for business name", ws?.questionnaire?.next?.key === "business_name");
const answers = [["business_name", "E2E CAFE"], ["category", "coffee_shop"], ["owns_property", true], ["daily_customers", "80"], ["avg_check", "30000"], ["operating_days", "30"], ["variable_cost_pct", "35"]];
for (const [key, value] of answers) {
  ws = (await a(`/api/projects/${id}`)).json;
  const r = await a(`/api/projects/${id}/answers`, { method: "POST", body: { key, value, version: ws.project.version } });
  check(`answer ${key}`, r.status === 200, r.status === 200 ? "" : r.text);
}
ws = (await a(`/api/projects/${id}`)).json;
check("revenue computed from formula", ws.analysis.result.year1.revenue === 80 * 30000 * 30 * 12, String(ws.analysis.result.year1.revenue));
check("owned property: no rent line", !ws.analysis.result.monthlyExpenseStructure.some((x) => x.key === "monthly.rent"));

const stale = await a(`/api/projects/${id}/inputs`, { method: "PUT", body: { key: "monthly.utilities", value: 1, version: ws.project.version - 1 } });
check("stale version → 409 conflict", stale.status === 409);
const ok = await a(`/api/projects/${id}/inputs`, { method: "PUT", body: { key: "monthly.utilities", value: 2000000, version: ws.project.version } });
check("edit input + recalculate", ok.status === 200);

check("other user cannot read the project", (await b(`/api/projects/${id}`)).status === 404);
check("other user cannot edit the project", (await b(`/api/projects/${id}/inputs`, { method: "PUT", body: { key: "monthly.utilities", value: 1 } })).status === 404);

const exp = await a(`/api/projects/${id}/export?format=json`, { raw: true });
check("JSON export", exp.status === 200 && (exp.headers.get("content-type") ?? "").includes("json"));
const csv = await a(`/api/projects/${id}/export?format=csv`, { raw: true });
check("CSV export", csv.status === 200 && (csv.headers.get("content-type") ?? "").includes("csv"));

check("webhook rejects missing secret", (await client()("/api/telegram/webhook", { method: "POST", body: { update_id: 1 } })).status === 403);

for (const [c, name] of [[a, "A"], [b, "B"]]) {
  const d = await c("/api/account", { method: "DELETE", body: { confirm: "DELETE", password: pass } });
  check(`delete account ${name}`, d.status === 200);
}
check("deleted session is gone", (await a("/api/auth/me")).status === 401);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll end-to-end checks passed");
process.exit(failures ? 1 : 0);
