import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { log } from "./logger";
import { getSessionUser, type SessionUser } from "./auth";

import { HttpError } from "./errors";
export { HttpError };

const replacer = (_k: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);
export const json = (data: unknown, status = 200) =>
  new NextResponse(JSON.stringify(data, replacer), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  return schema.parse(raw);
}

export const clientIp = (req: NextRequest | Request) =>
  (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "").trim() || null;

type Ctx<P> = { req: NextRequest; params: P; user: SessionUser };
type PublicCtx<P> = { req: NextRequest; params: P; user: SessionUser | null };

function handleError(err: unknown, req: NextRequest) {
  if (err instanceof HttpError) return json({ error: err.code, message: err.message, details: err.details }, err.status);
  if (err instanceof ZodError) return json({ error: "validation_error", issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, 400);
  log.error("api_error", { err, path: req.nextUrl.pathname, method: req.method });
  return json({ error: "internal_error" }, 500);
}

/** Authenticated route: rejects with 401 when there is no valid session. */
export function authed<P = Record<string, string>>(fn: (c: Ctx<P>) => Promise<Response>) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      const user = await getSessionUser();
      if (!user) throw new HttpError(401, "unauthorized");
      return await fn({ req, params: await ctx.params, user });
    } catch (err) {
      return handleError(err, req);
    }
  };
}

export function open<P = Record<string, string>>(fn: (c: PublicCtx<P>) => Promise<Response>) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      return await fn({ req, params: await ctx.params, user: await getSessionUser() });
    } catch (err) {
      return handleError(err, req);
    }
  };
}
