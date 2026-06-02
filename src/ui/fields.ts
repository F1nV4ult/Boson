/** Form field metadata — drives auto-generated input forms for both modes. */
export type FieldKind = "usd" | "pct" | "x" | "num" | "years";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  step?: number;
  hint?: string;
}

export const vcFields: FieldDef[] = [
  { key: "tam", label: "TAM", kind: "usd", hint: "Total addressable market" },
  { key: "samPctOfTam", label: "SAM as % of TAM", kind: "pct" },
  { key: "targetSharePct", label: "Target share of SAM", kind: "pct" },
  { key: "acv", label: "ACV / ARPA", kind: "usd", hint: "Annual contract value" },
  { key: "grossMarginPct", label: "Gross margin", kind: "pct" },
  { key: "cac", label: "CAC", kind: "usd" },
  { key: "annualChurnPct", label: "Annual churn", kind: "pct" },
  { key: "cashOnHand", label: "Cash on hand", kind: "usd" },
  { key: "monthlyBurn", label: "Monthly net burn", kind: "usd" },
  { key: "netNewArrPerMonth", label: "Net new ARR / month", kind: "usd" },
  { key: "preMoney", label: "Pre-money", kind: "usd" },
  { key: "investment", label: "Investment", kind: "usd" },
  { key: "founderOwnershipPct", label: "Founder ownership (pre)", kind: "pct" },
  { key: "optionPoolIncreasePct", label: "Option pool increase", kind: "pct" },
  { key: "exitValuation", label: "Exit valuation", kind: "usd" },
  { key: "yearsToExit", label: "Years to exit", kind: "years" },
  { key: "futureDilutionPct", label: "Future dilution", kind: "pct" },
  { key: "fundSize", label: "Fund size", kind: "usd" },
];

export const lboFields: FieldDef[] = [
  { key: "entryEbitda", label: "Entry EBITDA", kind: "usd" },
  { key: "entryMultiple", label: "Entry multiple", kind: "x" },
  { key: "exitMultiple", label: "Exit multiple", kind: "x" },
  { key: "ebitdaCagr", label: "EBITDA CAGR", kind: "pct" },
  { key: "holdYears", label: "Hold period", kind: "years" },
  { key: "leverage", label: "Leverage (Debt/EBITDA)", kind: "x" },
  { key: "interestRate", label: "Cost of debt", kind: "pct" },
  { key: "cashSweepPct", label: "Cash sweep", kind: "pct" },
  { key: "taxRate", label: "Tax rate", kind: "pct" },
  { key: "capexPctEbitda", label: "Capex (% of EBITDA)", kind: "pct" },
  { key: "transactionFeesPct", label: "Transaction fees (% EV)", kind: "pct" },
];
