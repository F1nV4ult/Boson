import { describe, it, expect } from "vitest";
import { runVc } from "../src/engine/vc";
import { vcPreset } from "../src/config/presets";

describe("runVc", () => {
  const r = runVc(vcPreset);

  it("sizes the market top-down", () => {
    expect(r.market.sam).toBeCloseTo(40_000_000_000 * 0.15, 0);
    expect(r.market.som).toBeCloseTo(r.market.sam * 0.05, 0);
  });

  it("computes unit economics", () => {
    // LTV = (12000 * 0.78) / 0.12 = 78,000
    expect(r.unitEconomics.ltv).toBeCloseTo(78_000, 0);
    // LTV/CAC = 78,000 / 9,000 = 8.67
    expect(r.unitEconomics.ltvCacRatio).toBeCloseTo(8.667, 2);
    // payback = 9000 / (9360/12) = 11.54 months
    expect(r.unitEconomics.paybackMonths).toBeCloseTo(11.538, 2);
  });

  it("computes cap table dilution", () => {
    expect(r.capTable.postMoney).toBe(40_000_000);
    expect(r.capTable.investorOwnershipPct).toBeCloseTo(0.25, 6);
  });

  it("computes returns and the fund-returner check", () => {
    expect(r.returns.moic).toBeGreaterThan(1);
    expect(r.returns.exitProceeds).toBeGreaterThan(0);
    expect(typeof r.returns.returnsTheFund).toBe("boolean");
  });
});
