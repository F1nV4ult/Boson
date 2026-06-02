/**
 * Core deterministic finance primitives.
 *
 * Every function here is pure (no side effects, no I/O) and unit-tested.
 * This is intentional: the whole value proposition of Boson is that any
 * number it produces can be traced back to one of these closed-form formulas
 * and explained on a whiteboard. No AI, no hidden state.
 */

/** Net Present Value. cashflows[0] occurs at t=0. */
export function npv(rate: number, cashflows: number[]): number {
  return cashflows.reduce(
    (acc, cf, t) => acc + cf / Math.pow(1 + rate, t),
    0,
  );
}

/**
 * Internal Rate of Return.
 *
 * Solves for the rate where NPV = 0 using Newton-Raphson, falling back to a
 * robust bisection search if Newton fails to converge (e.g. flat derivative).
 * Returns NaN when no sign change exists in the cashflows (no real IRR).
 */
export function irr(cashflows: number[], guess = 0.1): number {
  const maxIter = 100;
  const tol = 1e-7;
  let rate = guess;

  for (let i = 0; i < maxIter; i++) {
    let value = 0;
    let derivative = 0;
    for (let t = 0; t < cashflows.length; t++) {
      const base = Math.pow(1 + rate, t);
      value += cashflows[t] / base;
      if (t > 0) {
        derivative -= (t * cashflows[t]) / Math.pow(1 + rate, t + 1);
      }
    }
    if (Math.abs(value) < tol) return rate;
    if (derivative === 0) break;
    const next = rate - value / derivative;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - rate) < tol) return next;
    rate = next;
  }
  return bisectionIrr(cashflows);
}

function bisectionIrr(cashflows: number[]): number {
  let lo = -0.9999;
  let hi = 10;
  let flo = npv(lo, cashflows);
  let fhi = npv(hi, cashflows);
  if (flo * fhi > 0) return Number.NaN; // no sign change => no real root in range

  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fmid = npv(mid, cashflows);
    if (Math.abs(fmid) < 1e-7) return mid;
    if (flo * fmid < 0) {
      hi = mid;
      fhi = fmid;
    } else {
      lo = mid;
      flo = fmid;
    }
  }
  return (lo + hi) / 2;
}

/** Compound Annual Growth Rate between two values over a number of years. */
export function cagr(begin: number, end: number, years: number): number {
  if (begin <= 0 || years <= 0) return Number.NaN;
  return Math.pow(end / begin, 1 / years) - 1;
}

/** Multiple On Invested Capital. */
export function moic(proceeds: number, invested: number): number {
  return invested === 0 ? Number.NaN : proceeds / invested;
}

/** Annualised return implied by a single-cashflow MOIC over a holding period. */
export function irrFromMoic(multiple: number, years: number): number {
  if (multiple <= 0 || years <= 0) return Number.NaN;
  return Math.pow(multiple, 1 / years) - 1;
}

/** Round to a fixed number of decimals (display helper, kept pure). */
export function round(value: number, decimals = 2): number {
  const f = Math.pow(10, decimals);
  return Math.round(value * f) / f;
}
