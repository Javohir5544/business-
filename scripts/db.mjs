// Local development PostgreSQL 17 using the binaries shipped in the
// `embedded-postgres` npm package. pg_ctl is used directly because on Windows
// it drops administrator privileges (postgres.exe refuses to run as admin).
//
//   npm run db:start   start (initialises the cluster on first run)
//   npm run db:stop    stop
//   npm run db:status  status
//
// Production: point DATABASE_URL at a managed PostgreSQL and ignore this script.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";

const platformPkg = {
  win32: "@embedded-postgres/windows-x64",
  darwin: process.arch === "arm64" ? "@embedded-postgres/darwin-arm64" : "@embedded-postgres/darwin-x64",
  linux: process.arch === "arm64" ? "@embedded-postgres/linux-arm64" : "@embedded-postgres/linux-x64",
}[process.platform];
const binDir = join(dirname(fileURLToPath(import.meta.url)), "..", "node_modules", platformPkg, "native", "bin");
const exe = (n) => join(binDir, process.platform === "win32" ? `${n}.exe` : n);

// Keep the data dir outside OneDrive/Dropbox folders: sync clients corrupt live DB files.
const dataDir = process.env.ABP_PGDATA || join(homedir(), ".abp", "pgdata");
const port = String(process.env.ABP_PGPORT || 5434);
const logFile = join(dirname(dataDir), "postgres.log");
const cmd = process.argv[2] || "start";

const run = (bin, args, opts = {}) => execFileSync(exe(bin), args, { stdio: "inherit", ...opts });

if (cmd === "start") {
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    mkdirSync(dataDir, { recursive: true });
    const pw = join(tmpdir(), `abp-pw-${process.pid}`);
    writeFileSync(pw, "abp_dev_password\n");
    try {
      run("initdb", ["-D", dataDir, "-U", "abp", `--pwfile=${pw}`, "-A", "scram-sha-256", "-E", "UTF8", "--locale=C"]);
    } finally {
      rmSync(pw, { force: true });
    }
  }
  try {
    execFileSync(exe("pg_ctl"), ["status", "-D", dataDir], { stdio: "ignore" });
    console.log(`[abp-db] already running on 127.0.0.1:${port}`);
  } catch {
    // stdio ignored: the detached server would otherwise keep our pipes open
    run("pg_ctl", ["start", "-w", "-D", dataDir, "-l", logFile, "-o", `-p ${port} -c listen_addresses=127.0.0.1`], { stdio: "ignore" });
    console.log(`[abp-db] PostgreSQL ready on 127.0.0.1:${port} (data: ${dataDir}, log: ${logFile})`);
  }
} else if (cmd === "stop") {
  run("pg_ctl", ["stop", "-D", dataDir, "-m", "fast"]);
} else if (cmd === "status") {
  run("pg_ctl", ["status", "-D", dataDir]);
} else {
  console.error("usage: node scripts/db.mjs start|stop|status");
  process.exit(1);
}
