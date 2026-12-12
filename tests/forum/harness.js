/* Runs the real fault cases of cases.js through the diagnosis and the symptom-first walk.
 * Used by tests/forum-cases.test.mjs (regression guard) and tests/forum/report.mjs (hit-rate report). */
import { readFileSync } from "node:fs";
import { Thermo, ATM } from "../../src/core/thermo.js";
import { analyse, CAUSES } from "../../src/core/diagnose.js";
import * as DIAG from "../../src/core/diagnose.js";
const VERIFY_WARNINGS = DIAG.VERIFY_WARNINGS || [];
import { analyseCycle, APPROACH } from "../../src/core/cycle.js";
import { checkPlausibility } from "../../src/core/plausibility.js";
import { SYMPTOMS, NODES, nextNode } from "../../src/data/symptoms.js";

const data = JSON.parse(readFileSync(new URL("../../src/data/refrigerants.json", import.meta.url)));
export const TH = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, new Thermo(k, v)]));

/** Anchors for the "completed" mode: a typical operating point, used only to place the cycle. */
export const DEFAULT_FILL = { MLP: { meno: 35, lout: 0 }, VILP: { meno: 35, ulko: 2 }, ILP: { huone: 21, ulko: 2 }, PILP: { meno: 35, poisto: 21 } };

const S = (v) => ({ v, src: "sensor" });
const fin = Number.isFinite;

/**
 * Turns the reported facts into measurement fields.
 * mode "reported": only absolute readings, relative ones only where their anchor was reported.
 * mode "completed": missing anchors (supply water, brine out) taken from DEFAULT_FILL or case.fill, so that
 *   the cycle can be placed; nothing else is added. Relative facts are then turned into readings.
 */
export function buildMeasurements(c, mode) {
  const f = c.facts || {}, th = TH[c.ref], type = c.type || "MLP";
  const m = {};
  for (const k of ["meno", "paluu", "lin", "lout", "td", "imu", "neste", "hoyr", "ulko", "huone", "puhallus", "poisto", "jate", "teho", "virtaus", "taaj"])
    if (fin(f[k])) m[k] = S(f[k]);
  if (fin(f.lpg)) m.lp = S(f.lpg + ATM);
  if (fin(f.hpg)) m.hp = S(f.hpg + ATM);
  // saturation temperatures read from a gauge scale (cases-ext.js): evaporating on the dew line, condensing on the bubble line
  if (fin(f.te) && !m.lp) m.lp = S(th.pDew(f.te));
  if (fin(f.tc) && !m.hp) m.hp = S(th.pBub(f.tc));
  const filled = [];
  if (mode === "completed") {
    const fill = { ...DEFAULT_FILL[type], ...(c.fill || {}) };
    const need = (k) => !m[k];
    // supply water is needed for the high side unless a pressure is known; also the anchor of dtw/tdOverSupply
    if (type === "ILP") {
      if (need("huone") && !m.hp) { m.huone = S(fill.huone); filled.push("huone"); }
    } else if (need("meno") && (!m.hp || fin(f.dtw) || fin(f.tdOverSupply))) { m.meno = S(fill.meno); filled.push("meno"); }
    if ((type === "VILP" || type === "ILP") && need("ulko") && !m.lp) { m.ulko = S(fill.ulko); filled.push("ulko"); }
    if (type === "PILP" && need("poisto") && !m.lp) { m.poisto = S(fill.poisto); filled.push("poisto"); }
    if (type === "MLP" && need("lout") && (!m.lp || fin(f.dtb))) {
      if (fin(f.dtb) && m.lin) m.lout = S(m.lin.v - f.dtb);
      // brine in known: a typical 3 K brine ΔT, so that the fill does not invent a brine fault
      else if (m.lin) { m.lout = S(m.lin.v - 3); filled.push("lout"); }
      else { m.lout = S(fill.lout); filled.push("lout"); }
    }
  }
  if (fin(f.dtw) && m.meno && !m.paluu) m.paluu = S(m.meno.v - f.dtw);
  if (fin(f.dtb) && m.lout && !m.lin) m.lin = S(m.lout.v + f.dtb);
  if (fin(f.tdOverSupply) && m.meno && !m.td) m.td = S(m.meno.v + f.tdOverSupply);
  // superheat and subcooling need the saturation temperatures of the cycle as the engine places it
  if ((fin(f.sh) || fin(f.sc)) && (m.meno || m.hp)) {
    const cyc = analyseCycle(th, m, { type });
    if (cyc && fin(f.sh) && !m.imu) m.imu = S(cyc.t0 + f.sh);
    if (cyc && fin(f.sc) && !m.neste) m.neste = S(cyc.tcB - f.sc);
  }
  return { m, filled };
}

