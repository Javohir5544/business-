import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/server/require";
import { getOwnedProject } from "@/lib/server/projects";
import { workspacePayload } from "@/lib/server/workspace";
import { HttpError } from "@/lib/server/errors";
import { Workspace } from "./workspace";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  let project;
  try {
    project = await getOwnedProject(u.id, id);
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  }
  // Round-trip through JSON so the client receives plain data (Decimal/Date safe).
  const initial = JSON.parse(JSON.stringify(await workspacePayload(project)));
  return (
    <Suspense>
      <Workspace initial={initial} locale={u.locale} />
    </Suspense>
  );
}
