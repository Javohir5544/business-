"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client-api";

/** Creates a project via the API (POST, never on GET prefetch) and opens its workspace. */
export default function NewProject() {
  const router = useRouter();
  const started = useRef(false);
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api<{ id: string }>("/api/projects", { body: {} })
      .then((p) => router.replace(`/app/projects/${p.id}?section=info`))
      .catch(() => setErr(true));
  }, [router]);
  return (
    <div className="grid min-h-[50vh] place-items-center">
      {err ? <p className="text-neg">Could not create the project. Please retry.</p> : <div className="skeleton h-40 w-full max-w-xl" />}
    </div>
  );
}
