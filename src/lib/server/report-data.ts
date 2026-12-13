import "server-only";
import type { BusinessProject } from "@prisma/client";
import { db } from "./db";
import { analyse, loadAnswers, recalculate } from "./projects";
import { feasibility } from "../finance/verdict";
import type { Narrative } from "../ai/narrative";
import { CATEGORIES } from "../questionnaire/questions";
import type { Locale } from "../i18n";

/**
 * One assembled view of a plan. The web report, the PDF, the JSON export and
 * the Telegram summary all render from this object, so they always agree.
 */
export async function buildReportData(project: BusinessProject) {
  await recalculate(project); // no-op when inputs are unchanged
  const fresh = await db.businessProject.findUniqueOrThrow({ where: { id: project.id } });
  const [analysis, answers, inputs, risks, research, competitors, rentals, sources] = await Promise.all([
    analyse(fresh),
    loadAnswers(fresh.id),
    db.financialInput.findMany({ where: { projectId: fresh.id }, include: { source: { select: { url: true, title: true, publisher: true } } }, orderBy: [{ group: "asc" }, { key: "asc" }] }),
    db.riskAssessment.findMany({ where: { projectId: fresh.id }, orderBy: [{ origin: "desc" }, { createdAt: "asc" }] }),
    db.marketResearch.findMany({ where: { projectId: fresh.id, status: "SUCCEEDED" }, orderBy: { completedAt: "desc" } }),
    db.competitor.findMany({ where: { projectId: fresh.id }, include: { source: { select: { url: true } } } }),
    db.rentalListing.findMany({ where: { projectId: fresh.id }, orderBy: { pricePerSqm: "asc" } }),
    db.researchSource.findMany({ where: { projectId: fresh.id }, orderBy: [{ isOfficial: "desc" }, { accessedAt: "desc" }] }),
  ]);
  // Latest successful run per topic.
  const latestByTopic = new Map<string, (typeof research)[number]>();
  for (const r of research) if (!latestByTopic.has(r.topic)) latestByTopic.set(r.topic, r);
  const verdict = feasibility(analysis.result, analysis.extraMissing.length, analysis.fundingGap);
  const category = CATEGORIES.find((c) => c.value === fresh.category);
  return {
    generatedAt: new Date().toISOString(),
    project: fresh,
    categoryLabel: category ? category.label[fresh.locale as Locale] : fresh.category,
    answers,
    inputs: inputs.map((i) => ({ ...i, value: i.value === null ? null : Number(i.value) })),
    analysis,
    verdict,
    risks,
    research: Object.fromEntries(latestByTopic),
    competitors,
    rentals: rentals.map((r) => ({ ...r, areaSqm: r.areaSqm === null ? null : Number(r.areaSqm), monthlyPrice: r.monthlyPrice === null ? null : Number(r.monthlyPrice), pricePerSqm: r.pricePerSqm === null ? null : Number(r.pricePerSqm) })),
    sources,
    narrative: (fresh.narrative as Narrative | null) ?? null,
  };
}
export type ReportData = Awaited<ReturnType<typeof buildReportData>>;

/** Compact facts handed to the narrative writer (numbers only from the engine). */
export function narrativeFacts(d: ReportData) {
  const r = d.analysis.result;
  return {
    business: { name: d.project.name, category: d.categoryLabel, country: d.project.country, city: d.project.city, district: d.project.district, currency: d.project.currency },
    answers: d.answers,
    verdict: d.verdict,
    startupTotal: r.startup.total,
    startupItems: r.startup.items,
    year1: r.year1,
    breakEven: r.breakEven,
    payback: r.payback,
    years: r.years.map((y) => ({ period: y.period, revenue: y.revenue, netProfit: y.netProfit })),
    scenarios: d.analysis.scenarios,
    missingInputs: [...r.completeness.missing, ...d.analysis.extraMissing],
    fundingGap: d.analysis.fundingGap,
    research: Object.fromEntries(Object.entries(d.research).map(([k, v]) => [k, v.summary])),
    competitors: d.competitors.map((c) => ({ name: c.name, priceInfo: c.priceInfo })),
    risks: d.risks.map((x) => ({ title: x.title, probability: x.probability, impact: x.impact })),
  };
}
