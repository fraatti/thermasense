/* Fault diagnosis from cycle features (sign patterns of research notes chapters 2 and 3.3, forum rules
 * S1–S21 of maalampofoorumi-vikatapaukset.json).
 *
 * Each rule looks at one feature. It fires when the value is past its limit; when it is past the limit by
 * more than its uncertainty it counts fully, otherwise half. Features that rest on an estimated
 * evaporating or condensing temperature count 0.6. Rules add weight to causes; the shares of the total are
 * shown as relative likelihoods, not certainties.
 */
import { analyseCycle, expectedCycle, directFeatures } from "./cycle.js";
import { checkPlausibility, suspectFields } from "./plausibility.js";

/** Causes: who can fix it (self = the owner, hvac = plumber/installer, ref = refrigeration technician
 *  with an F-gas certificate, service = manufacturer service). Texts: i18n "cause.<id>.name/.text/.check". */
export const CAUSES = {
  undercharge: { who: "ref" },
  heat_flow: { who: "self" },
  brine_flow: { who: "self" },
  txv_starved: { who: "ref" },
  txv_flood: { who: "ref" },
  liquid_restriction: { who: "ref" },
  overcharge: { who: "ref" },
  compressor: { who: "ref" },
  condenser_fouling: { who: "hvac" },
  evaporator_fouling: { who: "hvac" },
  sensor: { who: "self" },
  pressure_switch: { who: "service" },
  settings: { who: "self" },
  controls: { who: "service" },
};

