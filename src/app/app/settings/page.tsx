import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/require";
import { features } from "@/lib/server/env";
import { tr } from "@/lib/i18n";
import { W } from "@/lib/web-i18n";
import { SettingsForm } from "./settings-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const u = await requireUser();
  const full = await db.user.findUniqueOrThrow({
    where: { id: u.id },
    select: { email: true, name: true, locale: true, currency: true, passwordHash: true, profile: true, telegram: { select: { username: true, firstName: true, linkedAt: true } } },
  });
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="font-display text-4xl tracking-tight">{tr(W.settings, u.locale)}</h1>
      <SettingsForm
        locale={u.locale}
        telegramEnabled={features.telegram()}
        user={{
          email: full.email,
          name: full.name ?? "",
          locale: full.locale,
          currency: full.currency,
          hasPassword: Boolean(full.passwordHash),
          country: full.profile?.country ?? "",
          city: full.profile?.city ?? "",
          telegram: full.telegram ? { username: full.telegram.username, firstName: full.telegram.firstName, linkedAt: full.telegram.linkedAt?.toISOString() ?? null } : null,
        }}
      />
    </div>
  );
}
