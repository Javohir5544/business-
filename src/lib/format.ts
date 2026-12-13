/** Formatting shared by web, bot and PDF. Thin-space-free, predictable output. */
const group = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export function fmtNum(n: number | null | undefined, compact = false, digits?: number): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  if (compact) {
    const a = Math.abs(n);
    if (a >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
    if (a >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (a >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
    return n.toFixed(0);
  }
  const d = digits ?? (Math.abs(n) >= 100 ? 0 : 2);
  const [i, f] = Math.abs(n).toFixed(d).split(".");
  return `${n < 0 ? "−" : ""}${group(i)}${f && Number(f) !== 0 ? `.${f}` : ""}`;
}

export function fmtMoney(n: number | null | undefined, currency: string): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${fmtNum(n)} ${currency}`;
}

export function fmtPct(r: number | null | undefined, digits = 1): string {
  if (r === null || r === undefined || !Number.isFinite(r)) return "—";
  return `${(r * 100).toFixed(digits)}%`;
}
