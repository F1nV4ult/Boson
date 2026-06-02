/**
 * Deterministic memo generation.
 *
 * The memo is NOT written by a language model. It is assembled from a fixed
 * template where computed metrics and benchmark thresholds decide which
 * sentences and flags appear. Every flag is reproducible: same inputs => same
 * memo, and each line can be traced to a rule in benchmarks.json.
 */
import benchmarks from "../config/benchmarks.json";
import type { LboInputs, LboResult } from "./lbo";
import type { VcInputs, VcResult } from "./vc";
import type { ScorecardResult } from "./scorecard";

export type FlagLevel = "good" | "warn" | "bad";

export interface Flag {
  level: FlagLevel;
  metric: string;
  value: string;
  message: string;
}

interface Threshold {
  good: number;
  warn: number;
  label: string;
  unit?: string;
  lowerIsBetter?: boolean;
}

function evaluate(value: number, t: Threshold): FlagLevel {
  if (!Number.isFinite(value)) return "warn";
  if (t.lowerIsBetter) {
    if (value <= t.good) return "good";
    if (value <= t.warn) return "warn";
    return "bad";
  }
  if (value >= t.good) return "good";
  if (value >= t.warn) return "warn";
  return "bad";
}

const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : "n/a");
const x = (v: number) => (Number.isFinite(v) ? `${v.toFixed(2)}x` : "n/a");
const usd = (v: number) =>
  Number.isFinite(v)
    ? `$${Math.abs(v) >= 1e9 ? (v / 1e9).toFixed(2) + "bn" : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2) + "m" : v.toFixed(0)}`
    : "n/a";

// ---------------------------------------------------------------------------
// VC memo
// ---------------------------------------------------------------------------
export function vcFlags(r: VcResult): Flag[] {
  const b = benchmarks.vc as Record<string, Threshold>;
  const ue = r.unitEconomics;
  const defs: Array<[number, Threshold]> = [
    [ue.ltvCacRatio, b.ltvCacRatio],
    [ue.paybackMonths, b.paybackMonths],
    [ue.burnMultiple, b.burnMultiple],
    [r.runwayMonths, b.runwayMonths],
  ];
  return defs.map(([value, t]) => {
    const level = evaluate(value, t);
    const display = t.unit === "months" ? `${value.toFixed(1)} mo` : x(value);
    return {
      level,
      metric: t.label,
      value: Number.isFinite(value) ? display : "n/a",
      message: messageFor(t.label, level),
    };
  });
}

function messageFor(label: string, level: FlagLevel): string {
  const map: Record<FlagLevel, string> = {
    good: `${label} is at or above the venture-healthy threshold.`,
    warn: `${label} is acceptable but below the target benchmark — diligence item.`,
    bad: `${label} is below the venture-viable threshold — material risk.`,
  };
  return map[level];
}