/** Diagnosis from measurements. Returns ranked cause ids or a reason why there is none. */
export function runAnalysis(c, mode) {
  const { m, filled } = buildMeasurements(c, mode);
  const ctx = { type: c.type || "MLP", mode: "heat" };
  const r = analyse(TH[c.ref], m, ctx);
  const ranked = r.causes.map((x) => x.id);
  const status = ranked.length ? "diagnosis" : r.cyc0 ? "healthy" : "no_cycle";
  return {
    status, ranked, filled, m,
    shares: r.causes.map((x) => [x.id, +x.share.toFixed(2)]),
    fired: r.fired.map((x) => x.id),
    faults: r.checks.filter((x) => x.level === "fault").map((x) => x.id),
    confidence: r.confidence,
  };
}

/** Symptom-first walk exactly as the UI does it (src/ui/app.js answer/symShares). */
export function runSymptom(c) {
  if (!c.sym) return null;
  const s = SYMPTOMS.find((x) => x.id === c.sym.id);
  const sc = { ...s.prior }, path = [];
  let node = s.start;
  for (let i = 0; node !== "end" && i < 20; i++) {
    const n = NODES[node], ans = c.sym.a[node];
    if (ans === undefined) { path.push(`${node}:–`); node = nextNode(n.skip ?? (n.a[1] || n.a[0]).next, c.type || "MLP"); continue; }
    const a = n.a[ans];
    for (const [k, w] of Object.entries(a.w)) sc[k] = (sc[k] || 0) + w;
    path.push(`${node}:${ans}`);
    node = nextNode(a.next, c.type || "MLP");
  }
  const arr = Object.entries(sc).map(([k, v]) => [k, Math.max(v, 0.05)]);
  const tot = arr.reduce((s, x) => s + x[1], 0);
  const ranked = arr.map(([id, v]) => ({ id, p: v / tot })).sort((x, y) => y.p - x.p);
  return { ranked: ranked.map((x) => x.id), shares: ranked.map((x) => [x.id, +x.p.toFixed(2)]), path };
}

export const hitAt = (ranked, expect, k) => !!ranked && ranked.slice(0, k).some((id) => expect.includes(id));

/** Plausibility check of a sensor case: did any check flag a fault, and does the diagnosis put sensor first. */
export function runSensor(c, mode = "completed") {
  const type = c.type || "MLP";
  const { m } = buildMeasurements({ ...c, type }, mode);
  const ctx = { type, mode: "heat" };
  const checks = checkPlausibility(m, ctx, analyseCycle(TH[c.ref], m, ctx));
  const faults = checks.filter((x) => x.level === "fault").map((x) => x.id);
  const verify = checks.filter((x) => VERIFY_WARNINGS.includes(x.id)).map((x) => x.id);
  const r = analyse(TH[c.ref], m, ctx);
  return { faults, verify, flagged: faults.length > 0 || verify.length > 0, top: r.causes[0]?.id ?? (r.cyc0 ? "healthy" : "no_cycle") };
}

export { CAUSES };
