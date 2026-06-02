# Boson — Engine Handbook & PE/VC Reference

> A complete, plain-English map of everything currently inside Boson: the engines, the
> financial theory behind each formula, the data flow, the simplifying assumptions, and a
> curated reading list for the private-equity and venture-capital space.
>
> Read this top-to-bottom once and you'll be able to (a) explain any number the app
> produces, (b) write much sharper prompts for extending it, and (c) judge which directions
> are worth taking the project.

---

## 0. The one idea behind Boson

Boson converts **assumptions** into an **investment memo**, deterministically. There is **no
AI and no live data** anywhere in the pipeline. Every output number is a closed-form formula;
every qualitative flag is a rule in an editable config file. "Same inputs → same memo, every
time." That property is the whole point — it is what makes the tool explainable on a
whiteboard and trustworthy as a learning instrument.

Two analytical worlds share one core:

| | **VC mode** | **LBO mode** |
|---|---|---|
| Question | Will this early-stage company be a power-law winner? | Can we buy this mature business with debt and earn a strong equity return? |
| Driven by | Market, team, traction, unit economics | Cash flows, leverage, multiples |
| Return lens | Ownership × exit value (MOIC/IRR) | Equity IRR / MOIC after debt paydown |

The shared core = **calculation engine → weighted scorecard → benchmark flags → templated memo.**

---

## 1. Architecture at a glance

```
src/
  engine/          ← pure, unit-tested calculation library (no I/O, no framework, no AI)
    finance.ts     ← primitives: npv, irr, cagr, moic, irrFromMoic, round
    lbo.ts         ← Leveraged Buyout model + returns-attribution bridge
    vc.ts          ← market sizing, unit economics, runway, cap table, returns
    scorecard.ts   ← weighted rubric → 0–100 composite → recommendation band
    memo.ts        ← deterministic memo assembly + benchmark flag logic
    index.ts       ← barrel export (the engine's public surface)
  config/          ← the "knowledge", as editable data (this is the closest thing to a "pipeline")
    benchmarks.json     ← threshold rules that drive memo flags
    scorecard.vc.json   ← VC scorecard categories + weights + bands
    scorecard.lbo.json  ← LBO scorecard categories + weights + bands
    presets.ts          ← default input sets that seed the UI
  ui/
    fields.ts      ← form-field metadata (labels, units) that auto-generates the input forms
  main.ts          ← vanilla-TS UI: state, rendering, a tiny markdown renderer, export buttons
  style.css        ← dark / neon-blue theme
tests/             ← Vitest unit tests for finance / lbo / vc / scorecard
```

**Stack:** Vanilla TypeScript + Vite (build/dev) + Vitest (tests). Ships as a static site to
Vercel. No backend, no database, no network calls.

---

## 2. The calculation engine (theory + exact formulas)

Everything below matches the code line-for-line. Variable names are the ones used in the source.

### 2.1 `finance.ts` — the primitives

These are the building blocks every model reuses.

**NPV — Net Present Value**
```
npv(rate, cashflows) = Σ_t  cashflows[t] / (1 + rate)^t      (t = 0,1,2,…)
```
*Theory:* a dollar later is worth less than a dollar now; we discount each future cashflow back
to today. `cashflows[0]` is at t=0 (undiscounted).

**IRR — Internal Rate of Return**
```
IRR = the rate r where npv(r, cashflows) = 0
```
*Implementation:* **Newton–Raphson** iteration (fast) with a **bisection** fallback over
`[-99.99%, 1000%]` if Newton fails to converge (flat derivative, weird cashflows). Returns
`NaN` when there is no sign change in the cashflows (no real IRR exists).
*Why two methods:* Newton is fast but can diverge; bisection is slow but guaranteed to find a
root if one is bracketed. This belt-and-suspenders approach is a good thing to be able to
explain in an interview.

**CAGR — Compound Annual Growth Rate**
```
cagr(begin, end, years) = (end / begin)^(1/years) − 1
```

**MOIC — Multiple On Invested Capital**
```
moic(proceeds, invested) = proceeds / invested
```
The "X times your money" figure. 3.0x = you tripled the capital.

