import type { LboInputs } from "../engine/lbo";
import type { VcInputs } from "../engine/vc";

/** A plausible Series-A global SaaS startup, used to seed the UI. */
export const vcPreset: VcInputs = {
  tam: 40_000_000_000,
  samPctOfTam: 0.15,
  targetSharePct: 0.05,
  acv: 12_000,
  grossMarginPct: 0.78,
  cac: 9_000,
  annualChurnPct: 0.12,
  cashOnHand: 8_000_000,
  monthlyBurn: 450_000,
  netNewArrPerMonth: 380_000,
  preMoney: 30_000_000,
  investment: 10_000_000,
  founderOwnershipPct: 0.62,
  optionPoolIncreasePct: 0.05,
  exitValuation: 750_000_000,
  yearsToExit: 7,
  futureDilutionPct: 0.45,
  fundSize: 150_000_000,
};

/** A mid-market buyout, used to seed the UI. */
export const lboPreset: LboInputs = {
  entryEbitda: 50_000_000,
  entryMultiple: 9,
  exitMultiple: 10,
  ebitdaCagr: 0.08,
  holdYears: 5,
  leverage: 5,
  interestRate: 0.09,
  cashSweepPct: 0.75,
  taxRate: 0.25,
  capexPctEbitda: 0.1,
  transactionFeesPct: 0.025,
};