/** Rule table. dir: "above" | "below" the limit. Weights per cause. src: where the rule comes from. */
export const RULES = [
  // Discharge superheat against the reference of a healthy cycle of this refrigerant in these conditions
  // (compression 65 %, SH 5 K): R32 runs some 30 K hotter than R407C, R290/R134a/R454C about 10 K cooler.
  // The upper limit never goes below S1's 40 K (Thermia R407C). The reference is pessimistic for units that
  // cool the compressor (injection, EEV), so the lower limit stays at 15 K and only drops for the cool fluids.
  { id: "dsh_high", f: "dsh", dir: "above", lim: (f) => (Number.isFinite(f.dshRef) ? Math.max(40, f.dshRef + 5) : 40), w: { undercharge: 2, txv_starved: 1, compressor: 0.7 }, src: "S1, vianhaku 2" },
  // low hot gas: liquid reaching the compressor, but also almost no mass flow (valve stuck shut, S4, forum C09/C27)
  // or a loose sensor (A01, A03); the plausibility view asks for a surface reading
  { id: "dsh_low", f: "dsh", dir: "below", lim: (f) => (Number.isFinite(f.dshRef) ? Math.max(8, Math.min(15, f.dshRef - 15)) : 15), w: { txv_flood: 1.5, txv_starved: 0.8, sensor: 0.8 }, src: "vianhaku 2, S4, A01" },
  // 115 °C is already a fault for R407C/R410A (forum C23, C26); for hot-running fluids such as R32 the limit
  // follows the healthy discharge temperature in these conditions (Tc + dshRef) plus a 10 K margin
  { id: "td_high", f: "td", dir: "above", lim: (f) => (Number.isFinite(f.tc) && Number.isFinite(f.dshRef) ? Math.max(115, f.tc + f.dshRef + 10) : 115), w: { undercharge: 1, compressor: 0.5, heat_flow: 0.5 }, src: "S6, Copeland ZH, C23" },
  { id: "sh_high", f: "sh", dir: "above", lim: 10, w: { undercharge: 1.5, txv_starved: 1.5, liquid_restriction: 0.5 }, src: "vianhaku 2, Sporlan 10-143" },
  { id: "sh_low", f: "sh", dir: "below", lim: 2.5, w: { txv_flood: 2.5 }, src: "vianhaku 2, S21" },
  { id: "sc_low", f: "sc", dir: "below", lim: 2, w: { undercharge: 2.5 }, src: "vianhaku 2" },
  { id: "sc_high", f: "sc", dir: "above", lim: 10, w: { overcharge: 1.5, liquid_restriction: 1.5 }, src: "vianhaku 2" },
  { id: "dtw_high", f: "dtw", dir: "above", lim: 10, w: { heat_flow: 3 }, src: "S2, S2b, S12" },
  { id: "dtw_low", f: "dtw", dir: "below", lim: 3, w: { undercharge: 0.5, compressor: 0.7 }, src: "vianhaku 3.2" },
  { id: "dtb_high", f: "dtb", dir: "above", lim: 5, w: { brine_flow: 3 }, src: "S4" },
  { id: "dtb_low", f: "dtb", dir: "below", lim: 1.5, w: { undercharge: 1, txv_starved: 1, compressor: 0.5 }, src: "S4" },
  { id: "dta_low", f: "dta", dir: "below", lim: 1.5, w: { undercharge: 1, txv_starved: 0.5 }, src: "vianhaku 3, omat mittaukset 10" },
  { id: "dti_low", f: "dti", dir: "below", lim: 12, w: { undercharge: 1, compressor: 0.5 }, src: "omat mittaukset 9" },
  { id: "suc_above_brine", f: "sucMinusBrine", dir: "above", lim: 1, w: { txv_starved: 1.5, undercharge: 0.5 }, src: "S5" },
  { id: "td_residual_high", f: "tdRes", dir: "above", lim: 15, w: { compressor: 1.5, undercharge: 1 }, src: "Li & Braun, vianhaku 3.2" },
  { id: "eta_low", f: "eta", dir: "below", lim: 0.3, w: { compressor: 1, undercharge: 1 }, src: "vianhaku 3.2" },
  { id: "appr_cond_high", f: "apprCond", dir: "above", lim: 6, w: { condenser_fouling: 2, overcharge: 0.5 }, src: "vianhaku 3.1" },
  { id: "appr_evap_high", f: "apprEvap", dir: "above", lim: 8, w: { evaporator_fouling: 1.5, undercharge: 1, txv_starved: 1 }, src: "vianhaku 3.1" },
  { id: "appr_air_high", f: "apprAir", dir: "above", lim: 12, w: { evaporator_fouling: 1.5, undercharge: 1, txv_starved: 1 }, src: "vianhaku 3.1" },
];
/** Combination rules: extra weight when the pattern of two features is distinctive. */
export const COMBOS = [
  // hot gas high and heating ΔT large: heating flow, not the refrigerant circuit (S2)
  { id: "combo_flow", all: ["dsh_high", "dtw_high"], w: { heat_flow: 2, undercharge: -1.5, compressor: -0.5 } },
  // superheat and subcooling both high: restriction in the liquid line, not undercharge (vianhaku 2)
  { id: "combo_restriction", all: ["sh_high", "sc_high"], w: { liquid_restriction: 3, undercharge: -2 } },
  // hot gas high with small subcooling: classic undercharge
  { id: "combo_undercharge", all: ["dsh_high", "sc_low"], w: { undercharge: 2 } },
  // superheat high with normal subcooling: the valve starves the evaporator, the charge is fine (Sporlan 10-143)
  { id: "combo_txv_sc_ok", all: ["sh_high"], ok: ["sc"], w: { txv_starved: 1.5, undercharge: -1 } },
  // cold hot gas and almost no heat from the brine: hardly any refrigerant flows (S4, lampopumput.info)
  { id: "combo_no_flow", all: ["dsh_low", "dtb_low"], w: { txv_starved: 2, compressor: 1, txv_flood: -2 } },
  // cold hot gas with no superheat: liquid floods back
  { id: "combo_flood", all: ["dsh_low", "sh_low"], w: { txv_flood: 1.5, txv_starved: -1, sensor: -0.5 } },
];
/** Plausibility warnings that ask for a check reading: they make a sensor fault a candidate. */
export const VERIFY_WARNINGS = ["brine_in_warm", "dtb_extreme", "dtw_extreme"];

