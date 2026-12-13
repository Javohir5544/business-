import "server-only";
import PDFDocument from "pdfkit";
import { join } from "node:path";
import type { ReportData } from "../server/report-data";
import { STATUS_LABEL, tr, type Locale } from "../i18n";
import { R, SECTION_TITLES, VERDICT_LABEL } from "./labels";
import { fmtMoney, fmtNum, fmtPct } from "../format";

const FONT_DIR = join(process.cwd(), "node_modules", "dejavu-fonts-ttf", "ttf");
const C = { ink: "#0E1B2C", muted: "#5B6B7F", line: "#D9E0E8", brand: "#0F766E", accent: "#D97706", soft: "#EEF5F4", neg: "#B42318", pos: "#067647" };
const PALETTE = ["#0F766E", "#2563EB", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#65A30D", "#DC2626", "#4B5563", "#9333EA"];


export async function renderPdf(d: ReportData): Promise<Buffer> {
  const L = d.project.locale as Locale;
  const cur = d.project.currency;
  const r = d.analysis.result;
  const doc = new PDFDocument({ size: "A4", margins: { top: 56, bottom: 60, left: 50, right: 50 }, bufferPages: true, info: { Title: `${d.project.name} — Business Plan`, Author: "AI Business Planner" } });
  doc.registerFont("R", join(FONT_DIR, "DejaVuSans.ttf"));
  doc.registerFont("B", join(FONT_DIR, "DejaVuSans-Bold.ttf"));
  doc.registerFont("C", join(FONT_DIR, "DejaVuSansCondensed.ttf"));
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));

  const W = doc.page.width - 100;
  const money = (n: number | null | undefined) => fmtMoney(n ?? null, cur);
  const sourceIndex = new Map(d.sources.map((s, i) => [s.id, i + 1]));
  const nar = (k: keyof NonNullable<ReportData["narrative"]>) => d.narrative?.[k];

  // ── cover ──
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(C.ink);
  doc.fillColor("#5EEAD4").font("B").fontSize(11).text("AI BUSINESS PLANNER", 50, 70, { characterSpacing: 2 });
  doc.fillColor("#FFFFFF").font("B").fontSize(30).text(d.project.name, 50, 220, { width: W });
  doc.moveDown(0.5).font("R").fontSize(14).fillColor("#CBD5E1").text([d.categoryLabel, [d.project.district, d.project.city, d.project.country].filter(Boolean).join(", ")].filter(Boolean).join(" · "));
  doc.moveDown(2).font("B").fontSize(13).fillColor(d.verdict.verdict === "FEASIBLE" ? "#86EFAC" : d.verdict.verdict === "NOT_FEASIBLE" ? "#FCA5A5" : "#FCD34D").text(tr(VERDICT_LABEL[d.verdict.verdict], L));
  doc.font("R").fontSize(10).fillColor("#94A3B8").text(new Date(d.generatedAt).toISOString().slice(0, 10) + `  ·  v${d.project.version}  ·  ${cur}`, 50, doc.page.height - 110);

  // ── helpers ──
  let sectionNo = 0;
  const ensure = (h: number) => {
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
  };
  const section = (idx: number) => {
    sectionNo = idx + 1;
    ensure(120);
    if (doc.y > 120) doc.moveDown(1.2);
    const y = doc.y;
    doc.rect(50, y, 4, 22).fill(C.brand);
    doc.fillColor(C.ink).font("B").fontSize(15).text(`${sectionNo}. ${tr(SECTION_TITLES[idx], L)}`, 62, y + 2, { width: W - 12 });
    doc.moveDown(0.6);
  };
  const para = (t: string | null | undefined, opts: { muted?: boolean; size?: number } = {}) => {
    if (!t) return;
    doc.font("R").fontSize(opts.size ?? 9.8).fillColor(opts.muted ? C.muted : C.ink).text(t, 50, doc.y, { width: W, lineGap: 2.5, align: "left" });
    doc.moveDown(0.5);
  };
  const narrativeOrNote = (k: keyof NonNullable<ReportData["narrative"]>) => {
    const t = nar(k);
    if (t) para(t);
    else para(tr(R.notGenerated, L), { muted: true, size: 8.5 });
  };
  const kv = (rows: [string, string][]) => {
    for (const [k, v] of rows) {
      ensure(18);
      const y = doc.y;
      doc.font("R").fontSize(9.5).fillColor(C.muted).text(k, 50, y, { width: W * 0.55 });
      const h1 = doc.y - y;
      doc.font("B").fontSize(9.5).fillColor(C.ink).text(v, 50 + W * 0.55, y, { width: W * 0.45, align: "right" });
      doc.y = y + Math.max(h1, doc.y - y) + 3;
      doc.moveTo(50, doc.y - 1).lineTo(50 + W, doc.y - 1).lineWidth(0.4).strokeColor(C.line).stroke();
    }
    doc.moveDown(0.6);
  };
  const table = (head: string[], rows: string[][], widths: number[], align: ("left" | "right")[] = []) => {
    const total = widths.reduce((a, b) => a + b, 0);
    const ws = widths.map((w) => (w / total) * W);
    // Shrink the font (7.6pt → min 5.6pt) until every numeric cell and header fits on one line.
    let fs = 7.6;
    head.forEach((h, i) => {
      const need = doc.font("B").fontSize(7.6).widthOfString(h);
      if (need > 0) fs = Math.min(fs, (7.6 * (ws[i] - 6)) / need);
    });
    rows.forEach((row) =>
      row.forEach((c, i) => {
        if ((align[i] ?? "left") !== "right" || !c) return;
        const need = doc.font("C").fontSize(7.6).widthOfString(c);
        if (need > 0) fs = Math.min(fs, (7.6 * (ws[i] - 6)) / need);
      }),
    );
    fs = Math.max(5.6, Math.floor(fs * 10) / 10);
    const drawHead = () => {
      const y = doc.y;
      doc.rect(50, y, W, 16).fill(C.soft);
      let x = 50;
      head.forEach((h, i) => {
        doc.font("B").fontSize(Math.min(7.4, fs)).fillColor(C.brand).text(h, x + 3, y + 4, { width: ws[i] - 6, align: align[i] ?? "left", lineBreak: false, ellipsis: true });
        x += ws[i];
      });
      doc.y = y + 18;
    };
    ensure(40);
    drawHead();
    for (const row of rows) {
      doc.font("C").fontSize(fs);
      const h = Math.max(...row.map((c, i) => doc.heightOfString(c ?? "", { width: ws[i] - 6 }))) + 5;
      if (doc.y + h > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        drawHead();
      }
      const y = doc.y;
      let x = 50;
      row.forEach((c, i) => {
        doc.font("C").fontSize(fs).fillColor(C.ink).text(c ?? "", x + 3, y + 2.5, { width: ws[i] - 6, align: align[i] ?? "left" });
        x += ws[i];
      });
      doc.y = y + h;
      doc.moveTo(50, doc.y).lineTo(50 + W, doc.y).lineWidth(0.3).strokeColor(C.line).stroke();
    }
    doc.moveDown(0.8);
  };
  const barChart = (title: string, labels: string[], series: { name: string; values: (number | null)[]; color: string }[], h = 150) => {
    ensure(h + 50);
    doc.font("B").fontSize(9).fillColor(C.ink).text(title, 50, doc.y);
    const top = doc.y + 6;
    const left = 50 + 52;
    const width = W - 52;
    const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
    const max = Math.max(0, ...all);
    const min = Math.min(0, ...all);
    const span = max - min || 1;
    const yOf = (v: number) => top + h - ((v - min) / span) * h;
    for (let i = 0; i <= 4; i++) {
      const v = min + (span * i) / 4;
      const y = yOf(v);
      doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.3).strokeColor(C.line).stroke();
      doc.font("C").fontSize(6.5).fillColor(C.muted).text(fmtNum(v, true), 50, y - 3, { width: 48, align: "right" });
    }
    const group = width / labels.length;
    const bw = Math.min(14, (group * 0.75) / series.length);
    labels.forEach((lab, i) => {
      series.forEach((s, j) => {
        const v = s.values[i];
        if (v === null) return;
        const x = left + i * group + (group - bw * series.length) / 2 + j * bw;
        const y0 = yOf(0);
        const y1 = yOf(v);
        doc.rect(x, Math.min(y0, y1), bw - 1, Math.max(0.5, Math.abs(y1 - y0))).fill(s.color);
      });
      doc.font("C").fontSize(6.5).fillColor(C.muted).text(lab, left + i * group, top + h + 3, { width: group, align: "center", lineBreak: false });
    });
    let lx = left;
    const ly = top + h + 14;
    for (const s of series) {
      doc.rect(lx, ly + 1, 7, 7).fill(s.color);
      doc.font("R").fontSize(7).fillColor(C.ink).text(s.name, lx + 10, ly, { lineBreak: false });
      lx += 20 + doc.widthOfString(s.name);
    }
    doc.y = ly + 18;
    doc.font("R").fontSize(6.8).fillColor(C.muted).text(cur, 50, doc.y - 6);
    doc.moveDown(0.6);
  };
  const hbars = (title: string, items: { label: string; value: number }[]) => {
    const list = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
    if (!list.length) return;
    ensure(30 + list.length * 15);
    doc.font("B").fontSize(9).fillColor(C.ink).text(title, 50, doc.y);
    doc.moveDown(0.3);
    const max = list[0].value;
    const total = list.reduce((a, b) => a + b.value, 0);
    list.forEach((it, i) => {
      const y = doc.y;
      doc.font("R").fontSize(7.6).fillColor(C.ink).text(it.label, 50, y + 1, { width: 140, lineBreak: false, ellipsis: true });
      const bw = ((W - 300) * it.value) / max;
      doc.rect(195, y + 1, Math.max(1, bw), 9).fill(PALETTE[i % PALETTE.length]);
      doc.font("C").fontSize(7.4).fillColor(C.muted).text(`${money(it.value)}  (${fmtPct(it.value / total)})`, 200 + bw, y + 1.5, { width: 160, lineBreak: false });
      doc.y = y + 14;
    });
    doc.moveDown(0.6);
  };
  const statusTag = (s: string) => tr(STATUS_LABEL[s] ?? STATUS_LABEL.UNKNOWN, L);
  const src = (id: string | null | undefined) => (id && sourceIndex.has(id) ? `[${sourceIndex.get(id)}]` : "");

  doc.addPage();
  const missing = [...r.completeness.missing, ...d.analysis.extraMissing];
  if (missing.length) {
    const y = doc.y;
    doc.font("R").fontSize(8.6);
    const text = `${tr(R.incomplete, L)} ${missing.map((m) => m.label).join(", ")}`;
    const h = doc.heightOfString(text, { width: W - 20 }) + 14;
    doc.rect(50, y, W, h).fill("#FEF3C7");
    doc.fillColor("#92400E").text(text, 60, y + 7, { width: W - 20 });
    doc.y = y + h + 10;
  }

  // 1 Executive summary
  section(0);
  narrativeOrNote("executiveSummary");
  kv([
    [tr(SECTION_TITLES[13], L), money(r.startup.total)],
    ["Revenue, year 1", money(r.year1.revenue)],
    ["Net profit, year 1", money(r.year1.netProfit)],
    ["Break-even revenue / month", money(r.breakEven.revenuePerMonth)],
    [tr(SECTION_TITLES[19], L), r.payback.recovered ? `${fmtNum(r.payback.months!, false, 1)} ${tr(R.months, L)}` : tr(R.notRecovered, L)],
    [tr(SECTION_TITLES[23], L), tr(VERDICT_LABEL[d.verdict.verdict], L)],
  ]);
  // 2–4
  section(1);
  narrativeOrNote("businessOverview");
  kv([
    ["Category", d.categoryLabel],
    ["Location", [d.project.district, d.project.city, d.project.country].filter(Boolean).join(", ") || "—"],
    ["Launch", String(d.answers.launch_date ?? "—")],
    ["Experience", String(d.answers.experience ?? "—")],
  ]);
  section(2);
  narrativeOrNote("productsServices");
  para(typeof d.answers.products_services === "string" ? d.answers.products_services : null, { muted: true });
  section(3);
  narrativeOrNote("targetMarket");

  // 5 Market research
  section(4);
  const official = d.research.official;
  const market = d.research.market;
  para(market?.summary ?? null);
  const findings = [...((official?.findings as unknown as Finding[]) ?? []), ...((market?.findings as unknown as Finding[]) ?? []), ...((d.research.costs?.findings as unknown as Finding[]) ?? [])];
  if (findings.length)
    table(
      ["Metric", "Value", "Status", "Published", "Src"],
      findings.slice(0, 40).map((f) => [f.metric, f.value === null || f.value === undefined ? tr(STATUS_LABEL.UNKNOWN, L) : `${fmtNum(f.value)} ${f.unit ?? f.currency ?? ""}`.trim(), statusTag(f.status), f.publishedAt ?? "—", src(f.sourceId)]),
      [34, 18, 20, 12, 6],
      ["left", "right", "left", "left", "left"],
    );
  else para(tr(R.noData, L), { muted: true });

  // 6 Competitors
  section(5);
  if (d.competitors.length)
    table(["Name", "Address / area", "Prices", "Src"], d.competitors.map((c) => [c.name, c.address ?? "—", c.priceInfo ?? "—", src(c.sourceId)]), [26, 28, 36, 6]);
  else para(tr(R.noData, L), { muted: true });

  // 7 Location
  section(6);
  const area = d.inputs.find((i) => i.key === "location.area_sqm")?.value;
  if (d.answers.owns_property === true) para(tr(R.ownedNoRent, L));
  const rentInput = d.inputs.find((i) => i.key === "monthly.rent");
  kv([
    ["Area", area ? `${fmtNum(area)} m²` : "—"],
    ["Rent / month", rentInput && d.answers.owns_property === false ? `${money(rentInput.value)}  ·  ${statusTag(rentInput.status)}` : "—"],
  ]);
  if (rentInput?.note) para(rentInput.note, { muted: true, size: 8.5 });
  if (d.rentals.length)
    table(
      ["Listing", "District", "m²", "Price / month", "Per m²", "Date", "Src"],
      d.rentals.map((l) => [l.title, l.district ?? "—", l.areaSqm ? fmtNum(l.areaSqm) : "—", l.monthlyPrice ? `${fmtNum(l.monthlyPrice)} ${l.currency ?? ""}` : "—", l.pricePerSqm ? fmtNum(l.pricePerSqm) : "—", l.listingDate ?? "—", src(l.sourceId)]),
      [30, 14, 7, 15, 10, 10, 5],
      ["left", "left", "right", "right", "right", "left", "left"],
    );

  // 8–12
  section(7);
  narrativeOrNote("operationalPlan");
  section(8);
  kv(["startup.equipment", "startup.furniture", "startup.installation"].map((k) => {
    const i = d.inputs.find((x) => x.key === k);
    return [i?.label ?? k, i ? `${money(i.value)}  ·  ${statusTag(i.status)}` : "—"];
  }));
  section(9);
  narrativeOrNote("supplierStrategy");
  if (typeof d.answers.suppliers === "string") para(d.answers.suppliers, { muted: true });
  section(10);
  narrativeOrNote("staffing");
  kv([
    ["Employees", String(d.answers.employees ?? "—")],
    ["Gross salaries / month", money(d.inputs.find((i) => i.key === "payroll.monthly_gross")?.value)],
    ["Payroll incl. contributions / month", money(r.months[0]?.payroll)],
  ]);
  section(11);
  narrativeOrNote("marketingStrategy");

  // 13 Legal
  section(12);
  const legal = ((d.research.legal?.findings as unknown as Finding[]) ?? []).filter((f) => f.kind === "legal");
  if (legal.length) table(["Requirement", "Authority", "Effective", "Src"], legal.map((f) => [f.metric, f.authority ?? "—", f.effectiveDate ?? "—", src(f.sourceId)]), [52, 22, 14, 6]);
  else para(tr(R.noData, L), { muted: true });
  para(tr(R.legalDisclaimer, L), { muted: true, size: 8.5 });

  // 14 Initial investment
  section(13);
  table(
    ["Item", "Amount", "Status"],
    [...r.startup.items.map((i) => {
      const inp = d.inputs.find((x) => x.key === i.key);
      return [i.label, money(i.amount), statusTag(inp?.status ?? (i.amount === null ? "UNKNOWN" : "USER_PROVIDED"))];
    }), ["TOTAL", money(r.startup.total), ""]],
    [50, 25, 25],
    ["left", "right", "left"],
  );
  hbars(tr(SECTION_TITLES[13], L), r.startup.items.map((i) => ({ label: i.label, value: i.amount ?? 0 })));
  if (d.analysis.fundingGap) para(`Funding gap: ${money(d.analysis.fundingGap)}`);

  // 15 Monthly expenses
  section(14);
  hbars(tr(SECTION_TITLES[14], L), r.monthlyExpenseStructure.map((x) => ({ label: x.label, value: x.amount })));

  // 16 Revenue
  section(15);
  const prod = d.analysis.result.months[0];
  para(`Formula: ${revenueFormula(d.project.category)}`, { muted: true, size: 8.5 });
  barChart("Revenue vs expenses (months 1–12)", r.months.map((m) => m.period), [
    { name: "Revenue", values: r.months.map((m) => m.revenue), color: C.brand },
    { name: "Expenses", values: r.months.map((m) => m.cogs + m.operatingExpenses), color: C.accent },
  ]);
  if (!prod) para(tr(R.noData, L));

  // 17 P&L
  section(16);
  const pl = (rows: typeof r.months) =>
    table(
      ["Period", "Revenue", "COGS", "Gross", "OpEx", "EBITDA", "Dep.", "Interest", "Tax", "Net"],
      rows.map((m) => [m.period, fmtNum(m.revenue), fmtNum(m.cogs), fmtNum(m.grossProfit), fmtNum(m.operatingExpenses), fmtNum(m.ebitda), fmtNum(m.depreciation), fmtNum(m.interest), m.tax === null ? "?" : fmtNum(m.tax), m.netProfit === null ? "?" : fmtNum(m.netProfit)]),
      [6, 11, 10, 10, 10, 10, 8, 8, 8, 11],
      ["left", "right", "right", "right", "right", "right", "right", "right", "right", "right"],
    );
  pl(r.months);
  pl(r.years);
  barChart("Monthly net profit", r.months.map((m) => m.period), [{ name: "Net profit", values: r.months.map((m) => m.netProfit), color: C.brand }], 110);

  // 18 Cash flow
  section(17);
  table(
    ["Period", "Operating CF", "Debt service", "Net CF", "Cumulative position"],
    [...r.months, ...r.years.slice(1)].map((m) => [m.period, m.operatingCashFlow === null ? "?" : fmtNum(m.operatingCashFlow), fmtNum(m.interest + m.principalRepayment), m.netCashFlow === null ? "?" : fmtNum(m.netCashFlow), m.cumulativeCashPosition === null ? "?" : fmtNum(m.cumulativeCashPosition)]),
    [10, 20, 20, 20, 24],
    ["left", "right", "right", "right", "right"],
  );
  barChart("Cumulative cash position vs initial investment", r.months.map((m) => m.period), [{ name: "Cumulative", values: r.months.map((m) => m.cumulativeCashPosition), color: "#2563EB" }], 110);

  // 19 Break-even
  section(18);
  const be = r.breakEven;
  kv([
    ["Contribution margin ratio", be.contributionMarginRatio === null ? "—" : fmtPct(be.contributionMarginRatio)],
    ["Fixed cash costs / month", money(be.monthlyFixedCashCosts)],
    ["Break-even revenue / month", money(be.revenuePerMonth)],
    ["Break-even sales volume / month", be.unitsPerMonth === null ? "—" : fmtNum(be.unitsPerMonth, false, 0)],
    ["Required per day", be.unitsPerDay === null ? "—" : fmtNum(be.unitsPerDay, false, 1)],
    ["Safety margin", be.safetyMargin === null ? "—" : fmtPct(be.safetyMargin)],
  ]);

  // 20 Payback
  section(19);
  para(r.payback.recovered ? `${fmtNum(r.payback.months!, false, 1)} ${tr(R.months, L)}` : `${tr(R.notRecovered, L)} (${r.payback.horizonMonths} ${tr(R.months, L)}).`);

  // 21 Scenarios
  section(20);
  para(tr(R.hypothetical, L), { muted: true, size: 8.5 });
  const sc = d.analysis.scenarios;
  table(
    ["Scenario", "Volume×", "Var.cost×", "Fixed×", "Revenue Y1", "Net profit Y1", "Break-even", "Payback"],
    sc.map((s) => [s.kind, String(s.assumptions.volume), String(s.assumptions.variableCost), String(s.assumptions.fixedCost), fmtNum(s.year1Revenue), s.year1NetProfit === null ? "?" : fmtNum(s.year1NetProfit), s.breakEvenRevenue === null ? "—" : fmtNum(s.breakEvenRevenue), s.paybackRecovered ? `${fmtNum(s.paybackMonths!, false, 1)}` : "✗"]),
    [16, 8, 9, 8, 15, 15, 14, 9],
    ["left", "right", "right", "right", "right", "right", "right", "right"],
  );
  barChart("Scenario comparison — year 1", sc.map((s) => s.kind), [
    { name: "Revenue", values: sc.map((s) => s.year1Revenue), color: C.brand },
    { name: "Net profit", values: sc.map((s) => s.year1NetProfit), color: "#7C3AED" },
  ], 110);

  // 22 Risks
  section(21);
  for (const k of d.risks) {
    ensure(60);
    doc.font("B").fontSize(9.5).fillColor(C.ink).text(`${k.title}  —  P: ${k.probability} · I: ${k.impact}${k.financialImpact ? ` · ${k.financialImpact}` : ""}`, 50, doc.y, { width: W });
    para(`${k.indicators}  ${k.mitigation}`, { muted: true, size: 8.4 });
  }

  // 23 Timeline, 24 Verdict
  section(22);
  narrativeOrNote("implementationTimeline");
  section(23);
  doc.font("B").fontSize(13).fillColor(d.verdict.verdict === "FEASIBLE" ? C.pos : d.verdict.verdict === "NOT_FEASIBLE" ? C.neg : C.accent).text(tr(VERDICT_LABEL[d.verdict.verdict], L), 50, doc.y);
  doc.moveDown(0.3);
  para(d.verdict.reasons.map((x) => `• ${x}`).join("\n"));

  // 25 Sources & methodology
  section(24);
  para(tr(R.methodology, L), { size: 8.6 });
  table(
    ["Input", "Value", "Status", "Src"],
    d.inputs.map((i) => [i.label, i.value === null ? tr(STATUS_LABEL.UNKNOWN, L) : `${fmtNum(i.value)} ${i.unit ?? ""}`.trim(), statusTag(i.status), src(i.sourceId)]),
    [44, 22, 26, 6],
    ["left", "right", "left", "left"],
  );
  if (d.sources.length) {
    doc.font("B").fontSize(9).fillColor(C.ink).text("Sources", 50, doc.y);
    doc.moveDown(0.3);
    d.sources.forEach((s, i) => {
      ensure(24);
      doc.font("C").fontSize(7.4).fillColor(C.ink).text(`[${i + 1}] ${s.title ?? s.publisher ?? ""}${s.isOfficial ? " (official)" : ""} — accessed ${s.accessedAt.toISOString().slice(0, 10)}${s.publishedAt ? `, published ${s.publishedAt}` : ""}`, 50, doc.y, { width: W });
      doc.fillColor("#2563EB").text(s.url, { width: W, link: s.url, underline: false });
      doc.moveDown(0.2);
    });
  }

  // page numbers (skip cover)
  const range = doc.bufferedPageRange();
  for (let i = 1; i < range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("R").fontSize(7.5).fillColor(C.muted).text(`${d.project.name}  ·  AI Business Planner`, 50, doc.page.height - 38, { width: W / 2, lineBreak: false });
    doc.text(`${i + 1} / ${range.count}`, 50 + W / 2, doc.page.height - 38, { width: W / 2, align: "right", lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
  doc.end();
  return done;
}

interface Finding {
  metric: string;
  value?: number | null;
  unit?: string | null;
  currency?: string | null;
  status: string;
  publishedAt?: string | null;
  sourceId?: string | null;
  kind?: string;
  authority?: string | null;
  effectiveDate?: string | null;
}

export function revenueFormula(category: string): string {
  const m: Record<string, string> = {
    daily: "daily customers × average transaction value × operating days",
  };
  if (["restaurant", "coffee_shop", "grocery", "retail", "beauty_salon"].includes(category)) return m.daily;
  if (category === "online_store") return "orders per month × average order value";
  if (category === "agriculture") return "hectares × yield per hectare × harvests per year ÷ 12 × price per tonne";
  if (category === "poultry") return "eggs per day × operating days × price per egg";
  if (category === "education") return "paying students × monthly fee";
  if (category === "it_services") return "billable hours × hourly rate";
  if (category === "tourism") return "guests per month × price per guest";
  if (["transportation", "logistics"].includes(category)) return "trips per month × revenue per trip";
  if (category === "construction") return "contracts per month × average contract value";
  return "units (clients) per month × price per unit";
}
