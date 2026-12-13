// Runs migrations, then the web server and the background worker in ONE
// container. For free hosts that offer a single web service (Render free).
// If either process exits, the other is stopped and the container exits so
// the platform restarts it.
import { spawn, spawnSync } from "node:child_process";

const log = (msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), level: "info", msg, ...extra }));

/**
 * Migrations need a direct (non-pooled) connection. If DIRECT_DATABASE_URL is
 * missing or is a Neon pooled URL, derive the direct one: drop "-pooler" from
 * the host and the PgBouncer-only parameters.
 */
function directUrl(raw) {
  if (!raw) return raw;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  if (!u.hostname.includes("-pooler.")) return raw;
  u.hostname = u.hostname.replace("-pooler.", ".");
  for (const p of ["pgbouncer", "connection_limit", "channel_binding"]) u.searchParams.delete(p);
  return u.toString();
}

const direct = directUrl(process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL);
if (direct !== process.env.DIRECT_DATABASE_URL) log("direct_url_derived", { from: process.env.DIRECT_DATABASE_URL ? "pooled DIRECT_DATABASE_URL" : "DATABASE_URL" });
const mig = spawnSync("npx", ["prisma", "migrate", "deploy"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, DIRECT_DATABASE_URL: direct },
});
if (mig.status !== 0) {
  log("migrate_failed", { status: mig.status });
  process.exit(1);
}

// Keep both processes inside a 512 MB instance.
const heap = (mb) => ({ ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --max-old-space-size=${mb}`.trim() });
const children = [
  spawn(process.execPath, [".next/standalone/server.js"], { stdio: "inherit", env: heap(Number(process.env.WEB_HEAP_MB || 200)) }),
  spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "--conditions=react-server", "src/worker/index.ts"], {
    stdio: "inherit",
    env: heap(Number(process.env.WORKER_HEAP_MB || 200)),
  }),
];
const names = ["web", "worker"];

let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 10_000).unref();
  Promise.all(children.map((c) => (c.exitCode !== null ? null : new Promise((r) => c.once("exit", r))))).then(() => process.exit(code));
}

children.forEach((c, i) =>
  c.on("exit", (code, signal) => {
    log("child_exit", { name: names[i], code, signal });
    stopAll(stopping ? 0 : 1);
  }),
);
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => stopAll(0));
log("start_all", { pids: children.map((c) => c.pid) });
