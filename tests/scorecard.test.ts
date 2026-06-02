import { describe, it, expect } from "vitest";
import { scoreDeck, type ScorecardConfig } from "../src/engine/scorecard";
import vcConfig from "../src/config/scorecard.vc.json";

const config = vcConfig as ScorecardConfig;

describe("scoreDeck", () => {
  it("maps a perfect deck to 100 and the top band", () => {
    const scores = Object.fromEntries(config.categories.map((c) => [c.key, 5]));
    const r = scoreDeck(config, scores);
    expect(r.compositePct).toBeCloseTo(100, 6);
    expect(r.recommendation).toContain("INVEST");
  });

  it("maps an empty deck to 0 and PASS", () => {
    const r = scoreDeck(config, {});
    expect(r.compositePct).toBeCloseTo(0, 6);
    expect(r.recommendation).toBe("PASS");
  });

  it("line contributions sum to the composite", () => {
    const scores = Object.fromEntries(config.categories.map((c, idx) => [c.key, (idx % 5) + 1]));
    const r = scoreDeck(config, scores);
    const sum = r.lines.reduce((a, l) => a + l.contributionPct, 0);
    expect(sum).toBeCloseTo(r.compositePct, 6);
  });

  it("clamps out-of-range scores", () => {
    const scores = Object.fromEntries(config.categories.map((c) => [c.key, 99]));
    const r = scoreDeck(config, scores);
    expect(r.compositePct).toBeLessThanOrEqual(100 + 1e-9);
  });
});
