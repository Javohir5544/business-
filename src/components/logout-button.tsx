"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <button
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-xl text-ink-2 hover:bg-bg-2 hover:text-ink"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
    >
      <LogOut className="size-[18px]" />
    </button>
  );
}
