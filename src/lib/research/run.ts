import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "../server/db";
import { log } from "../server/logger";
import { features } from "../server/env";
import { loadAnswers, loadInputs, recalculate } from "../server/projects";
import { cbuRate, worldBankIndicators, type OfficialFact } from "./official";
import { runAiResearch, type ResearchTopic } from "./ai-research";
import { hostOf, isOfficial } from "./domains";

export type AnyTopic = ResearchTopic | "official";
export const TOPICS: AnyTopic[] = ["official", "market", "rental", "costs", "legal"];

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

async function upsertSource(projectId: string, researchId: string, s: { url: string; title?: string | null; publisher?: string | null; publishedAt?: string | null; geography?: string | null; official?: boolean }) {
  return db.researchSource.upsert({
    where: { projectId_url: { projectId, url: s.url } },
    create: {
      projectId,
      researchId,
      url: s.url,
      title: s.title?.slice(0, 500) ?? null,
      publisher: s.publisher ?? hostOf(s.url),
      isOfficial: s.official ?? isOfficial(s.url),
      accessedAt: new Date(),
      publishedAt: s.publishedAt ?? null,
      geographicCoverage: s.geography ?? null,
    },
    update: { researchId, accessedAt: new Date(), ...(s.title ? { title: s.title.slice(0, 500) } : {}), ...(s.publishedAt ? { publishedAt: s.publishedAt } : {}) },
  });
}

/** Apply a researched value only where the plan has no user value yet. */
async function applyIfUnknown(projectId: string, key: string, value: number, status: "VERIFIED_FACT" | "OBSERVED_MARKET_OFFER", sourceId: string | null, note: string, meta: { label: string; group: string; unit?: string }) {
  const cur = await db.financialInput.findUnique({ where: { projectId_key: { projectId, key } } });
  if (cur && cur.status !== "UNKNOWN" && cur.status !== "OBSERVED_MARKET_OFFER" && cur.status !== "VERIFIED_FACT") return false;
  await db.financialInput.upsert({
    where: { projectId_key: { projectId, key } },
    create: { projectId, key, value, status, sourceId, note, label: meta.label, group: meta.group, unit: meta.unit },
    update: { value, status, sourceId, note },
  });
  return true;
}

