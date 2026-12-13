import "server-only";
import { createHash } from "node:crypto";
import { Prisma, type BusinessProject, type Channel, type DataStatus, type Locale, type ScenarioKind } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { audit } from "./audit";
import { calculate, runScenarios, DEFAULT_SCENARIOS, ENGINE_VERSION, type FinanceResult, type ScenarioAssumptions, type ScenarioSummary } from "../finance/engine";
import { buildModel, DEFAULT_ASSUMPTIONS, type InputMap, type ModelMeta } from "../finance/model-builder";
import { nextQuestion, progress, questionsFor, revenueModelFor, validateAnswer, type Answers, type Question } from "../questionnaire/questions";
import { ruleRisks } from "../risk/rules";

// ───────────────────────── ownership & loading ─────────────────────────

/** Every project read goes through this: users only ever see their own projects. */
export async function getOwnedProject(userId: string, projectId: string) {
  const p = await db.businessProject.findFirst({ where: { id: projectId, userId, archivedAt: null } });
  if (!p) throw new HttpError(404, "project_not_found");
  return p;
}

export async function listProjects(userId: string) {
  return db.businessProject.findMany({
    where: { userId, archivedAt: null },
    orderBy: { updatedAt: "desc" },
    include: { results: { orderBy: { createdAt: "desc" }, take: 1, select: { result: true, createdAt: true } } },
  });
}

export async function createProject(userId: string, opts: { locale: Locale; channel: Channel; currency?: string; name?: string }) {
  const project = await db.businessProject.create({
    data: {
      userId,
      name: opts.name?.trim() || "UNTITLED BUSINESS",
      category: "unset",
      locale: opts.locale,
      currency: opts.currency ?? "UZS",
      status: "COLLECTING",
      createdVia: opts.channel,
      inputs: {
        create: DEFAULT_ASSUMPTIONS.map((a) => ({ key: a.key, label: a.label, group: "assumption", value: a.value, unit: a.unit, status: "ASSUMPTION" as DataStatus })),
      },
      scenarios: {
        create: (Object.keys(DEFAULT_SCENARIOS) as ScenarioKind[]).map((kind) => ({ kind, assumptions: DEFAULT_SCENARIOS[kind] as unknown as Prisma.InputJsonValue })),
      },
    },
  });
  await audit({ userId, action: "project.create", entity: "project", entityId: project.id, channel: opts.channel });
  return project;
}

export async function loadAnswers(projectId: string): Promise<Answers> {
  const rows = await db.businessInformation.findMany({ where: { projectId } });
  return Object.fromEntries(rows.map((r) => [r.key, r.skipped ? null : (r.value as unknown)]));
}

export async function loadAdaptiveQuestions(projectId: string): Promise<Question[]> {
  const rows = await db.businessQuestion.findMany({ where: { projectId }, orderBy: { order: "asc" } });
  return rows.map((r) => r.definition as unknown as Question);
}

export async function loadInputs(projectId: string): Promise<InputMap> {
  const rows = await db.financialInput.findMany({ where: { projectId } });
  return Object.fromEntries(rows.map((r) => [r.key, { value: r.value === null ? null : Number(r.value), status: r.status as never, label: r.label }]));
}

/** Atomically bump the version, failing with 409 if someone else changed the project meanwhile. */
async function bumpVersion(tx: Prisma.TransactionClient, projectId: string, expected: number | undefined, data: Prisma.BusinessProjectUpdateManyMutationInput = {}) {
  const where = expected === undefined ? { id: projectId } : { id: projectId, version: expected };
  const res = await tx.businessProject.updateMany({ where, data: { ...data, version: { increment: 1 } } });
  if (res.count === 0) {
    const cur = await tx.businessProject.findUnique({ where: { id: projectId }, select: { version: true } });
    throw new HttpError(409, "version_conflict", "The project was changed elsewhere. Reload to get the latest version.", { currentVersion: cur?.version });
  }
}

// ───────────────────────── questionnaire ─────────────────────────

const PROJECT_FIELDS: Record<string, keyof BusinessProject> = {
  business_name: "name",
  category: "category",
  country: "country",
  city: "city",
  district: "district",
  currency: "currency",
};

export type AnswerAction = { value: unknown } | { skip: true } | { zero: true };

export async function questionnaireState(project: BusinessProject) {
  const [answers, adaptive] = await Promise.all([loadAnswers(project.id), loadAdaptiveQuestions(project.id)]);
  return { answers, next: nextQuestion(answers, adaptive), progress: progress(answers, adaptive), questions: questionsFor(answers, adaptive) };
}

