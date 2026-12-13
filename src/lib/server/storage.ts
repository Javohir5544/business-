import "server-only";
import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { env } from "./env";
import { db } from "./db";

/**
 * Object storage: local disk in development, any S3-compatible bucket in
 * production (Railway buckets, Cloudflare R2, AWS S3, MinIO) via SigV4, or
 * Postgres itself ("db") on free hosts with neither a disk nor a bucket.
 */
const LOCAL_ROOT = resolve(process.cwd(), "storage");

function safeKey(key: string) {
  if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || key.includes("..")) throw new Error("invalid storage key");
  return key;
}

const hmac = (k: Buffer | string, d: string) => createHmac("sha256", k).update(d).digest();
const hex = (d: Buffer | string) => createHash("sha256").update(d).digest("hex");

async function s3(method: "PUT" | "GET", key: string, body?: Buffer, contentType?: string) {
  const { storageEndpoint: ep, storageBucket: bucket, storageAccessKey: ak, storageSecretKey: sk, storageRegion: region } = env;
  if (!ep || !bucket || !ak || !sk) throw new Error("S3 storage is not configured");
  const url = new URL(`${ep.replace(/\/$/, "")}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const payloadHash = hex(body ?? "");
  const headers: Record<string, string> = { host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const signed = Object.keys(headers).sort();
  const canonical = [method, url.pathname, "", ...signed.map((h) => `${h}:${headers[h]}`), "", signed.join(";"), payloadHash].join("\n");
  const scope = `${date}/${region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, hex(canonical)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${sk}`, date), region), "s3"), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${signature}`;
  const res = await fetch(url, { method, headers, body: body ? new Uint8Array(body) : undefined });
  if (!res.ok) throw new Error(`S3 ${method} ${key} failed: ${res.status} ${await res.text().catch(() => "")}`.slice(0, 500));
  return res;
}

export async function putObject(key: string, data: Buffer, contentType: string) {
  safeKey(key);
  if (env.storageDriver === "s3") return void (await s3("PUT", key, data, contentType));
  if (env.storageDriver === "db") {
    const bytes = new Uint8Array(data);
    return void (await db.storedObject.upsert({ where: { key }, create: { key, data: bytes, contentType }, update: { data: bytes, contentType } }));
  }
  const p = join(LOCAL_ROOT, key);
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, data);
}

export async function getObject(key: string): Promise<Buffer> {
  safeKey(key);
  if (env.storageDriver === "s3") return Buffer.from(await (await s3("GET", key)).arrayBuffer());
  if (env.storageDriver === "db") {
    const row = await db.storedObject.findUnique({ where: { key } });
    if (!row) throw new Error(`object ${key} not found`);
    return Buffer.from(row.data);
  }
  return readFile(join(LOCAL_ROOT, key));
}
