import { Suspense } from "react";
import { AuthForm } from "../auth-form";
import { getLocale } from "@/lib/server/locale";
import { tr } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";

export default async function Page() {
  const L = await getLocale();
  return (
    <>
      <h1 className="mb-6 font-display text-3xl tracking-tight">{tr(W.resetPassword, L)}</h1>
      <Suspense>
        <AuthForm mode="forgot" locale={L} />
      </Suspense>
    </>
  );
}