export async function runResearch(projectId: string, topic: AnyTopic) {
  const project = await db.businessProject.findUniqueOrThrow({ where: { id: projectId } });
  const research = await db.marketResearch.create({ data: { projectId, topic, status: "RUNNING", startedAt: new Date() } });
  try {
    const answers = await loadAnswers(projectId);
    const inputs = await loadInputs(projectId);
    const applied: string[] = [];

    if (topic === "official") {
      const facts: OfficialFact[] = [];
      for (const ccy of ["USD", "EUR", "RUB"]) {
        try {
          const f = await cbuRate(ccy);
          if (f) facts.push(f);
        } catch (err) {
          log.warn("cbu_failed", { err, ccy });
        }
      }
      facts.push(...(await worldBankIndicators(project.country)));
      const findings = [];
      for (const f of facts) {
        const src = await upsertSource(projectId, research.id, { url: f.url, title: f.sourceName, publisher: f.publisher, publishedAt: f.publishedAt, geography: f.geography, official: true });
        findings.push({ metric: f.metric, value: f.value, unit: f.unit, currency: f.currency ?? null, status: "VERIFIED_FACT", sourceUrl: f.url, sourceId: src.id, publisher: f.publisher, publishedAt: f.publishedAt, geography: f.geography, confidence: "high", accessedAt: f.accessedAt });
      }
      await db.marketResearch.update({
        where: { id: research.id },
        data: {
          status: "SUCCEEDED",
          completedAt: new Date(),
          model: "direct-api",
          findings: findings as unknown as Prisma.InputJsonValue,
          summary: facts.length ? null : "No official open-data indicators are available for this country through the integrated APIs.",
        },
      });
      return { researchId: research.id, applied };
    }

    if (!features.ai()) throw new Error("AI research is not configured on this server (GEMINI_API_KEY or ANTHROPIC_API_KEY is missing).");
    if (!project.country || !project.city) throw new Error("Country and city are required before location-specific research.");
    if (topic === "rental" && answers.owns_property !== false) throw new Error("Rental research only applies when the location is not owned.");

    const r = await runAiResearch(topic, {
      businessName: project.name,
      category: project.category,
      description: typeof answers.category_description === "string" ? answers.category_description : undefined,
      products: typeof answers.products_services === "string" ? answers.products_services : undefined,
      country: project.country,
      city: project.city,
      district: project.district,
      mahalla: typeof answers.mahalla === "string" ? answers.mahalla : null,
      preferredArea: typeof answers.preferred_area === "string" ? answers.preferred_area : null,
      areaSqm: inputs["location.area_sqm"]?.value ?? null,
      currency: project.currency,
      locale: project.locale,
    });

    const srcIds = new Map<string, string>();
    for (const s of r.sources) {
      const row = await upsertSource(projectId, research.id, { url: s.url, title: s.title, publishedAt: s.pageAge, official: s.official });
      srcIds.set(s.url.toLowerCase(), row.id);
    }
    const sid = (u?: string | null) => {
      if (!u) return null;
      const k = u.toLowerCase();
      for (const [url, id] of srcIds) if (url.replace(/\/$/, "") === k.replace(/\/$/, "")) return id;
      return null;
    };

    if (topic === "market") {
      await db.competitor.deleteMany({ where: { projectId } });
      if (r.output.competitors.length)
        await db.competitor.createMany({
          data: r.output.competitors.map((c) => ({ projectId, name: c.name.slice(0, 200), address: c.address ?? null, priceInfo: c.priceInfo ?? null, notes: c.notes ?? null, sourceId: sid(c.sourceUrl), status: "OBSERVED_MARKET_OFFER" as const })),
        });
    }

    if (topic === "rental") {
      await db.rentalListing.deleteMany({ where: { projectId } });
      const rows = r.output.rentals.map((l) => ({
        projectId,
        title: l.title.slice(0, 300),
        district: l.district ?? null,
        areaSqm: l.areaSqm ?? null,
        monthlyPrice: l.monthlyPrice ?? null,
        currency: l.currency ?? null,
        // Computed here, deterministically — never taken from the model.
        pricePerSqm: l.areaSqm && l.monthlyPrice && l.areaSqm > 0 ? l.monthlyPrice / l.areaSqm : null,
        listingDate: l.listingDate ?? null,
        url: l.url,
        sourceId: sid(l.url),
        accessedAt: new Date(),
      }));
      if (rows.length) await db.rentalListing.createMany({ data: rows });

      // Derive monthly rent from the median observed price per m² × required area.
      const area = inputs["location.area_sqm"]?.value;
      let usable = rows.filter((x) => x.pricePerSqm !== null && x.currency);
      let fx = 1;
      let fxNote = "";
      const sameCcy = usable.filter((x) => x.currency === project.currency);
      if (sameCcy.length >= 3) usable = sameCcy;
      else if (project.currency === "UZS" && usable.every((x) => x.currency === "USD") && usable.length >= 3) {
        const rate = await cbuRate("USD").catch(() => null);
        if (rate) {
          fx = rate.value;
          fxNote = ` Converted from USD at the CBU rate ${rate.value} (${rate.publishedAt}).`;
        } else usable = [];
      } else usable = [];
      if (area && usable.length >= 3) {
        const ppsqm = median(usable.map((x) => x.pricePerSqm as number)) * fx;
        const ok = await applyIfUnknown(projectId, "monthly.rent", ppsqm * area, "OBSERVED_MARKET_OFFER", null, `Median of ${usable.length} real listings: ${Math.round(ppsqm)} ${project.currency}/m² × ${area} m².${fxNote}`, { label: "Rent", group: "monthly" });
        if (ok) applied.push("monthly.rent");
      }
    }

    // Verified official rates fill UNKNOWN tax inputs automatically (never user values).
    for (const f of r.output.findings) {
      if (f.status === "VERIFIED_FACT" && typeof f.value === "number" && (f.inputKey === "tax.rate" || f.inputKey === "payroll.contribution_rate")) {
        const ok = await applyIfUnknown(projectId, f.inputKey, f.value, "VERIFIED_FACT", sid(f.sourceUrl), `${f.metric}${f.publishedAt ? ` (published ${f.publishedAt})` : ""}`, {
          label: f.inputKey === "tax.rate" ? "Tax rate" : "Employer payroll contribution rate",
          group: f.inputKey.split(".")[0],
          unit: "%",
        });
        if (ok) applied.push(f.inputKey);
      }
    }

    await db.riskAssessment.deleteMany({ where: { projectId, origin: "ai", category: topic } });
    if (r.output.risks.length)
      await db.riskAssessment.createMany({
        data: r.output.risks.map((x) => ({ projectId, origin: "ai", category: topic, title: x.title.slice(0, 300), probability: x.probability, impact: x.impact, indicators: x.indicators, mitigation: x.mitigation, sourceUrls: x.sourceUrls })),
      });

    const findings = [
      ...r.output.findings.map((f) => ({ ...f, sourceId: sid(f.sourceUrl) })),
      ...r.output.legal.map((l) => ({ metric: l.requirement, value: null, status: "VERIFIED_FACT", kind: "legal", authority: l.authority, effectiveDate: l.effectiveDate, sourceUrl: l.sourceUrl, sourceId: sid(l.sourceUrl), needsProfessionalVerification: l.needsProfessionalVerification, confidence: "medium" })),
    ];
    await db.marketResearch.update({
      where: { id: research.id },
      data: {
        status: "SUCCEEDED",
        completedAt: new Date(),
        model: r.model,
        summary: r.output.summary + (r.rejected ? `\n\n[${r.rejected} item(s) were discarded because their source could not be verified as retrieved.]` : ""),
        findings: findings as unknown as Prisma.InputJsonValue,
      },
    });
    if (applied.length) await recalculate(await db.businessProject.findUniqueOrThrow({ where: { id: projectId } }));
    return { researchId: research.id, applied };
  } catch (err) {
    await db.marketResearch.update({ where: { id: research.id }, data: { status: "FAILED", completedAt: new Date(), error: err instanceof Error ? err.message : String(err) } });
    throw err;
  }
}