/** Smallest margin that counts as clearly past a limit, in the feature's own unit. */
const MIN_MARGIN = { eta: 0.02, pr: 0.2 };
export const limitOf = (rule, f) => (typeof rule.lim === "function" ? rule.lim(f) : rule.lim);

function evalRule(rule, lim, x, unc, est) {
  if (!Number.isFinite(x) || !Number.isFinite(lim)) return 0;
  const over = rule.dir === "above" ? x - lim : lim - x;
  if (over <= 0) return 0;
  const s = over > Math.max(unc, MIN_MARGIN[rule.f] ?? 0.5) ? 1 : 0.5;
  return est ? s * 0.6 : s;
}

/** Complete analysis: cycle, plausibility, features without suspect sensors, ranked causes. */
export function analyse(th, m, ctx) {
  const cyc0 = analyseCycle(th, m, ctx);
  const checks = checkPlausibility(m, ctx, cyc0);
  const suspects = suspectFields(checks);
  const m2 = Object.fromEntries(Object.entries(m).filter(([k]) => !suspects.has(k)));
  // features only from trusted readings; the drawing falls back to all readings when too much is left out
  const cycF = suspects.size ? analyseCycle(th, m2, ctx) : cyc0;
  const cyc = cycF || cyc0;
  const ghost = expectedCycle(th, m2, ctx) || expectedCycle(th, m, ctx);
  const res = { cyc, cyc0, checks, suspects, ghost, fired: [], causes: [], healthy: false };
  // without a cycle the temperature differences and the hot gas reading are still judged
  const base = cycF || { ...directFeatures(m2), est: {} };
  const f = { ...base.f }, u = { ...base.u }, est = { ...(base.est || {}) };
  if (m2.td && Number.isFinite(m2.td.v)) { f.td = m2.td.v; u.td = 0.7; est.td = false; }
  const score = {};
  const fired = [];
  for (const rule of RULES) {
    const lim = limitOf(rule, f);
    const s = evalRule(rule, lim, f[rule.f], u[rule.f] ?? 0, est[rule.f]);
    if (!s) continue;
    fired.push({ id: rule.id, f: rule.f, x: f[rule.f], lim, ref: f.dshRef, s, est: !!est[rule.f], src: rule.src });
    for (const [c, w] of Object.entries(rule.w)) score[c] = (score[c] || 0) + w * s;
  }
  const ids = new Set(fired.map((x) => x.id));
  const okFeature = (k) => Number.isFinite(f[k]) && !fired.some((r) => r.f === k);
  for (const c of COMBOS) {
    if (!c.all.every((id) => ids.has(id))) continue;
    if (c.ok && !c.ok.every(okFeature)) continue;
    for (const [k, w] of Object.entries(c.w)) score[k] = (score[k] || 0) + w;
    fired.push({ id: c.id, combo: true });
  }
  // a fault found by the plausibility check is itself a cause
  const nFault = checks.filter((c) => c.level === "fault").length;
  if (nFault) score.sensor = (score.sensor || 0) + 2 + nFault;
  const nVerify = checks.filter((c) => VERIFY_WARNINGS.includes(c.id)).length;
  if (nVerify) score.sensor = (score.sensor || 0) + nVerify;
  const pos = Object.entries(score).filter(([, w]) => w > 0.05);
  const tot = pos.reduce((s, [, w]) => s + w, 0);
  res.causes = pos
    .sort((a, b) => b[1] - a[1])
    .map(([id, w]) => ({
      id, share: w / tot, weight: w, who: CAUSES[id]?.who,
      because: fired.filter((r) => !r.combo && RULES.find((x) => x.id === r.id).w[id] > 0),
    }));
  res.fired = fired;
  res.healthy = !!cyc0 && !res.causes.length;
  const top = res.causes[0];
  if (top) {
    const anyEst = top.because.some((b) => b.est);
    res.confidence = top.weight >= 4 && top.share >= 0.5 && !anyEst ? "likely" : top.weight >= 2.5 ? "probable" : "possible";
  }
  return res;
}
