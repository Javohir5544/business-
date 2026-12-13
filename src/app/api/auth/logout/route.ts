import { open, json } from "@/lib/server/http";
import { destroySession } from "@/lib/server/auth";

export const POST = open(async () => {
  await destroySession();
  return json({ ok: true });
});