export function buildVcMemo(
  company: string,
  i: VcInputs,
  r: VcResult,
  sc: ScorecardResult,
): string {
  const flags = vcFlags(r);
  const lines: string[] = [];
  lines.push(`# Investment Memo — ${company}`);
  lines.push(`**Deal type:** Venture (early-stage)  |  **Recommendation:** ${sc.recommendation}  |  **Composite score:** ${sc.compositePct.toFixed(0)}/100`);
  lines.push("");
  lines.push("## 1. Thesis");
  lines.push(
    `${company} is targeting a serviceable market of ${usd(r.market.sam)} (of a ${usd(r.market.tam)} TAM), with an obtainable share implying ~${usd(r.market.som)} of revenue at maturity.`,
  );
  lines.push("");
  lines.push("## 2. Unit Economics");
  lines.push(`- LTV: ${usd(r.unitEconomics.ltv)}`);
  lines.push(`- LTV / CAC: ${x(r.unitEconomics.ltvCacRatio)}`);
  lines.push(`- CAC payback: ${r.unitEconomics.paybackMonths.toFixed(1)} months`);
  lines.push(`- Burn multiple: ${x(r.unitEconomics.burnMultiple)}`);
  lines.push(`- Runway: ${r.runwayMonths.toFixed(0)} months`);
  lines.push("");
  lines.push("## 3. Ownership & Returns");
  lines.push(`- Post-money: ${usd(r.capTable.postMoney)} | Investor ownership: ${pct(r.capTable.investorOwnershipPct)}`);
  lines.push(`- Ownership at exit (post future dilution): ${pct(r.returns.ownershipAtExitPct)}`);
  lines.push(`- Exit proceeds: ${usd(r.returns.exitProceeds)} on ${usd(i.investment)} invested`);
  lines.push(`- Gross MOIC: ${x(r.returns.moic)} | Gross IRR: ${pct(r.returns.grossIrr)}`);
  lines.push(
    `- Fund-returner check: proceeds are ${x(r.returns.returnsFundMultiple)} of fund — ${r.returns.returnsTheFund ? "**returns the fund**." : "does **not** return the fund alone."}`,
  );
  lines.push("");
  lines.push("## 4. Flags (rule-based vs. benchmarks)");
  for (const f of flags) {
    lines.push(`- ${icon(f.level)} **${f.metric}** (${f.value}): ${f.message}`);
  }
  lines.push("");
  lines.push("## 5. Scorecard");
  for (const l of sc.lines) {
    lines.push(`- ${l.label}: ${l.score}/5 (weight ${l.weight}, contributes ${l.contributionPct.toFixed(1)} pts)`);
  }
  lines.push("");
  lines.push(`## 6. Recommendation`);
  lines.push(`**${sc.recommendation}** — composite ${sc.compositePct.toFixed(0)}/100. ${recoNarrative(sc, flags)}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// LBO memo
// ---------------------------------------------------------------------------
export function lboFlags(i: LboInputs, r: LboResult): Flag[] {
  const b = benchmarks.lbo as Record<string, Threshold>;
  const defs: Array<[number, Threshold, (v: number) => string]> = [
    [r.irr, b.irr, pct],
    [r.moic, b.moic, x],
    [i.leverage, b.leverage, x],
  ];
  return defs.map(([value, t, fmt]) => {
    const level = evaluate(value, t);
    return { level, metric: t.label, value: fmt(value), message: messageFor(t.label, level) };
  });
}

export function buildLboMemo(
  company: string,
  i: LboInputs,
  r: LboResult,
  sc: ScorecardResult,
): string {
  const flags = lboFlags(i, r);
  const lines: string[] = [];
  lines.push(`# Investment Memo — ${company}`);
  lines.push(`**Deal type:** Leveraged Buyout  |  **Recommendation:** ${sc.recommendation}  |  **Composite score:** ${sc.compositePct.toFixed(0)}/100`);
  lines.push("");
  lines.push("## 1. Transaction Overview");
  lines.push(`- Entry: ${x(i.entryMultiple)} EBITDA on ${usd(i.entryEbitda)} => EV ${usd(r.entryEv)}`);
  lines.push(`- Funded with ${usd(r.entryDebt)} debt (${x(i.leverage)} leverage) + ${usd(r.entryEquity)} equity (incl. ${usd(r.fees)} fees)`);
  lines.push(`- Hold: ${i.holdYears}y | EBITDA CAGR ${pct(i.ebitdaCagr)} | Exit ${x(i.exitMultiple)}`);
  lines.push("");
  lines.push("## 2. Returns");
  lines.push(`- Exit EBITDA: ${usd(r.exitEbitda)} | Exit EV: ${usd(r.exitEv)} | Exit net debt: ${usd(r.exitDebt)}`);
  lines.push(`- Exit equity: ${usd(r.exitEquity)}`);
  lines.push(`- **Equity IRR: ${pct(r.irr)} | MOIC: ${x(r.moic)}**`);
  lines.push("");
  lines.push("## 3. Value Creation Bridge");
  lines.push(`- EBITDA growth: ${usd(r.attribution.ebitdaGrowth)}`);
  lines.push(`- Multiple expansion: ${usd(r.attribution.multipleExpansion)}`);
  lines.push(`- Debt paydown: ${usd(r.attribution.debtPaydown)}`);
  lines.push(`- Fees (drag): ${usd(r.attribution.fees)}`);
  lines.push(`- **Total equity value created: ${usd(r.attribution.total)}**`);
  lines.push("");
  lines.push("## 4. Flags (rule-based vs. benchmarks)");
  for (const f of flags) {
    lines.push(`- ${icon(f.level)} **${f.metric}** (${f.value}): ${f.message}`);
  }
  lines.push("");
  lines.push("## 5. Scorecard");
  for (const l of sc.lines) {
    lines.push(`- ${l.label}: ${l.score}/5 (weight ${l.weight}, contributes ${l.contributionPct.toFixed(1)} pts)`);
  }
  lines.push("");
  lines.push("## 6. Recommendation");
  lines.push(`**${sc.recommendation}** — composite ${sc.compositePct.toFixed(0)}/100. ${recoNarrative(sc, flags)}`);
  return lines.join("\n");
}

function icon(level: FlagLevel): string {
  return level === "good" ? "🟢" : level === "warn" ? "🟡" : "🔴";
}

function recoNarrative(sc: ScorecardResult, flags: Flag[]): string {
  const bad = flags.filter((f) => f.level === "bad").length;
  if (bad > 0) return `${bad} red flag(s) must be resolved before committing capital.`;
  if (sc.compositePct >= 65) return "Profile clears the bar for active diligence.";
  return "Below the conviction bar — track against milestones.";
}
