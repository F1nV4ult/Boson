import { describe, it, expect } from "vitest";
import { runLbo } from "../src/engine/lbo";
import { lboPreset } from "../src/config/presets";

describe("runLbo", () => {
  const r = runLbo(lboPreset);

  it("computes entry sources & uses correctly", () => {
    // EV = 50m * 9 = 450m; fees = 2.5% => 11.25m; debt = 5x * 50m = 250m
    expect(r.entryEv).toBeCloseTo(450_000_000, 0);
    expect(r.fees).toBeCloseTo(11_250_000, 0);
    expect(r.entryDebt).toBeCloseTo(250_000_000, 0);
    expect(r.entryEquity).toBeCloseTo(211_250_000, 0);
  });

  it("produces a positive equity IRR and MOIC for a sound deal", () => {
    expect(r.irr).toBeGreaterThan(0);
    expect(r.moic).toBeGreaterThan(1);
  });

  it("attribution bridge reconciles to equity value created", () => {
    const equityGain = r.exitEquity - r.entryEquity;
    expect(r.attribution.total).toBeCloseTo(equityGain, 2);
  });

  it("pays down debt over the hold via the cash sweep", () => {
    expect(r.exitDebt).toBeLessThan(r.entryDebt);
    expect(r.schedule).toHaveLength(lboPreset.holdYears);
  });
});
