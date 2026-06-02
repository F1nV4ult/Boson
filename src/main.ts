import "./style.css";
import { runVc, type VcInputs } from "./engine/vc";
import { runLbo, type LboInputs } from "./engine/lbo";
import { scoreDeck, type ScorecardConfig } from "./engine/scorecard";
import { buildVcMemo, buildLboMemo } from "./engine/memo";
import { vcPreset, lboPreset } from "./config/presets";
import { vcFields, lboFields, type FieldDef } from "./ui/fields";
import vcScorecard from "./config/scorecard.vc.json";
import lboScorecard from "./config/scorecard.lbo.json";

type Mode = "vc" | "lbo";

const state = {
  mode: "vc" as Mode,
  company: "Acme Inc.",
  vc: { ...vcPreset } as VcInputs,
  lbo: { ...lboPreset } as LboInputs,
  scores: {} as Record<string, number>,
};

const configs: Record<Mode, ScorecardConfig> = {
  vc: vcScorecard as ScorecardConfig,
  lbo: lboScorecard as ScorecardConfig,
};

const fields: Record<Mode, FieldDef[]> = { vc: vcFields, lbo: lboFields };

// --- value <-> input conversion --------------------------------------------
function toInput(kind: FieldDef["kind"], v: number): number {
  return kind === "pct" ? round2(v * 100) : v;
}
function fromInput(kind: FieldDef["kind"], raw: number): number {
  return kind === "pct" ? raw / 100 : raw;
}
function stepFor(kind: FieldDef["kind"]): number {
  switch (kind) {
    case "pct": return 0.5;
    case "x": return 0.1;
    case "years": return 1;
    case "usd": return 1000;
    default: return 1;
  }
}
const round2 = (v: number) => Math.round(v * 100) / 100;

// --- tiny markdown renderer (headings, bold, lists) ------------------------
function md(src: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const out: string[] = [];
  let inList = false;
  for (const line of src.split("\n")) {
    if (line.startsWith("## ")) { closeList(); out.push(`<h3>${inline(line.slice(3))}</h3>`); }
    else if (line.startsWith("# ")) { closeList(); out.push(`<h2>${inline(line.slice(2))}</h2>`); }
    else if (line.startsWith("- ")) { if (!inList) { out.push("<ul>"); inList = true; } out.push(`<li>${inline(line.slice(2))}</li>`); }
    else if (line.trim() === "") { closeList(); }
    else { closeList(); out.push(`<p>${inline(line)}</p>`); }
  }
  closeList();
  function closeList() { if (inList) { out.push("</ul>"); inList = false; } }
  return out.join("");
}

// --- rendering --------------------------------------------------------------
const app = document.querySelector<HTMLDivElement>("#app")!;

function render() {
  app.innerHTML = `
    <header class="topbar">
      <div class="brand">
        <span class="logo">◉</span>
        <div>
          <h1>Boson</h1>
          <p class="tagline">Deterministic LBO &amp; VC memo engine — no AI, every number traceable.</p>
        </div>
      </div>
      <a class="parent" href="https://finvault.app" target="_blank" rel="noopener">part of FinVault</a>
    </header>

    <div class="modebar">
      <button data-mode="vc" class="${state.mode === "vc" ? "active" : ""}">VC / Startup Memo</button>
      <button data-mode="lbo" class="${state.mode === "lbo" ? "active" : ""}">LBO Model</button>
      <input id="company" class="company" value="${state.company}" aria-label="Company name" />
    </div>

    <main class="layout">
      <section class="card inputs">
        <h2>Assumptions</h2>
        <div class="grid">${renderFields()}</div>
        <h2>Scorecard <small>(${configs[state.mode].name})</small></h2>
        <div class="scores">${renderScores()}</div>
        <button id="run" class="run">Generate Memo</button>
      </section>
      <section class="card output" id="output">
        ${renderOutput()}
      </section>
    </main>
    <footer>Open-source · deterministic · ${fields[state.mode].length} inputs · math unit-tested with Vitest</footer>
  `;
  attach();
}

function renderFields(): string {
  return fields[state.mode]
    .map((f) => {
      const v = (state[state.mode] as unknown as Record<string, number>)[f.key];
      const suffix = f.kind === "pct" ? "%" : f.kind === "x" ? "x" : f.kind === "usd" ? "$" : "";
      return `
        <label class="field">
          <span>${f.label}${suffix ? ` <em>${suffix}</em>` : ""}</span>
          <input type="number" step="${stepFor(f.kind)}" data-field="${f.key}" data-kind="${f.kind}" value="${toInput(f.kind, v)}" />
          ${f.hint ? `<small>${f.hint}</small>` : ""}
        </label>`;
    })
    .join("");
}

function renderScores(): string {
  return configs[state.mode].categories
    .map((c) => {
      const val = state.scores[c.key] ?? 3;
      return `
        <label class="score">
          <span>${c.label} <b data-score-val="${c.key}">${val}</b>/5</span>
          <input type="range" min="0" max="5" step="1" data-score="${c.key}" value="${val}" />
        </label>`;
    })
    .join("");
}

function renderOutput(): string {
  const cfg = configs[state.mode];
  const scores = Object.fromEntries(cfg.categories.map((c) => [c.key, state.scores[c.key] ?? 3]));
  const sc = scoreDeck(cfg, scores);
  let memo: string;
  if (state.mode === "vc") memo = buildVcMemo(state.company, state.vc, runVc(state.vc), sc);
  else memo = buildLboMemo(state.company, state.lbo, runLbo(state.lbo), sc);
  return `
    <div class="output-actions">
      <button id="copy">Copy</button>
      <button id="download">Download .md</button>
    </div>
    <article class="memo">${md(memo)}</article>
    <textarea id="memo-src" hidden>${memo.replace(/</g, "&lt;")}</textarea>`;
}

function refreshOutput() {
  const out = document.querySelector<HTMLDivElement>("#output")!;
  out.innerHTML = renderOutput();
  attachOutput();
}

// --- events -----------------------------------------------------------------
function attach() {
  app.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => { state.mode = b.dataset.mode as Mode; state.scores = {}; render(); }),
  );
  app.querySelector<HTMLInputElement>("#company")!.addEventListener("input", (e) => {
    state.company = (e.target as HTMLInputElement).value || "Company";
  });
  app.querySelectorAll<HTMLInputElement>("[data-field]").forEach((input) =>
    input.addEventListener("input", () => {
      const key = input.dataset.field!;
      const kind = input.dataset.kind as FieldDef["kind"];
      (state[state.mode] as unknown as Record<string, number>)[key] = fromInput(kind, parseFloat(input.value) || 0);
    }),
  );
  app.querySelectorAll<HTMLInputElement>("[data-score]").forEach((input) =>
    input.addEventListener("input", () => {
      const key = input.dataset.score!;
      state.scores[key] = parseInt(input.value, 10);
      const label = app.querySelector(`[data-score-val="${key}"]`);
      if (label) label.textContent = input.value;
    }),
  );
  app.querySelector<HTMLButtonElement>("#run")!.addEventListener("click", refreshOutput);
  attachOutput();
}

function attachOutput() {
  const copy = document.querySelector<HTMLButtonElement>("#copy");
  const dl = document.querySelector<HTMLButtonElement>("#download");
  const src = () =>
    (document.querySelector<HTMLTextAreaElement>("#memo-src")!.value || "")
      .replace(/&lt;/g, "<");
  copy?.addEventListener("click", () => navigator.clipboard?.writeText(src()));
  dl?.addEventListener("click", () => {
    const blob = new Blob([src()], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${state.company.replace(/\s+/g, "_")}_memo.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

render();
