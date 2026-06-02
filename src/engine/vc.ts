/**
 * VC / early-stage startup model.
 *
 * Unlike the LBO, there are no clean cash flows to discount, so the maths is
 * the venture toolkit: market sizing (TAM/SAM/SOM), unit economics, runway,
 * cap-table dilution and a power-law "does this return the fund?" check.
 */
import { irrFromMoic, moic } from "./finance";

export interface VcInputs {
  // Market sizing
  tam: number; // total addressable market ($)
  samPctOfTam: number; // serviceable share of TAM (0..1)
  targetSharePct: number; // share of SAM the company can realistically win (0..1)

  // Unit economics
  acv: number; // annual contract value / ARPA ($/yr)
  grossMarginPct: number; // (0..1)
  cac: number; // fully-loaded customer acquisition cost ($)
  annualChurnPct: number; // logo/revenue churn per year (0..1)

  // Burn & runway
  cashOnHand: number; // ($)
  monthlyBurn: number; // net cash burn per month ($)
  netNewArrPerMonth: number; // net new ARR added per month ($)

  // Round / cap table
  preMoney: number; // ($)
  investment: number; // new money this round ($)
  founderOwnershipPct: number; // founders' ownership BEFORE this round (0..1)
  optionPoolIncreasePct: number; // new option pool created pre-round (0..1 of post)

  // Exit
  exitValuation: number; // ($)
  yearsToExit: number;
  futureDilutionPct: number; // total dilution from future rounds (0..1)
  fundSize: number; // investor's fund size ($)
}

export interface VcResult {
  market: { tam: number; sam: number; som: number };
  unitEconomics: {
    ltv: number;
    ltvCacRatio: number;
    paybackMonths: number;
    burnMultiple: number;
  };
  runwayMonths: number;
  capTable: {
    postMoney: number;
    investorOwnershipPct: number;
    founderOwnershipPostPct: number;
  };
  returns: {
    ownershipAtExitPct: number;
    exitProceeds: number;
    moic: number;
    grossIrr: number;
    returnsFundMultiple: number; // proceeds / fund size
    returnsTheFund: boolean;
  };
}

export function runVc(i: VcInputs): VcResult {
  // --- Market sizing -------------------------------------------------------
  const sam = i.tam * i.samPctOfTam;
  const som = sam * i.targetSharePct;

  // --- Unit economics ------------------------------------------------------
  const grossProfitPerYear = i.acv * i.grossMarginPct;
  const ltv = i.annualChurnPct > 0 ? grossProfitPerYear / i.annualChurnPct : Number.POSITIVE_INFINITY;
  const ltvCacRatio = i.cac > 0 ? ltv / i.cac : Number.NaN;
  const monthlyGrossProfit = grossProfitPerYear / 12;
  const paybackMonths = monthlyGrossProfit > 0 ? i.cac / monthlyGrossProfit : Number.NaN;
  const burnMultiple = i.netNewArrPerMonth > 0 ? i.monthlyBurn / i.netNewArrPerMonth : Number.NaN;

  // --- Runway --------------------------------------------------------------
  const runwayMonths = i.monthlyBurn > 0 ? i.cashOnHand / i.monthlyBurn : Number.POSITIVE_INFINITY;

  // --- Cap table -----------------------------------------------------------
  const postMoney = i.preMoney + i.investment;
  const investorOwnershipPct = postMoney > 0 ? i.investment / postMoney : Number.NaN;
  // Founders are diluted by both the new money and any fresh option pool.
  const founderOwnershipPostPct =
    i.founderOwnershipPct * (1 - investorOwnershipPct - i.optionPoolIncreasePct);

  // --- Returns -------------------------------------------------------------
  const ownershipAtExitPct = investorOwnershipPct * (1 - i.futureDilutionPct);
  const exitProceeds = ownershipAtExitPct * i.exitValuation;
  const dealMoic = moic(exitProceeds, i.investment);
  const grossIrr = irrFromMoic(dealMoic, i.yearsToExit);
  const returnsFundMultiple = i.fundSize > 0 ? exitProceeds / i.fundSize : Number.NaN;

  return {
    market: { tam: i.tam, sam, som },
    unitEconomics: { ltv, ltvCacRatio, paybackMonths, burnMultiple },
    runwayMonths,
    capTable: { postMoney, investorOwnershipPct, founderOwnershipPostPct },
    returns: {
      ownershipAtExitPct,
      exitProceeds,
      moic: dealMoic,
      grossIrr,
      returnsFundMultiple,
      returnsTheFund: returnsFundMultiple >= 1,
    },
  };
}
