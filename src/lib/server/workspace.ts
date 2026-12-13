import "server-only";
import type { BusinessProject } from "@prisma/client";
import { db } from "./db";
import { analyse, questionnaireState, recalculate } from "./projects";
import { feasibility } from "../finance/verdict";
import { features } from "./env";

/** Everything the web workspace needs in one payload (owner already verified). */
export async function workspacePayload(project: BusinessProject) {
  await recalculate(project);
  const [q, analysis, inputs, scenarios, risks, research, competitors, rentals, sources, versions, reports, jobs] = await Promise.all([
    questionnaireState(project),
    analyse(project),
    db.financialInput.findMany({ where: { projectId: project.id }, include: { source: { select: { id: true, url: true, title: true, publisher: true, isOfficial: true } } }, orderBy: [{ group: "asc" }, { key: "asc" }] }),
    db.financialScenario.findMany({ where: { projectId: project.id } }),
    db.riskAssessment.findMany({ where: { projectId: project.id }, orderBy: [{ origin: "desc" }, { createdAt: "asc" }] }),
    db.marketResearch.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.competitor.findMany({ where: { projectId: project.id }, include: { source: { select: { url: true } } } }),
    db.rentalListing.findMany({ where: { projectId: project.id }, orderBy: { pricePerSqm: "asc" } }),
    db.researchSource.findMany({ where: { projectId: project.id }, orderBy: [{ isOfficial: "desc" }, { accessedAt: "desc" }] }),
    db.businessPlanVersion.findMany({ where: { projectId: project.id }, select: { id: true, version: true, label: true, channel: true, createdAt: true }, orderBy: { version: "desc" } }),
    db.generatedReport.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.backgroundJob.findMany({ where: { projectId: project.id, status: { in: ["QUEUED", "RUNNING"] } }, select: { id: true, type: true, status: true, payload: true, createdAt: true } }),
  ]);
  const fresh = await db.businessProject.findUniqueOrThrow({ where: { id: project.id } });
  return {
    project: fresh,
    questionnaire: { answers: q.answers, next: q.next, progress: q.progress, questions: q.questions },
    analysis,
    verdict: feasibility(analysis.result, analysis.extraMissing.length, analysis.fundingGap),
    inputs: inputs.map((i) => ({ ...i, value: i.value === null ? null : Number(i.value) })),
    scenarios,
    risks,
    research,
    competitors,
    rentals: rentals.map((r) => ({ ...r, areaSqm: r.areaSqm && Number(r.areaSqm), monthlyPrice: r.monthlyPrice && Number(r.monthlyPrice), pricePerSqm: r.pricePerSqm && Number(r.pricePerSqm) })),
    sources,
    versions,
    reports,
    jobs,
    features: { ai: features.ai(), telegram: features.telegram() },
  };
}
export type WorkspacePayload = Awaited<ReturnType<typeof workspacePayload>>;
