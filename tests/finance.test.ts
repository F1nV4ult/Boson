import { describe, it, expect } from "vitest";
import { npv, irr, cagr, moic, irrFromMoic } from "../src/engine/finance";

describe("npv", () => {
  it("discounts future cashflows", () => {
    expect(npv(0.1, [-100, 110])).toBeCloseTo(0, 6);
    expect(npv(0, [-100, 50, 50])).toBeCloseTo(0, 6);
  });
});

describe("irr", () => {
  it("solves a simple two-period case", () => {
    // -100 today, 60 + 60 over two years => ~13.07%
    expect(irr([-100, 60, 60])).toBeCloseTo(0.1306, 3);
  });

  it("agrees with NPV (NPV at the IRR is ~0)", () => {
    const cf = [-1000, 200, 300, 400, 500];
    const r = irr(cf);
    expect(npv(r, cf)).toBeCloseTo(0, 4);
  });

  it("returns NaN when there is no sign change", () => {
    expect(Number.isNaN(irr([100, 200, 300]))).toBe(true);
  });
});

describe("cagr / moic", () => {
  it("computes CAGR", () => {
    expect(cagr(100, 200, 2)).toBeCloseTo(0.4142, 3);
  });
  it("computes MOIC", () => {
    expect(moic(250, 100)).toBe(2.5);
  });
  it("derives IRR from a MOIC over a holding period", () => {
    // 4x over 7 years => ~21.9%
    expect(irrFromMoic(4, 7)).toBeCloseTo(0.219, 2);
  });
});