**IRR-from-MOIC** (used in VC, where there's one inflow and one outflow)
```
irrFromMoic(multiple, years) = multiple^(1/years) − 1
```
This is the annualised return implied by turning 1.0x into `multiple` over `years`. (It is the
single-cashflow special case of IRR.)

> **MOIC vs IRR — the key intuition:** MOIC ignores time; IRR is time-sensitive. 3x in 3 years
> is a far better IRR than 3x in 10 years. PE/VC always reports both.

---

### 2.2 `lbo.ts` — the Leveraged Buyout model

**The mechanic:** buy a company using a mix of your own **equity** and borrowed **debt**, use
the company's cash flow to pay down the debt over a holding period, then sell ("exit"). Because
debt amplifies returns on the equity slice, even modest improvements can produce large equity
IRRs — that's the "leverage" in LBO.

**Entry (Sources & Uses):**
```
entryEV     = entryEbitda × entryMultiple                 // enterprise value paid
fees        = entryEV × transactionFeesPct
entryDebt   = entryEbitda × leverage                      // leverage is "turns of EBITDA", e.g. 5x
entryEquity = entryEV + fees − entryDebt                  // what the sponsor must fund
```

**Each year of the hold (the debt schedule with a cash sweep):**
```
ebitda      = entryEbitda × (1 + ebitdaCagr)^year
interest    = debt × interestRate
capex       = ebitda × capexPctEbitda
pretax      = ebitda − interest − capex                   // simplified proxy
taxes       = max(0, pretax) × taxRate
fcf         = ebitda − interest − capex − taxes           // free cash flow
debtPaydown = min(debt, max(0, fcf) × cashSweepPct)       // "sweep" FCF to repay debt
debt        = debt − debtPaydown
```
*Theory — the "cash sweep":* lenders typically require excess free cash flow to repay debt
before it can be distributed. Paying debt down increases the equity's share of the enterprise
value over time ("deleveraging"), which is one of the three classic value-creation levers.

**Exit:**
```
exitEbitda  = EBITDA in the final year
exitEV      = exitEbitda × exitMultiple
exitEquity  = exitEV − exitDebt
```

**Equity return:** cashflows = `[−entryEquity, 0, 0, …, exitEquity]` → `IRR` and
`MOIC = exitEquity / entryEquity`. (No interim dividends are modelled — a simplification.)

**The returns-attribution bridge** — decomposes *why* the equity grew into the three classic
PE levers, plus the fee drag:
```
ebitdaGrowth      = (exitEbitda − entryEbitda) × entryMultiple
multipleExpansion = exitEbitda × (exitMultiple − entryMultiple)
debtPaydown       = entryDebt − exitDebt
fees              = −fees
total             = ebitdaGrowth + multipleExpansion + debtPaydown − fees
```
**This is an exact algebraic identity:** `total ≡ exitEquity − entryEquity`. (It's a unit test.)
The derivation:
```
exitEquity − entryEquity
  = (exitEV − exitDebt) − (entryEV + fees − entryDebt)
  = (exitEV − entryEV) + (entryDebt − exitDebt) − fees
  = [entryMult·(exitEbitda−entryEbitda) + exitEbitda·(exitMult−entryMult)]   ← EV change splits cleanly
    + (entryDebt − exitDebt) − fees
```
Being able to walk through this bridge — "how much of the return came from growing the business
vs. paying a higher multiple vs. just paying off debt?" — is exactly how PE investors talk about
deals.

---

### 2.3 `vc.ts` — the venture / early-stage model

There are no clean discounted cash flows in early-stage investing, so the toolkit is different:
market sizing, unit economics, runway, dilution, and a power-law return check.

**Market sizing (top-down TAM → SAM → SOM):**
```
sam = tam × samPctOfTam            // Serviceable Available Market
som = sam × targetSharePct         // Serviceable Obtainable Market
```
*Theory:* TAM = everyone who could ever buy; SAM = the slice you can actually serve; SOM = the
slice you can realistically win. The point is to make assumptions explicit, not to "guess big".

**Unit economics:**
```
grossProfitPerYear = acv × grossMarginPct
ltv                = grossProfitPerYear / annualChurnPct     // lifetime value
ltvCacRatio        = ltv / cac
paybackMonths      = cac / (grossProfitPerYear / 12)
burnMultiple       = monthlyBurn / netNewArrPerMonth
```
*Theory:*
- **LTV** uses the identity *average customer lifetime = 1 / churn* (so dividing annual gross
  profit by churn gives lifetime gross profit). Healthy SaaS aims for **LTV/CAC ≥ 3**.
- **CAC payback** = months to earn back the cost of acquiring a customer (gross-margin adjusted).
  Lower is better; <12 months is strong.
- **Burn multiple** (David Sacks) = dollars burned per dollar of *net new ARR* added. It's the
  single cleanest efficiency metric for a growth-stage startup. <1x is elite; >2x is a flag.

**Runway:**
```
runwayMonths = cashOnHand / monthlyBurn
```
How long until the company runs out of money. <12 months → must raise soon.

**Cap table & dilution:**
```
postMoney            = preMoney + investment
investorOwnershipPct = investment / postMoney
founderOwnershipPost = founderOwnershipPct × (1 − investorOwnershipPct − optionPoolIncreasePct)
```
*Theory:* a round's price is quoted **pre-money**; the investor's stake is their cheque divided
by the **post-money**. Founders are diluted both by the new money and by any new option pool
created for employees ("the option pool shuffle").

**Returns (the power-law check):**
```
ownershipAtExitPct  = investorOwnershipPct × (1 − futureDilutionPct)   // diluted by later rounds
exitProceeds        = ownershipAtExitPct × exitValuation
moic                = exitProceeds / investment
grossIrr            = moic^(1/yearsToExit) − 1
returnsFundMultiple = exitProceeds / fundSize
returnsTheFund      = returnsFundMultiple ≥ 1
```
*Theory — why "returns the fund?" matters:* VC returns follow a **power law** — a tiny number of
investments generate almost all the profit. A seed fund therefore asks of every deal: *if this
works, can this single position return the entire fund?* If not, it may be too small to matter
regardless of how "safe" it looks.

---

### 2.4 `scorecard.ts` — the qualitative judgement, made transparent

This deliberately replaces "AI assessment" with the **Scorecard / Bill-Payne method** used by
real angel groups: the analyst scores each category 0–5, and the engine combines them with
**explicit, inspectable weights** (stored in `config/*.json`).

```
contribution_i = (weight_i / Σweights) × (score_i / maxScore) × 100
composite      = Σ contribution_i                      // 0–100
recommendation = the band whose `min` is the highest value ≤ composite
```
Out-of-range scores are clamped to `[0, maxScore]`. The line contributions sum exactly to the
composite (unit-tested). Change the weights in the JSON and the recommendation changes — nothing
is hidden in code.

**Default VC weights:** Team 25, Market 20, Product 15, Traction 15, Moat 10, Business Model 10,
Terms 5. **Default LBO weights:** Cash-flow stability 25, Market position 20, Growth levers 15,
Management 15, Leverage capacity 15, Exit optionality 10. (Bands: 80+ Invest, 65+ Diligence, 45+
Track, else Pass.)

---

### 2.5 `memo.ts` — deterministic memo + flags

The memo is **assembled from a template**, not written by a model. Computed metrics and
benchmark thresholds decide which sentences and flags appear.

**Flag evaluation** (`evaluate(value, threshold)`):
```
if value is not finite            → "warn"   (n/a)
if "lowerIsBetter":
    value ≤ good → good;  value ≤ warn → warn;  else bad
else (higher is better):
    value ≥ good → good;  value ≥ warn → warn;  else bad
```
The thresholds live in `benchmarks.json`. Example VC flags compare LTV/CAC, CAC payback, burn
multiple and runway; LBO flags compare equity IRR, MOIC and entry leverage. Each flag renders as
🟢 / 🟡 / 🔴 with a one-line message, and the recommendation narrative counts red flags.

---

## 3. The "data pipeline" (be honest about what exists)

There is **no live data pipeline today.** What plays that role is a small set of **curated,
versioned, static files** — and that's a deliberate v1 choice (deterministic, offline, no keys).

```
benchmarks.json  ──┐
scorecard.*.json ──┼──►  engine (memo flags + scoring)  ──►  memo
presets.ts       ──┘                        ▲
user inputs (UI forms) ─────────────────────┘
```

- `benchmarks.json` — illustrative venture/buyout rules-of-thumb (LTV/CAC ≥ 3, payback ≤ 12–18
  mo, burn multiple, runway ≥ 18 mo, target IRR/MOIC, leverage limits). **These should be
  refreshed from current public reports** (see §5). They are not gospel.
- `scorecard.*.json` — the rubric weights and recommendation bands.
- `presets.ts` — a plausible Series-A SaaS and a mid-market buyout, used to seed the UI.

**If you ever want real data later**, the natural (still-no-AI) extensions are: import public
benchmark datasets as JSON, or add a thin serverless proxy (the way Aurum does) to pull, say,
public comparables — but none of that exists yet, and the engine doesn't need it to function.

---

## 4. Assumptions, simplifications & known limitations

Knowing these tells you exactly where the project can be deepened.

**LBO model**
- Single debt tranche (one blended `interestRate`); no revolver/TLB/mezzanine split, no covenants.
- `pretax = EBITDA − interest − capex` is a proxy; it ignores D&A vs. capex timing and working-capital swings.
- No interim dividends/recaps — all equity value is realised at exit.
- Constant `ebitdaCagr` and a single exit multiple (no scenario ramp).

**VC model**
- LTV uses a simple `1/churn` lifetime; no discounting of future gross profit, no cohort curves.
- Dilution is a single blended `futureDilutionPct`, not a modelled sequence of rounds.
- No liquidation preferences, participation, or option-pool waterfall at exit (proceeds are pro-rata).
- Top-down market sizing only (no bottom-up build).

**General**
- Benchmarks are illustrative, not sourced live.
- No taxes/fees on the investor side; gross returns only.

None of these are bugs — they're the scope line for v1. Each is a clean, well-defined place to
add depth (and a great talking point: "here's what I deliberately simplified and why").

---

## 5. PE / VC reference reading (curated)

Organised so you can go from zero → fluent. ⭐ = best starting point in its group.

### 5.1 Foundations — how the industries actually work
- ⭐ **"Secrets of Sand Hill Road"** — Scott Kupor (a16z). The clearest explanation of how VC
  funds, term sheets, and economics work, from a practitioner.
- **"Venture Deals"** — Brad Feld & Jason Mendelson. The standard reference on term sheets,
  cap tables, and the mechanics of a financing round. Maps directly onto Boson's VC mode.
- **"The Business of Venture Capital"** — Mahendra Ramsinghani. Broader, fund-formation-to-exit.
- **"Mastering Private Equity" / "Private Equity in Action"** — Claudia Zeisberger (INSEAD). The
  best structured textbook on PE/buyouts; case-driven companion volume.
- **"Lessons from Private Equity Any Company Can Use"** — Orit Gadiesh & Hugh MacArthur (Bain).

### 5.2 Narrative / context (fast, enjoyable, builds intuition)
- ⭐ **"The Power Law"** — Sebastian Mallaby. The definitive history of VC and *why* power-law
  returns drive everything (directly relevant to Boson's "returns the fund?" check).
- **"Barbarians at the Gate"** — Burrough & Helyar. The classic RJR Nabisco LBO story.
- **"King of Capital"** — David Carey & John Morris. The rise of Blackstone / modern PE.
- **"Zero to One"** — Peter Thiel. Monopoly/moat thinking that underlies VC's "Moat" category.

### 5.3 Modeling & valuation (the maths in Boson)
- ⭐ **"Investment Banking"** — Rosenbaum & Pearl. The industry-standard walkthrough of LBO
  models, comparable companies, DCF, and accretion/dilution. Read the LBO chapter against `lbo.ts`.
- **Aswath Damodaran** (NYU Stern) — free site, books, and lectures on valuation. The single best
  free resource on cost of capital, multiples, and DCF. (damodaran.com)
- **"Financial Modeling"** — Simon Benninga. Rigorous spreadsheet-modeling foundations.
- **Macabacus** and **Corporate Finance Institute (CFI)** — free tutorials on LBO/DCF mechanics.
- **Breaking Into Wall Street (BIWS)** / **Wall Street Prep (WSP)** — paid, but the gold standard
  for hands-on LBO modeling courses if you want to go deep.

### 5.4 Metrics & frameworks (sharpen Boson's benchmarks)
- ⭐ **a16z — "16 Startup Metrics" / "16 More"** — definitions of CAC, LTV, burn, churn, etc.
- **David Sacks — "The Burn Multiple"** — the source for Boson's burn-multiple flag.
- **Bessemer — "State of the Cloud" & efficiency metrics; the "Rule of 40"** — benchmark ranges.
- **KeyBanc / OpenView SaaS Benchmarks surveys** — annual, data-rich benchmark reports.
- **Carta** — practical guides + real data on cap tables, dilution, valuations, option pools.

### 5.5 Primary sources, data & standards (where real benchmarks come from)
- **NVCA** (National Venture Capital Association) — model legal documents + yearbook stats (US).
- **Invest Europe** and **AVCA** — European and African PE/VC association data (useful for your
  "global startups" angle).
- **PitchBook** and **Preqin** — the dominant private-market data platforms (paid; their free
  reports and blogs are excellent).
- **Cambridge Associates** — benchmark return indices for PE/VC funds.
- **ILPA** — Institutional Limited Partners Association: reporting templates and the LP perspective.
- **Y Combinator — the SAFE** + YC Library; **First Round Review**; **Sequoia / a16z** essays.

### 5.6 Blogs & newsletters (stay current)
- **Mergers & Inquisitions** (mergersandinquisitions.com) — PE/IB careers + modeling explainers.
- **Stratechery** (Ben Thompson) — strategy/moats for tech businesses.
- **SaaStr** (Jason Lemkin) — operator-grade SaaS metrics and go-to-market.
- **The Diff** (Byrne Hobart); **Net Interest** (Marc Rubinstein) — financial-sector deep dives.

> **Suggested first pass (≈ a weekend each):** *Secrets of Sand Hill Road* (VC), the LBO chapter
> of *Rosenbaum & Pearl* (PE), and a16z's "16 Metrics" post. Those three line up almost exactly
> with the three engines in Boson.

---

## 6. How to give Boson better prompts (using this document)

Now that you can name the parts, prompts get much more precise. A few patterns:

- **Reference the file/engine:** *"In `lbo.ts`, add a second debt tranche (a revolver and a term
  loan) with separate rates, and split interest accordingly."*
- **Reference the theory:** *"Add a liquidation-preference waterfall to the VC exit so proceeds
  aren't purely pro-rata — 1x non-participating preferred first."*
- **Reference a benchmark:** *"Refresh `benchmarks.json` burn-multiple thresholds to match
  Bessemer's latest ranges and cite the source in the file."*
- **Ask for the analysis, not just the feature:** *"Add a sensitivity table that varies exit
  multiple (×) against EBITDA CAGR (%) and outputs equity IRR — the classic PE two-way data table."*
- **Keep the invariant:** when in doubt, add *"and keep it deterministic / no AI, with a Vitest
  test that proves the new maths."* That preserves the project's whole thesis.

### Natural next directions (ranked by impact-for-effort)
1. **Sensitivity / scenario tables** (two-way data tables + tornado chart) — the most "PE/VC"
   feature you could add, and pure maths.
2. **CI workflow** running Vitest on every push (green checkmark for recruiters).
3. **Multi-tranche debt + simple covenants** in the LBO (depth that signals real PE knowledge).
4. **Liquidation preferences & a round-by-round dilution model** in VC.
5. **Sector/region benchmark presets** (leans into the "global startups" theme).
6. **DCF module** as a third deal type (rounds out the valuation trio: LBO, DCF, comps).

---

*Boson is an analytical and educational tool. Benchmark thresholds are illustrative and should be
refreshed from current sources. Nothing here is investment advice.*
