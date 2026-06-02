/**
 * Leveraged Buyout (LBO) model.
 *
 * Classic sponsor maths: buy a business with a mix of equity and debt, grow
 * EBITDA, sweep free cash flow to pay down debt, then exit at a multiple and
 * measure the return on the *equity* that was put in.
 *
 * The returns attribution bridge decomposes the equity value created into the
 * three classic PE levers — EBITDA growth, multiple expansion and debt
 * paydown — minus transaction fees. By construction the bridge reconciles
 * exactly to (exit equity - entry equity).
 */
import { irr, moic } from "./finance";

export interface LboInputs {
  entryEbitda: number; // $m
  entryMultiple: number; // EV / EBITDA at entry (x)
  exitMultiple: number; // EV / EBITDA at exit (x)
  ebitdaCagr: number; // annual EBITDA growth (decimal, e.g. 0.08)
  holdYears: number;
  leverage: number; // net debt / EBITDA at entry (turns)
  interestRate: number; // blended cost of debt (decimal)
  cashSweepPct: number; // share of FCF used to repay debt (0..1)
  taxRate: number; // on pre-tax income (decimal)
  capexPctEbitda: number; // capex as a share of EBITDA (decimal)
  transactionFeesPct: number; // fees as a share of entry EV (decimal)
}

export interface LboYear {
  year: number;
  ebitda: number;
  interest: number;
  capex: number;
  taxes: number;
  fcf: number;
  debtStart: number;
  debtPaydown: number;
  debtEnd: number;
}

export interface LboResult {
  entryEv: number;
  fees: number;
  entryDebt: number;
  entryEquity: number;
  exitEbitda: number;
  exitEv: number;
  exitDebt: number;
  exitEquity: number;
  irr: number;
  moic: number;
  schedule: LboYear[];
  attribution: {
    ebitdaGrowth: number;
    multipleExpansion: number;
    debtPaydown: number;
    fees: number; // negative drag
    total: number; // == exitEquity - entryEquity
  };
}

export function runLbo(i: LboInputs): LboResult {
  const entryEv = i.entryEbitda * i.entryMultiple;
  const fees = entryEv * i.transactionFeesPct;
  const entryDebt = i.entryEbitda * i.leverage;
  // Equity must fund the enterprise value plus fees, net of debt raised.
  const entryEquity = entryEv + fees - entryDebt;

  const schedule: LboYear[] = [];
  let debt = entryDebt;
  let ebitda = i.entryEbitda;

  for (let y = 1; y <= i.holdYears; y++) {
    ebitda = i.entryEbitda * Math.pow(1 + i.ebitdaCagr, y);
    const interest = debt * i.interestRate;
    const capex = ebitda * i.capexPctEbitda;
    const pretax = ebitda - interest - capex; // simplified: EBITDA proxy for pre-tax
    const taxes = Math.max(0, pretax) * i.taxRate;
    const fcf = ebitda - interest - capex - taxes;
    const debtPaydown = Math.min(debt, Math.max(0, fcf) * i.cashSweepPct);
    const debtStart = debt;
    debt = debtStart - debtPaydown;
    schedule.push({
      year: y,
      ebitda,
      interest,
      capex,
      taxes,
      fcf,
      debtStart,
      debtPaydown,
      debtEnd: debt,
    });
  }

  const exitEbitda = ebitda;
  const exitEv = exitEbitda * i.exitMultiple;
  const exitDebt = debt;
  const exitEquity = exitEv - exitDebt;

  // Equity cashflows: outflow at t0, single proceeds at exit (no interim divs).
  const interim = Array(Math.max(0, i.holdYears - 1)).fill(0);
  const cashflows = [-entryEquity, ...interim, exitEquity];

  // Returns attribution bridge (reconciles to exitEquity - entryEquity).
  const ebitdaGrowth = (exitEbitda - i.entryEbitda) * i.entryMultiple;
  const multipleExpansion = exitEbitda * (i.exitMultiple - i.entryMultiple);
  const debtPaydown = entryDebt - exitDebt;
  const total = ebitdaGrowth + multipleExpansion + debtPaydown - fees;

  return {
    entryEv,
    fees,
    entryDebt,
    entryEquity,
    exitEbitda,
    exitEv,
    exitDebt,
    exitEquity,
    irr: irr(cashflows),
    moic: moic(exitEquity, entryEquity),
    schedule,
    attribution: {
      ebitdaGrowth,
      multipleExpansion,
      debtPaydown,
      fees: -fees,
      total,
    },
  };
}
