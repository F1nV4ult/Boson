# Boson

**A transparent, deterministic engine for leveraged-buyout models and VC / startup investment memos.**

Boson turns a set of assumptions into an institutional-style investment memo — for both **early-stage venture deals** and **leveraged buyouts** — without using any AI. Every number it prints traces back to a closed-form formula in the engine, and every flag traces back to an editable rule in [`src/config/benchmarks.json`](src/config/benchmarks.json). The point is that the whole thing can be explained on a whiteboard.

> Part of the **FinVault** family. Sibling to Aurum.

---

## Why no AI?

This is a deliberate design choice:

- **No black box.** The "intelligence" is codified financial frameworks (LBO mechanics, the Scorecard/Bill-Payne method, cohort unit economics) — not a model you can't inspect.
- **No dependency, no per-call cost, fully offline, fully testable.** The math lives in a pure TypeScript library with Vitest unit tests.
- **Explainable.** Same inputs → same memo, every time.

## What it does

Two modes sharing one core (template + weighted scorecard + benchmark flags):

### VC / Startup memo
- Market sizing: TAM → SAM → SOM from explicit assumptions
- Unit economics: LTV, LTV/CAC, CAC payback, burn multiple
- Runway
- Cap table & dilution (pre/post-money, ownership, option pool)
- Returns: ownership at exit, MOIC, IRR, and a **"does it return the fund?"** check

### LBO model
- Sources & uses (entry EV, debt, equity, fees)
- Debt schedule with FCF cash sweep
- Exit equity, **equity IRR**, **MOIC**
- **Returns attribution bridge** — EBITDA growth vs. multiple expansion vs. debt paydown (reconciles exactly to equity value created)

## Architecture

```
src/
  engine/        # pure, unit-tested calculation library (the centrepiece)
    finance.ts   # npv, irr (Newton-Raphson + bisection), cagr, moic
    lbo.ts       # LBO model + returns attribution
    vc.ts        # market sizing, unit economics, cap table, returns
    scorecard.ts # weighted rubric -> 0-100 composite -> recommendation band
    memo.ts      # deterministic memo assembly + benchmark flags
  config/        # editable JSON: scorecard weights, benchmark thresholds
  ui/            # vanilla TS form metadata
  main.ts        # vanilla UI (no framework)
tests/           # Vitest unit tests for the engine
```

**Stack:** Vanilla TypeScript + Vite + Vitest. Deploys as a static site to Vercel.

## Develop

```bash
npm install
npm run dev        # local dev server
npm test           # run the engine unit tests
npm run typecheck  # tsc --noEmit
npm run build      # production build to dist/
```

## Deploy

Configured for Vercel (`vercel.json`). Intended to run on a `boson.*` subdomain of FinVault.

## Disclaimer

Boson is an analytical and educational tool. Benchmark thresholds are illustrative rules-of-thumb and should be refreshed from current sources. Nothing here is investment advice.