export async function answerQuestion(project: BusinessProject, key: string, action: AnswerAction, channel: Channel, expectedVersion?: number) {
  const [answers, adaptive] = await Promise.all([loadAnswers(project.id), loadAdaptiveQuestions(project.id)]);
  const q = questionsFor({ ...answers, [key]: undefined }, adaptive).find((x) => x.key === key);
  if (!q) throw new HttpError(400, "unknown_question");

  let value: unknown = null;
  let skipped = false;
  if ("skip" in action) {
    if (q.required) throw new HttpError(422, "required_question", undefined, { why: q.why });
    skipped = true;
  } else if ("zero" in action) {
    if (!q.allowZero) throw new HttpError(422, "zero_not_allowed");
    value = 0;
  } else {
    const v = validateAnswer(q, action.value);
    if (!v.ok) throw new HttpError(422, "invalid_answer");
    value = v.value;
  }
  if (key === "business_name" && typeof value === "string") value = value.trim().replace(/\s+/g, " ");

  await db.$transaction(async (tx) => {
    await tx.businessInformation.upsert({
      where: { projectId_key: { projectId: project.id, key } },
      create: { projectId: project.id, key, value: (value ?? Prisma.JsonNull) as Prisma.InputJsonValue, skipped, channel },
      update: { value: (value ?? Prisma.JsonNull) as Prisma.InputJsonValue, skipped, channel },
    });
    if (q.input) {
      const num = typeof value === "number" ? value : null;
      await tx.financialInput.upsert({
        where: { projectId_key: { projectId: project.id, key: q.input.key } },
        create: { projectId: project.id, key: q.input.key, label: q.input.label, group: q.input.group, unit: q.input.unit, value: num, status: num === null ? "UNKNOWN" : "USER_PROVIDED" },
        update: num === null ? {} : { value: num, status: "USER_PROVIDED", sourceId: null },
      });
      // Skipping clears an earlier user answer, but never evidence attached by research.
      if (num === null)
        await tx.financialInput.updateMany({
          where: { projectId: project.id, key: q.input.key, status: { in: ["USER_PROVIDED", "UNKNOWN"] } },
          data: { value: null, status: "UNKNOWN" },
        });
    }
    const field = PROJECT_FIELDS[key];
    const data: Prisma.BusinessProjectUpdateManyMutationInput = {};
    if (field && typeof value === "string") (data as Record<string, unknown>)[field] = value;
    await bumpVersion(tx, project.id, expectedVersion, data);
  });

  const fresh = { ...answers, [key]: value };
  return { next: nextQuestion(fresh, adaptive), progress: progress(fresh, adaptive) };
}

/**
 * Saves the whole questionnaire form in one transaction (a few queries,
 * not one round trip per question). `values` holds the raw form values;
 * an empty value means "not answered". Required questions that end up
 * empty, and invalid values, come back as field errors and nothing is saved.
 */
export async function answerMany(project: BusinessProject, values: Record<string, unknown>, channel: Channel, expectedVersion?: number) {
  const [answers, adaptive] = await Promise.all([loadAnswers(project.id), loadAdaptiveQuestions(project.id)]);
  const empty = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

  // Validate in order so conditional questions see the answers before them.
  const merged: Answers = { ...answers };
  const errors: Record<string, "required" | "invalid"> = {};
  const toSave: { q: Question; value: unknown; skipped: boolean }[] = [];
  for (let pass = 0; pass < 3; pass++) {
    // Conditions depend on earlier answers; a few passes settle the visible set.
    for (const q of questionsFor(merged, adaptive)) {
      if (!(q.key in values)) continue;
      const raw = values[q.key];
      if (empty(raw)) merged[q.key] = null;
      else {
        const v = validateAnswer(q, raw);
        if (v.ok) merged[q.key] = q.key === "business_name" && typeof v.value === "string" ? v.value.trim().replace(/\s+/g, " ") : v.value;
      }
    }
  }
  for (const q of questionsFor(merged, adaptive)) {
    const submitted = q.key in values;
    const raw = values[q.key];
    if (submitted && !empty(raw) && !validateAnswer(q, raw).ok) errors[q.key] = "invalid";
    else if (q.required && (merged[q.key] === null || merged[q.key] === undefined)) errors[q.key] = "required";
    else if (submitted) toSave.push({ q, value: merged[q.key] ?? null, skipped: merged[q.key] === null || merged[q.key] === undefined });
  }
  if (Object.keys(errors).length) throw new HttpError(422, "invalid_answers", undefined, { fields: errors });

  const keys = toSave.map((x) => x.q.key);
  const numbers = toSave.filter((x) => x.q.input && typeof x.value === "number");
  const cleared = toSave.filter((x) => x.q.input && typeof x.value !== "number");
  const projectData: Record<string, unknown> = {};
  for (const x of toSave) {
    const field = PROJECT_FIELDS[x.q.key];
    if (field && typeof x.value === "string") projectData[field] = x.value;
  }

  await db.$transaction(async (tx) => {
    await tx.businessInformation.deleteMany({ where: { projectId: project.id, key: { in: keys } } });
    await tx.businessInformation.createMany({
      data: toSave.map((x) => ({ projectId: project.id, key: x.q.key, value: (x.value ?? Prisma.JsonNull) as Prisma.InputJsonValue, skipped: x.skipped, channel })),
    });
    if (numbers.length) {
      await tx.financialInput.deleteMany({ where: { projectId: project.id, key: { in: numbers.map((x) => x.q.input!.key) } } });
      await tx.financialInput.createMany({
        data: numbers.map((x) => ({ projectId: project.id, key: x.q.input!.key, label: x.q.input!.label, group: x.q.input!.group, unit: x.q.input!.unit, value: x.value as number, status: "USER_PROVIDED" as DataStatus })),
      });
    }
    if (cleared.length) {
      // Clearing removes an earlier user answer, but never evidence attached by research.
      const k = cleared.map((x) => x.q.input!.key);
      await tx.financialInput.updateMany({ where: { projectId: project.id, key: { in: k }, status: { in: ["USER_PROVIDED", "UNKNOWN"] } }, data: { value: null, status: "UNKNOWN" } });
      await tx.financialInput.createMany({
        data: cleared.map((x) => ({ projectId: project.id, key: x.q.input!.key, label: x.q.input!.label, group: x.q.input!.group, unit: x.q.input!.unit, value: null, status: "UNKNOWN" as DataStatus })),
        skipDuplicates: true,
      });
    }
    await bumpVersion(tx, project.id, expectedVersion, projectData as Prisma.BusinessProjectUpdateManyMutationInput);
  });

  return { saved: keys.length, next: nextQuestion(merged, adaptive), progress: progress(merged, adaptive), categoryDescriptionChanged: keys.includes("category_description") };
}

