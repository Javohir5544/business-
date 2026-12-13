import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/server/require";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <AppShell locale={u.locale} userName={u.name ?? u.email ?? "Telegram user"}>
      {children}
    </AppShell>
  );
}
