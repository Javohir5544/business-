"use client";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtNum } from "@/lib/format";

const PALETTE = ["#0F766E", "#2563EB", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#65A30D", "#DC2626", "#64748B", "#9333EA", "#0EA5E9"];
const axis = { tick: { fontSize: 11, fill: "var(--muted)" }, axisLine: false, tickLine: false } as const;
const tip = (cur: string) => ({
  formatter: (v: unknown) => (v === null || v === undefined ? "—" : `${fmtNum(Number(v))} ${cur}`),
  contentStyle: { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12, color: "var(--ink)" },
  labelStyle: { color: "var(--muted)" },
});
const yAxis = (cur: string) => <YAxis {...axis} width={52} tickFormatter={(v) => fmtNum(v, true)} label={{ value: cur, angle: -90, position: "insideLeft", fontSize: 10, fill: "var(--muted)" }} />;

export function Frame({ title, note, children, h = 260 }: { title: string; note?: string; children: React.ReactNode; h?: number }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h4 className="text-[13px] font-semibold">{title}</h4>
        {note && <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{note}</span>}
      </div>
      <div style={{ height: h }}>{children}</div>
    </div>
  );
}

/** 1. Startup investment breakdown */
export function StartupDonut({ items, cur }: { items: { label: string; amount: number | null }[]; cur: string }) {
  const data = items.filter((i) => (i.amount ?? 0) > 0).map((i) => ({ name: i.label, value: i.amount as number }));
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={1.5} stroke="var(--surface)">
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Pie>
        <Tooltip {...tip(cur)} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} layout="vertical" align="right" verticalAlign="middle" />
      </PieChart>
    </ResponsiveContainer>
  );
}

/** 2. Monthly expense structure */
export function ExpenseBars({ items, cur }: { items: { label: string; amount: number }[]; cur: string }) {
  const data = [...items].sort((a, b) => b.amount - a.amount);
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid stroke="var(--line)" horizontal={false} />
        <XAxis type="number" {...axis} tickFormatter={(v) => fmtNum(v, true)} />
        <YAxis type="category" dataKey="label" {...axis} width={150} />
        <Tooltip {...tip(cur)} cursor={{ fill: "var(--bg-2)" }} />
        <Bar dataKey="amount" name={cur} radius={[0, 6, 6, 0]}>
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 3. Revenue versus expenses */
export function RevenueVsExpenses({ data, cur, labels }: { data: { period: string; revenue: number; expenses: number }[]; cur: string; labels: [string, string] }) {
  return (
    <ResponsiveContainer>
      <ComposedChart data={data}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="period" {...axis} />
        {yAxis(cur)}
        <Tooltip {...tip(cur)} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
        <Bar dataKey="revenue" name={labels[0]} fill="var(--brand)" radius={[5, 5, 0, 0]} />
        <Line dataKey="expenses" name={labels[1]} stroke="var(--accent)" strokeWidth={2.5} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** 4. Monthly net profit */
export function NetProfitBars({ data, cur, label }: { data: { period: string; value: number | null }[]; cur: string; label: string }) {
  return (
    <ResponsiveContainer>
      <BarChart data={data}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="period" {...axis} />
        {yAxis(cur)}
        <Tooltip {...tip(cur)} cursor={{ fill: "var(--bg-2)" }} />
        <ReferenceLine y={0} stroke="var(--line-2)" />
        <Bar dataKey="value" name={label} radius={[5, 5, 0, 0]}>
          {data.map((d, i) => <Cell key={i} fill={(d.value ?? 0) >= 0 ? "var(--pos)" : "var(--neg)"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 5. Cash flow forecast */
export function CashFlowChart({ data, cur, labels }: { data: { period: string; flow: number | null; cumulative: number | null }[]; cur: string; labels: [string, string] }) {
  return (
    <ResponsiveContainer>
      <ComposedChart data={data}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="period" {...axis} />
        {yAxis(cur)}
        <Tooltip {...tip(cur)} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
        <ReferenceLine y={0} stroke="var(--line-2)" />
        <Bar dataKey="flow" name={labels[0]} fill="var(--info)" radius={[5, 5, 0, 0]} />
        <Line dataKey="cumulative" name={labels[1]} stroke="var(--brand)" strokeWidth={2.5} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** 6. Break-even: revenue and total cost lines across sales volume. */
export function BreakEvenChart({ price, unitCost, fixed, beUnits, maxUnits, cur, labels }: { price: number; unitCost: number; fixed: number; beUnits: number | null; maxUnits: number; cur: string; labels: [string, string] }) {
  const steps = 12;
  const top = Math.max(maxUnits, (beUnits ?? 0) * 1.5, 1);
  const data = Array.from({ length: steps + 1 }, (_, i) => {
    const u = (top * i) / steps;
    return { units: Math.round(u), revenue: price * u, cost: fixed + unitCost * u };
  });
  return (
    <ResponsiveContainer>
      <LineChart data={data}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="units" {...axis} tickFormatter={(v) => fmtNum(v, true)} />
        {yAxis(cur)}
        <Tooltip {...tip(cur)} labelFormatter={(v) => `${fmtNum(Number(v))} units`} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
        {beUnits !== null && <ReferenceLine x={Math.round(beUnits)} stroke="var(--accent)" strokeDasharray="4 4" label={{ value: "BE", fill: "var(--accent)", fontSize: 11 }} />}
        <Line dataKey="revenue" name={labels[0]} stroke="var(--brand)" strokeWidth={2.5} dot={false} />
        <Line dataKey="cost" name={labels[1]} stroke="var(--neg)" strokeWidth={2.5} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** 7. Three-scenario comparison */
export function ScenarioBars({ data, cur, labels }: { data: { kind: string; revenue: number; profit: number | null; cash: number | null }[]; cur: string; labels: [string, string, string] }) {
  return (
    <ResponsiveContainer>
      <BarChart data={data}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="kind" {...axis} />
        {yAxis(cur)}
        <Tooltip {...tip(cur)} cursor={{ fill: "var(--bg-2)" }} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
        <ReferenceLine y={0} stroke="var(--line-2)" />
        <Bar dataKey="revenue" name={labels[0]} fill="var(--brand)" radius={[5, 5, 0, 0]} />
        <Bar dataKey="profit" name={labels[1]} fill="#7C3AED" radius={[5, 5, 0, 0]} />
        <Bar dataKey="cash" name={labels[2]} fill="var(--info)" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 8. Investment recovery timeline (cumulative cash position, 60 months). */
export function RecoveryChart({ data, cur, label }: { data: { period: string; value: number | null }[]; cur: string; label: string }) {
  return (
    <ResponsiveContainer>
      <ComposedChart data={data}>
        <defs>
          <linearGradient id="rec" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.3} />
            <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="period" {...axis} interval={5} />
        {yAxis(cur)}
        <Tooltip {...tip(cur)} />
        <ReferenceLine y={0} stroke="var(--accent)" strokeDasharray="4 4" label={{ value: "0", fill: "var(--accent)", fontSize: 11 }} />
        <Area dataKey="value" name={label} stroke="var(--brand)" strokeWidth={2.5} fill="url(#rec)" />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function Empty() {
  return <div className="grid h-full place-items-center rounded-xl border border-dashed border-line text-sm text-muted">—</div>;
}