// ───────────────────────── direct input editing (workspace) ─────────────────────────

export async function setInput(
  project: BusinessProject,
  input: { key: string; value: number | null; label?: string; group?: string; unit?: string; status?: DataStatus; sourceId?: string | null; note?: string },
  expectedVersion: number | undefined,
  userId: string,
) {
  if (!/^[a-z_]+(\.[a-z0-9_]+)+$/.test(input.key)) throw new HttpError(400, "invalid_key");
  if (input.sourceId) {
    const src = await db.researchSource.findFirst({ where: { id: input.sourceId, projectId: project.id } });
    if (!src) throw new HttpError(400, "invalid_source");
  }
  // A number typed by the user is USER_PROVIDED unless they attach evidence explicitly.
  const status: DataStatus = input.value === null ? "UNKNOWN" : input.status ?? "USER_PROVIDED";
  await db.$transaction(async (tx) => {
    await tx.financialInput.upsert({
      where: { projectId_key: { projectId: project.id, key: input.key } },
      create: {
        projectId: project.id,
        key: input.key,
        label: input.label ?? input.key,
        group: input.group ?? input.key.split(".")[0],
        unit: input.unit,
        value: input.value,
        status,
        sourceId: input.sourceId ?? null,
        note: input.note,
        currency: project.currency,
      },
      update: { value: input.value, status, sourceId: input.sourceId ?? null, note: input.note, ...(input.label ? { label: input.label } : {}) },
    });
    await bumpVersion(tx, project.id, expectedVersion);
  });
  await audit({ userId, action: "input.set", entity: "project", entityId: project.id, meta: { key: input.key, status } });
}

export async function setScenario(project: BusinessProject, kind: ScenarioKind, a: ScenarioAssumptions, expectedVersion?: number) {
  await db.$transaction(async (tx) => {
    await tx.financialScenario.upsert({
      where: { projectId_kind: { projectId: project.id, kind } },
      create: { projectId: project.id, kind, assumptions: a as unknown as Prisma.InputJsonValue },
      update: { assumptions: a as unknown as Prisma.InputJsonValue },
    });
    await bumpVersion(tx, project.id, expectedVersion);
  });
}

// ───────────────────────── calculation ─────────────────────────

export function metaFor(project: BusinessProject, answers: Answers): ModelMeta {
  const owns = answers.owns_property;
  const regime = answers.tax_regime;
  return {
    currency: project.currency,
    ownsProperty: owns === true ? true : owns === false ? false : null,
    revenueModel: revenueModelFor(project.category),
    taxRegime: regime === "turnover" || regime === "profit" ? regime : "unknown",
    productName: typeof answers.products_services === "string" ? answers.products_services.slice(0, 60) : undefined,
  };
}

export interface Analysis {
  result: FinanceResult;
  scenarios: ScenarioSummary[];
  extraMissing: { key: string; label: string }[];
  fundingGap: number | null;
  inputsHash: string;
}

