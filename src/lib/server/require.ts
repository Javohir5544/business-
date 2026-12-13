import "server-only";
import { redirect } from "next/navigation";
import { getSessionUser } from "./auth";

export async function requireUser() {
  const u = await getSessionUser();
  if (!u) redirect("/login");
  return u;
}
