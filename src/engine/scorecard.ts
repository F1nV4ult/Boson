/**
 * Rule-based weighted scorecard.
 *
 * This replaces "AI judgement" with a transparent, established framework
 * (the Scorecard / Bill Payne method used by real angel groups): the analyst
 * scores each category on a fixed scale, and the engine combines them with
 * explicit, inspectable weights into a 0-100 composite and a recommendation
 * band. Nothing is hidden — the weights live in editable JSON config.
 */

export interface ScorecardCategory {
  key: string;
  label: string;
  weight: number; // relative weight; engine normalises by total weight
  description?: string;
}

export interface ScorecardBand {
  min: number; // inclusive lower bound on composite (0..100)
  label: string;
}

export interface ScorecardConfig {
  name: string;
  maxScore: number; // e.g. 5
  categories: ScorecardCategory[];
  bands: ScorecardBand[];
}

export interface ScorecardLine {
  key: string;
  label: string;
  score: number;
  weight: number;
  contributionPct: number; // contribution to the 0-100 composite
}

export interface ScorecardResult {
  compositePct: number;
  lines: ScorecardLine[];
  recommendation: string;
}

export function scoreDeck(
  config: ScorecardConfig,
  scores: Record<string, number>,
): ScorecardResult {
  const totalWeight = config.categories.reduce((a, c) => a + c.weight, 0) || 1;
  let composite = 0;

  const lines: ScorecardLine[] = config.categories.map((c) => {
    const raw = clamp(scores[c.key] ?? 0, 0, config.maxScore);
    const contribution = (c.weight / totalWeight) * (raw / config.maxScore) * 100;
    composite += contribution;
    return {
      key: c.key,
      label: c.label,
      score: raw,
      weight: c.weight,
      contributionPct: contribution,
    };
  });

  const band = [...config.bands]
    .sort((a, b) => b.min - a.min)
    .find((b) => composite >= b.min);

  return {
    compositePct: composite,
    lines,
    recommendation: band?.label ?? "n/a",
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