export async function analyse(project: BusinessProject): Promise<Analysis> {
  const [answers, inputs, scenRows] = await Promise.all([
    loadAnswers(project.id),
    loadInputs(project.id),
    db.financialScenario.findMany({ where: { projectId: project.id } }),
  ]);
  const meta = metaFor(project, answers);
  const model = buildModel(inputs, meta);
  const result = calculate(model);
  const assumptions = Object.fromEntries(
    (["CONSERVATIVE", "BASE", "OPTIMISTIC"] as const).map((k) => [k, (scenRows.find((s) => s.kind === k)?.assumptions as unknown as ScenarioAssumptions) ?? DEFAULT_SCENARIOS[k]]),
  );
  const scenarios = runScenarios(model, assumptions);

  const extraMissing: { key: string; label: string }[] = [];
  if (meta.ownsProperty === null) extraMissing.push({ key: "location.owns_property", label: "Property ownership" });
  if (meta.taxRegime === "unknown") extraMissing.push({ key: "tax.regime", label: "Tax regime" });
  const loan = inputs["finance.loan_amount"]?.value;
  if (loan && loan > 0 && !model.financing) extraMissing.push({ key: "finance.loan_terms", label: "Loan rate and term" });
  const available = inputs["finance.available_investment"]?.value ?? null;
  const funding = (available ?? 0) + (model.financing?.loanAmount ?? 0);
  const fundingGap = available === null ? null : Math.max(0, result.startup.total - funding);

  const inputsHash = createHash("sha256").update(JSON.stringify({ model, assumptions, engine: ENGINE_VERSION })).digest("hex").slice(0, 32);
  return { result, scenarios, extraMissing, fundingGap, inputsHash };
}

/** Recalculate, persist results, cash-flow records, scenario results and rule-based risks. */
export async function recalculate(project: BusinessProject) {
  const a = await analyse(project);
  const last = await db.financialResult.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "desc" } });
  if (last && last.inputsHash === a.inputsHash) return { ...a, resultId: last.id, unchanged: true };

  const missing = [...a.result.completeness.missing, ...a.extraMissing];
  const answers = await loadAnswers(project.id);
  const risks = ruleRisks({ project, analysis: a, answers, locale: project.locale });

  const saved = await db.$transaction(async (tx) => {
    const res = await tx.financialResult.create({
      data: {
        projectId: project.id,
        projectVersion: project.version,
        engineVersion: ENGINE_VERSION,
        inputsHash: a.inputsHash,
        result: { ...a.result, scenarios: a.scenarios, fundingGap: a.fundingGap } as unknown as Prisma.InputJsonValue,
        missing: missing as unknown as Prisma.InputJsonValue,
      },
    });
    const rows = [...a.result.months, ...a.result.years].map((r) => ({
      resultId: res.id,
      scenario: "BASE" as ScenarioKind,
      period: r.period,
      revenue: r.revenue,
      expenses: r.cogs + r.operatingExpenses,
      netProfit: r.netProfit,
      cashFlow: r.operatingCashFlow,
      cumulative: r.cumulativeCashPosition,
    }));
    await tx.cashFlowRecord.createMany({ data: rows });
    for (const s of a.scenarios) {
      await tx.financialScenario.update({ where: { projectId_kind: { projectId: project.id, kind: s.kind as ScenarioKind } }, data: { result: s as unknown as Prisma.InputJsonValue } });
    }
    await tx.riskAssessment.deleteMany({ where: { projectId: project.id, origin: "rule" } });
    if (risks.length) await tx.riskAssessment.createMany({ data: risks.map((r) => ({ ...r, projectId: project.id, origin: "rule" })) });
    await tx.businessProject.update({ where: { id: project.id }, data: { status: project.status === "COLLECTING" && a.result.completeness.revenueComputable ? "ANALYZED" : project.status } });
    return res;
  });
  return { ...a, resultId: saved.id, unchanged: false };
}

export async function latestResult(projectId: string) {
  return db.financialResult.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" } });
}

// ───────────────────────── versions ─────────────────────────

export async function saveVersion(project: BusinessProject, channel: Channel, label?: string) {
  const [answers, inputs, result] = await Promise.all([loadAnswers(project.id), loadInputs(project.id), latestResult(project.id)]);
  const lastV = await db.businessPlanVersion.findFirst({ where: { projectId: project.id }, orderBy: { version: "desc" }, select: { version: true } });
  return db.businessPlanVersion.create({
    data: {
      projectId: project.id,
      version: (lastV?.version ?? 0) + 1,
      label,
      channel,
      snapshot: { project: { ...project }, answers, inputs, result: result?.result ?? null } as unknown as Prisma.InputJsonValue,
    },
  });
}
