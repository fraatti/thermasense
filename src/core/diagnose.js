/* Fault diagnosis as a fault model (research notes chapters 2, 3 and 4; lampopumput.info matrix; forum rules
 * S1–S21 of maalampofoorumi-vikatapaukset.json).
 *
 * Every fault has a fingerprint: the expected state (low / normal / high) of every feature the app can
 * compute. All available observations are compared with all faults at once. An observation that fits a
 * fingerprint strengthens that fault and one that contradicts it weakens it; a missing observation changes
 * nothing but leaves the result less certain. Each fingerprint entry carries its source, and weaker sources
 * (a single forum observation) count less than physics, manufacturers or several agreeing sources.
 *
 * A sensor fault is one fault among the others, one hypothesis per reading: under it that reading says
 * nothing and everything else is expected to look healthy. One reading that disagrees with the rest therefore
 * points to its sensor, while several readings that move together the way a fingerprint predicts point to a
 * process fault (research notes 4.2, "odotusmalli").
 */
import { analyseCycle, expectedCycle, directFeatures, airApproach } from "./cycle.js";
import { checkPlausibility, suspectFields } from "./plausibility.js";
import { FIELDS } from "../data/fields.js";

/** Readings that can be wrong: the measurement fields (settings such as the number of phases are not readings). */
const READING_IDS = new Set(FIELDS.map((f) => f.id));

/** Causes. Texts: i18n "cause.<id>.name/.text/.check". */
export const CAUSES = {
  undercharge: {},
  heat_flow: {},
  brine_flow: {},
  txv_starved: {},
  txv_flood: {},
  liquid_restriction: {},
  overcharge: {},
  compressor: {},
  phase_reversal: {},
  condenser_fouling: {},
  desuperheater_fouling: {},
  evaporator_fouling: {},
  sensor: {},
  pressure_switch: {},
  settings: {},
  controls: {},
  // only from the symptom search: they leave no mark in the temperatures
  diverter_valve: {},
  defrost: {},
  soft_starter: {},
  noncondensable: {},
};

/** Normal bands of the features. dir: "above" | "below" marks the high or low edge; src: where it comes from.
 *  The ids name the deviation in the texts (i18n rule.<id>). */
export const RULES = [
  // Discharge superheat against the reference of a healthy cycle of this refrigerant in these conditions
  // (compression 65 %, SH 5 K): R32 runs some 30 K hotter than R407C, R290/R134a/R454C about 10 K cooler.
  // The upper limit never goes below S1's 40 K (Thermia R407C). The reference is pessimistic for units that
  // cool the compressor (injection, EEV), so the lower limit stays at 15 K and only drops for the cool fluids.
  { id: "dsh_high", f: "dsh", dir: "above", lim: (f, tr = {}) => (Number.isFinite(f.dshRef) ? Math.max(40, f.dshRef + 5) : 40) + (tr.tdHot ? 20 : 0), src: "S1, vianhaku 2" },
  // low hot gas: liquid reaching the compressor, but also almost no mass flow (valve stuck shut, S4, forum C09/C27)
  // or a loose sensor (A01, A03); the plausibility view asks for a surface reading
  { id: "dsh_low", f: "dsh", dir: "below", lim: (f, tr = {}) => (tr.evi ? 8 : Number.isFinite(f.dshRef) ? Math.max(8, Math.min(15, f.dshRef - 15)) : 15), src: "vianhaku 2, S4, A01" },
  // 115 °C is already a fault for R407C/R410A (forum C23, C26); for hot-running fluids such as R32 the limit
  // follows the healthy discharge temperature in these conditions (Tc + dshRef) plus a 10 K margin
  { id: "td_high", f: "td", dir: "above", lim: (f, tr = {}) => (Number.isFinite(tr.tdTrip) ? tr.tdTrip - 5 : Number.isFinite(f.tc) && Number.isFinite(f.dshRef) ? Math.max(115, f.tc + f.dshRef + 10) : 115), src: "S6, Copeland ZH, C23" },
  { id: "sh_high", f: "sh", dir: "above", lim: 10, src: "vianhaku 2, Sporlan 10-143" },
  { id: "sh_low", f: "sh", dir: "below", lim: 2.5, src: "vianhaku 2, S21" },
  { id: "sc_low", f: "sc", dir: "below", lim: 2, src: "vianhaku 2" },
  { id: "sc_high", f: "sc", dir: "above", lim: 10, src: "vianhaku 2" },
  { id: "dtw_high", f: "dtw", dir: "above", lim: 10, src: "S2, S2b, S12" },
  // a small ΔT is a fault only when the output is known to be full: an inverter without its speed may just be
  // modulating down (tests/forum/invertteri.md), so the low edges are left out for it
  { id: "dtw_low", f: "dtw", dir: "below", lim: (f, tr = {}) => (tr.inv && !Number.isFinite(f.hz) ? NaN : 3), src: "vianhaku 3.2" },
  { id: "dtb_high", f: "dtb", dir: "above", lim: 5, src: "S4" },
  { id: "dtb_low", f: "dtb", dir: "below", lim: (f, tr = {}) => (tr.inv && !Number.isFinite(f.hz) ? NaN : 1.5), src: "S4" },
  // air units: a weak fan or a blocked filter makes the indoor air ΔT large (supply air far above the room);
  // omat mittaukset 9
  { id: "dti_high", f: "dti", dir: "above", lim: 32, src: "omat mittaukset 9" },
  { id: "dti_low", f: "dti", dir: "below", lim: (f, tr = {}) => (tr.inv && !Number.isFinite(f.hz) ? NaN : 12), src: "omat mittaukset 9" },
  // exhaust air heat pump: the room air cools about 22 K in the evaporator (Shirani et al. 2021 field data: 18.5 →
  // −3.4 °C while running). A small air flow (blocked filter, fan, air flow set too low) cools it more, a weak
  // refrigerant side less
  { id: "dta_high", f: "dta", dir: "above", lim: 28, src: "Shirani 2021" },
  { id: "dta_low", f: "dta", dir: "below", lim: 12, src: "Shirani 2021" },
  { id: "suc_above_brine", f: "sucMinusBrine", dir: "above", lim: 1, src: "S5" },
  { id: "td_residual_high", f: "tdRes", dir: "above", lim: 15, src: "Li & Braun, vianhaku 3.2" },
  { id: "eta_low", f: "eta", dir: "below", lim: 0.3, src: "vianhaku 3.2" },
  // three-phase current unbalance (max − min) / mean: above about 10 % a winding, contact, fuse or soft starter fault
  { id: "iunb_high", f: "iUnb", dir: "above", lim: 10, src: "NEMA MG 1; vianhaku cop5" },
  // desuperheater: share of the possible cooling of the hot gas (cycle.js). Below 0.3 it hardly cools the gas:
  // scale or magnetite in it, or its water not flowing (physics; SWEP; forum C28)
  { id: "ds_eff_low", f: "dsEff", dir: "below", lim: 0.3, src: "fysiikka, SWEP, C28" },
  { id: "appr_cond_high", f: "apprCond", dir: "above", lim: 6, src: "vianhaku 3.1" },
  { id: "appr_evap_high", f: "apprEvap", dir: "above", lim: 8, src: "vianhaku 3.1" },
  // air evaporator: the expected approach at the compressor speed + 4 K (14 K at 60 Hz or with no speed, 11 K at
  // 30 Hz, 16 K at 90 Hz). Healthy on/off units run 11–14 K at full load (limit 16 K when the unit is set to
  // on/off), and frost adds 5–8 K before a defrost, so a reading just before a defrost is not a fault by itself
  // (tests/forum/approach-air.md, invertteri.md)
  { id: "appr_air_high", f: "apprAir", dir: "above", lim: (f, tr = {}) => airApproach(f.hz, !!tr.onoff).a + 4, src: "approach-air.md: Xu 2026, ACHR, OEM" },
  { id: "appr_exh_high", f: "apprExh", dir: "above", lim: 10, src: "vianhaku 3.1 (lamellihöyrystin)" },
  { id: "appr_exhin_high", f: "apprExhIn", dir: "above", lim: 34, src: "Shirani 2021 + vianhaku 3.1" },
];


/** Expected state of a feature under a fault, as probabilities of [low, normal, high]. */
const CODE = {
  // a fault shows in degrees: a mild one leaves some of its features still normal, hence the normal share
  // the defining sign of a fault (a flow fault without its ΔT is hardly possible)
  "+++": [0.01, 0.06, 0.93], "---": [0.93, 0.06, 0.01],
  "++": [0.02, 0.2, 0.78], "+": [0.04, 0.46, 0.5], "+0": [0.04, 0.61, 0.35],
  0: [0.03, 0.94, 0.03],
  "-0": [0.35, 0.61, 0.04], "-": [0.5, 0.46, 0.04], "--": [0.78, 0.2, 0.02],
  "±": [0.3, 0.15, 0.55], "?": [0.3, 0.4, 0.3],
};
/** How much a fingerprint entry counts by the kind of its source (exponent of its likelihood). */
export const SOURCE_WEIGHT = { phys: 1, mfr: 1, multi: 1, study: 0.9, general: 0.8, forum: 0.6 };
/** Features that repeat another one count less: td and the residual follow the discharge superheat, and the
 *  suction gas against the brine follows the superheat. */
const FEATURE_WEIGHT = { td: 0.5, tdRes: 0.6, sucMinusBrine: 0.5 };

/**
 * Fingerprints. prior: how common the fault is among units brought to diagnosis (forum case counts, Danfoss
 * DHP and Weigert 2022: most alarms come from the water or brine side). fp: feature → code or [code, source
 * kind]; a feature that is not listed is expected normal. src: the kind of the fault's sources by default.
 */
export const FAULTS = {
  healthy: { prior: 0.22, src: "phys", fp: {} },
  undercharge: { prior: 0.12, src: "multi", ref: "vianhaku 2, 3.3; lampopumput.info 1; S6", fp: {
    // subcooling is the first sign; the valve holds the superheat and the hot gas only rises as it gets worse
    // (research notes 2: with an EEV subcooling is the best sign)
    dsh: "+", td: "+", sh: "+", sc: "--", dtw: "-0", dtb: "-0", dti: "-", sucMinusBrine: "+0",
    tdRes: "+0", eta: "-0", apprEvap: "+0", apprAir: "+0", dta: "-", apprExh: "+0", apprExhIn: "+0" } },
  overcharge: { prior: 0.03, src: "multi", ref: "vianhaku 2; lampopumput.info 2", fp: {
    dsh: "-0", sh: "-0", sc: "++", apprCond: "+", eta: "-0" } },
  heat_flow: { prior: 0.1, src: "multi", ref: "S2, S12; vianhaku 2; Danfoss DHP", fp: {
    dtw: "+++", dti: "+++", dsh: "+", td: "+0", apprCond: "+0", sc: "+0" } },
  condenser_fouling: { prior: 0.04, src: "general", ref: "vianhaku 2, 3.1", fp: {
    apprCond: "+++", dsh: "+0", td: "+0", sc: "-0", eta: "-0" } },
  // only with a desuperheater (ctx.ds): it hardly cools the hot gas, so the condenser takes the superheat too
  // and condenses a little higher. Scale from hard water (its walls run 80–100 °C, SWEP: scale seldom below 65 °C),
  // magnetite or sludge from the tank, or its water flow stopped (forum C28: blocked by sludge, back-flushed)
  desuperheater_fouling: { prior: 0.05, src: "phys", ds: true, ref: "C28; SWEP; fysiikka", fp: {
    dsEff: "---", apprCond: "+0", dsh: "+0" } },
  brine_flow: { prior: 0.08, src: "multi", ref: "S4; vianhaku 2; lampopumput.info 6", fp: {
    dtb: "+++", dsh: "+", td: "+0", sh: "+0", apprEvap: "+0", apprAir: "+",
    // exhaust air: the small air flow is cooled far below the room air, close to the evaporating temperature
    dta: "+++", apprExh: "-0", apprExhIn: "++" } },
  evaporator_fouling: { prior: 0.05, src: "general", ref: "vianhaku 2, 3.1", fp: {
    apprEvap: "+++", apprAir: "+++", dsh: "+0", eta: "-0", dta: "-0", apprExh: "+++", apprExhIn: "++" } },
  liquid_restriction: { prior: 0.03, src: "multi", ref: "vianhaku 2; Sporlan 10-143", fp: {
    sh: "++", sc: "++", dsh: "+", dtw: "-0", dtb: "-0", apprEvap: "+", dta: "-0", apprExh: "+" } },
  // a starving valve either overheats the gas (C02, C23) or, nearly shut, passes so little that the hot gas goes
  // cold (forum C09, C27/A04): the discharge superheat may sit at either end, about as often. A flooding valve
  // (lampopumput.info 4) is the other cause of a cold hot gas; the superheat and the brine ΔT tell them apart
  // (analyse asks for them when both are candidates)
  txv_starved: { prior: 0.1, src: "multi", ref: "Sporlan 10-143; S4, S5, S9; Danfoss TEV", fp: {
    sh: "++", sc: "+", dsh: ["±", "forum"], td: "+", dtb: "-", sucMinusBrine: "++", apprEvap: "+",
    apprAir: "+", eta: "-0", dta: "-", apprExh: "+", apprExhIn: "+" } },
  txv_flood: { prior: 0.04, src: "multi", ref: "Sporlan 10-143; vianhaku 2; lampopumput.info 4", fp: {
    sh: "---", dsh: "--", sc: "-0", tdRes: "-0" } },
  // air or nitrogen left in the circuit: the condensing pressure is above what the water and the liquid explain,
  // so the subcooling computed from it is large while the condenser approach grows (Sporlan P-T, research notes 2)
  noncondensable: { prior: 0.02, src: "multi", ref: "vianhaku 2; Sporlan P-T", fp: {
    apprCond: "++", sc: "+", dsh: "-0", eta: "-0" } },
  // also a leaking four-way valve on air units: hot gas passes to the suction side (research notes 2, forum M07)
  compressor: { prior: 0.08, src: "study", ref: "Li & Braun; S1, S14; vianhaku 2", fp: {
    tdRes: "++", eta: "--", dsh: "+", td: "++", dtw: "-", dtb: "-", dti: "-", dta: "-", iUnb: "+0" } },
  // three-phase scroll running backwards after electrical work (wrong phase sequence): it hardly compresses, so the
  // hot gas stays lukewarm and neither the water nor the brine changes temperature (Danfoss DHP troubleshooting)
  phase_reversal: { prior: 0.01, src: "mfr", ref: "Danfoss DHP", fp: {
    dsh: "---", td: "--", tdRes: "--", dtw: "--", dtb: "--", dti: "--", dta: "--", eta: "---", sh: "+0" } },
  // a missing or weak phase (soft starter, contactor, fuse) or a winding fault: the phase currents differ
  soft_starter: { prior: 0.02, src: "multi", ref: "vianhaku cop5; NEMA MG 1", fp: {
    iUnb: "+++", eta: "-0", tdRes: "+0" } },
};

/** Pump type changes how common the faults are: air units have no brine circuit and the ILP no water circuit;
 *  heat source and heating side flows are then air flows (outdoor and indoor fan or filter);
 *  their leaks (flare joints) are the most common refrigerant fault and their valves are mostly electronic,
 *  while the outdoor coil frosts and fouls (lampopumput.info 1 and 6, forum S16, research notes 3.3). */
const TYPE_PRIOR = {
  MLP: { evaporator_fouling: 0.5 },
  VILP: { undercharge: 1.6, txv_starved: 0.6, evaporator_fouling: 1.5 },
  // ILP compressors are single-phase: no phase sequence
  ILP: { undercharge: 1.6, txv_starved: 0.6, evaporator_fouling: 1.5, condenser_fouling: 1.5, phase_reversal: 0 },
  // exhaust air units are factory-sealed and run on room air: the filter, the fan and the air flow setting and a
  // dusty coil dominate (lampopumput.info: 19 exhaust air cases, none a refrigerant leak)
  PILP: { brine_flow: 1.8, evaporator_fouling: 1.5, undercharge: 0.6 },
};
/** A desuperheater changes how common the faults are: it is the hottest heat exchanger and is often on tank or
 *  tap water, and these units have long served in Finland (forum C14, C28, S12: magnetite in the condenser and
 *  hoses; Tero's experience: fouled exchangers are common in superheat pumps). */
const DS_PRIOR = { condenser_fouling: 1.5 };
/** Prior of one reading being wrong (forum: sensor faults are about a tenth of the cases). */
const SENSOR_PRIOR = 0.015;
/** Bayes factor for a sensor hypothesis from the plausibility checks on its reading. */
/** tdAfterDs: a hot gas only a few kelvins above condensing in a unit with a desuperheater is far more often a sensor
 *  on the pipe after the desuperheater than a fault; it used to win only by the shares of readings nothing rests on. */
const CHECK_FACTOR = { fault: 60, warn: 2.5, tdAfterDs: 8 };
/** Smallest likelihood ratio against a healthy unit before any fault is named. */
const MIN_LR = 3;
/** Plausibility warnings that ask for a check reading: they make a sensor fault a candidate. */
export const VERIFY_WARNINGS = ["brine_in_warm", "dtb_extreme", "dtw_extreme", "energy_balance", "td_after_ds"];

/** Smallest margin that counts as clearly past a limit, in the feature's own unit. */
const MIN_MARGIN = { eta: 0.02, pr: 0.2, iUnb: 3, dsEff: 0.05 };
export const limitOf = (rule, f, traits) => (typeof rule.lim === "function" ? rule.lim(f, traits || {}) : rule.lim);

const fin = Number.isFinite;
const phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
function erf(x) { // Abramowitz–Stegun 7.1.26, |error| < 1.5e-7
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

/** Observed state of every feature: probabilities of [low, normal, high] given the value and its uncertainty. */
function observe(f, u, est, traits) {
  const obs = {};
  for (const rule of RULES) {
    const x = f[rule.f];
    if (!fin(x)) continue;
    const lim = limitOf(rule, f, traits);
    if (!fin(lim)) continue;
    const o = (obs[rule.f] ||= { f: rule.f, x, est: !!est[rule.f], lo: null, hi: null, p: [0, 1, 0] });
    const sd = Math.max(u[rule.f] ?? 0, MIN_MARGIN[rule.f] ?? 0.5) / 2;
    if (rule.dir === "above") { o.hi = { rule, lim }; o.p[2] = phi((x - lim) / sd); }
    else { o.lo = { rule, lim }; o.p[0] = phi((lim - x) / sd); }
    o.p[1] = Math.max(0, 1 - o.p[0] - o.p[2]);
  }
  for (const o of Object.values(obs)) o.state = o.p.indexOf(Math.max(...o.p));
  return obs;
}

/** Expected [low, normal, high] of a feature under a fault, folded onto the sides the feature has. */
function expect(fault, o) {
  const e = fault.fp[o.f] ?? 0;
  const [code, kind] = Array.isArray(e) ? e : [e, fault.src];
  const q = CODE[code].slice();
  if (!o.lo) { q[1] += q[0]; q[0] = 0; }
  if (!o.hi) { q[1] += q[2]; q[2] = 0; }
  return { q, w: (SOURCE_WEIGHT[kind] ?? 1) * (FEATURE_WEIGHT[o.f] ?? 1) };
}
const match = (q, p) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2];

/** A unit with an electronic expansion valve holds the superheat at its setpoint, so an undercharge shows in the
 *  subcooling and the discharge, not in the superheat (research notes 2). */
function withTraits(id, fault, traits, type) {
  if (traits.eev && id === "undercharge") fault = { ...fault, fp: { ...fault.fp, sh: 0, sucMinusBrine: 0 } };
  // an inverter raises its speed to hold the output when the charge runs low (Boahen et al. 2023; Bellanco et al.
  // 2022), so without the speed the ΔTs stay normal; with the speed the scaled ΔT falls as the speed rises
  if (traits.inv && traits.noHz && id === "undercharge") fault = { ...fault, fp: { ...fault.fp, dtw: 0, dtb: 0, dti: 0 } };
  // ground source units: a hot gas far above the supply with the water flow fine is above all a worn compressor
  // (forum S1, S14: in brazed circuits a lack of refrigerant is rare). Tested with the simulator (tests/sim): the
  // compressor rises from 31 to 36 % top-1 without pressures (display readings: top-3 8 → 17 %); undercharge loses
  // its few top-1 hits with display readings (3 → 0 %, top-3 unchanged)
  if (type === "MLP" && id === "compressor") return { ...fault, fp: { ...fault.fp, dsh: ["++", "forum"] } };
  return fault;
}

/** Readings each feature rests on (hi/lo: the reading that placed the condensing or evaporating side). */
function featureDeps(cyc) {
  const H = cyc?.hi ? [cyc.hi.how] : [], L = cyc?.lo ? [cyc.lo.how] : [];
  return {
    dsh: ["td", ...H], td: ["td"], sh: ["imu", ...L], sc: ["neste", ...H], tdRes: ["td", "imu", ...H, ...L],
    dtw: ["meno", "paluu"], dtb: ["lin", "lout"], dti: ["puhallus", "huone"], dta: ["poisto", "jate"],
    sucMinusBrine: ["imu", "lin"], iUnb: ["virta1", "virta2", "virta3"],
    eta: ["virtaus", "teho", "virta", "virta1", "virta2", "virta3", "jannite", "meno", "paluu", ...(cyc?.copBasis?.fluid ? ["lin", "ulko", "puhallus", "poisto", "jate"] : [...H, ...L])],
    dsEff: ["td", "tdj", "tvi", ...H],
    apprCond: ["meno", ...H], apprEvap: ["lout", ...L], apprAir: ["ulko", ...L], apprExh: ["jate", ...L], apprExhIn: ["poisto", ...L],
  };
}

/** What a healthy unit would read at a sensor, from the other readings; NaN when it cannot be told. */
function predictReading(k, m, cyc, ctx) {
  const v = (x) => (m[x] && fin(m[x].v) ? m[x].v : NaN);
  switch (k) {
    case "td": return cyc ? cyc.T2pred : NaN;
    case "imu": return cyc ? cyc.t0 + 5 : NaN;
    case "neste": return cyc ? cyc.tcB - 3 : NaN;
    case "meno": return v("paluu") + 7;
    case "paluu": return v("meno") - 7;
    case "lin": return v("lout") + 3.5;
    case "lout": return v("lin") - 3.5;
    case "lauh": return v("meno") + 3;
    case "poisto": return v("jate") + 22;
    case "jate": return v("poisto") - 22;
    case "hoyr": return ctx.type === "MLP" ? v("lout") - 4 : ctx.type === "PILP" ? (fin(v("jate")) ? v("jate") - 6 : v("poisto") - 27) : v("ulko") - 10;
    default: return NaN;
  }
}

/** Traits from the unit choices of the analysis view: a superheat pump (ds "hot") runs a hot discharge by design
 *  (95–105 °C, forum S6 and maalampofoorumi notes), and the expansion valve type decides whether the superheat
 *  tells the charge (presets.js). */
export function unitTraits({ ds = "", valve = "" } = {}) {
  const t = {};
  if (ds === "hot") t.tdHot = true;
  if (valve === "eev") t.eev = true;
  if (valve === "txv") t.txv = true;
  return t;
}

/** Traits of the compressor (tests/forum/invertteri.md): ctx.comp "onoff" or "inv", and a frequency reading
 *  marks an inverter unless the unit was set to on/off. Not knowing gives neither. */
export function compTraits(ctx, m) {
  const t = { ...(ctx.traits || {}) };
  if (ctx.comp === "onoff") t.onoff = true;
  else if (ctx.comp === "inv" || (m.taaj && fin(m.taaj.v))) t.inv = true;
  if (t.inv && !(m.taaj && fin(m.taaj.v))) t.noHz = true;
  return t;
}

/** Complete analysis: cycle, plausibility, observations and every fault hypothesis ranked. */
export function analyse(th, mIn, ctx) {
  const m = { ...mIn };
  const cyc0 = analyseCycle(th, m, ctx);
  const checks = checkPlausibility(m, ctx, cyc0);
  const suspects = suspectFields(checks);
  const m2 = Object.fromEntries(Object.entries(m).filter(([k]) => !suspects.has(k)));
  // features only from trusted readings; the drawing falls back to all readings when too much is left out
  const cycF = suspects.size ? analyseCycle(th, m2, ctx) : cyc0;
  const cyc = cycF || cyc0;
  const ghost = expectedCycle(th, m2, ctx) || expectedCycle(th, m, ctx);
  const res = { cyc, cyc0, checks, suspects, ghost, fired: [], causes: [], healthy: false, obs: {} };
  // without a cycle the temperature differences and the hot gas reading are still judged
  const base = cycF || { ...directFeatures(m2, ctx), est: {} };
  const f = { ...base.f }, u = { ...base.u }, est = { ...(base.est || {}) };
  if (m2.td && fin(m2.td.v)) { f.td = m2.td.v; u.td = 0.7; est.td = false; }
  const traits = compTraits(ctx, m2);
  const obs = observe(f, u, est, traits), list = Object.values(obs);
  res.obs = obs;
  res.fired = list.filter((o) => o.state !== 1).map((o) => {
    const side = o.state === 2 ? o.hi : o.lo;
    return { id: side.rule.id, f: o.f, x: o.x, lim: side.lim, ref: f.dshRef, s: o.p[o.state], est: o.est, src: side.rule.src };
  });

  // log-likelihood of every process fault over all observations
  const H = [];
  const healthyTerm = {};
  for (const o of list) { const { q, w } = expect(FAULTS.healthy, o); healthyTerm[o.f] = w * Math.log(match(q, o.p)); }
  const tp = TYPE_PRIOR[ctx.type] || {};
  for (const [id, fault0] of Object.entries(FAULTS)) {
    const fault = withTraits(id, fault0, traits, ctx.type);
    if (fault.ds && !ctx.ds) continue;
    const prior = fault.prior * (tp[id] ?? 1) * (ctx.ds ? DS_PRIOR[id] ?? 1 : 1);
    if (!prior) continue;
    let ll = Math.log(prior);
    const lp = ll;
    const terms = {};
    for (const o of list) { const { q, w } = expect(fault, o); terms[o.f] = w * Math.log(match(q, o.p)); ll += terms[o.f]; }
    H.push({ id, ll, lp, terms });
  }
  // one hypothesis per reading: the reading is wrong, the features resting on it say nothing, the rest is healthy
  const deps = featureDeps(cycF);
  const flagged = {}, warnIds = {};
  for (const c of checks) for (const k of c.fields) {
    if (c.level === "warn") (warnIds[k] ||= []).push(c.id);
    const lv = c.level === "fault" ? "fault" : VERIFY_WARNINGS.includes(c.id) ? "warn" : null;
    if (lv && (flagged[k] !== "fault")) flagged[k] = lv;
  }
  // a hypothesis only for a measured reading that some observed feature rests on, or that a check flagged: a reading
  // nothing depends on would add a "sensor" share that no observation can confirm or refute
  const used = new Set(list.flatMap((o) => deps[o.f] || []));
  const readings = new Set(Object.keys(m).filter((k) => READING_IDS.has(k) && m[k] && fin(m[k].v) && (used.has(k) || flagged[k])));
  for (const k of readings) {
    const lp = Math.log(SENSOR_PRIOR);
    let ll = lp + (flagged[k] ? Math.log(flagged[k] === "warn" && warnIds[k]?.includes("td_after_ds") ? CHECK_FACTOR.tdAfterDs : CHECK_FACTOR[flagged[k]]) : 0);
    const terms = {};
    for (const o of list) {
      const hit = (deps[o.f] || []).includes(k);
      terms[o.f] = hit ? Math.log(match(CODE["?"], o.p)) : healthyTerm[o.f];
      ll += terms[o.f];
    }
    const pred = predictReading(k, m2, cycF, ctx);
    H.push({ id: "sensor", field: k, ll, lp, terms, pred, err: fin(pred) ? m[k].v - pred : NaN });
  }

  // posterior
  const mx = Math.max(...H.map((h) => h.ll));
  for (const h of H) h.post = Math.exp(h.ll - mx);
  const tot = H.reduce((s, h) => s + h.post, 0);
  for (const h of H) h.post /= tot;
  const pHealthy = H.find((h) => h.id === "healthy").post;
  res.pHealthy = pHealthy;

  // sensor hypotheses are shown as one cause, named by the most likely reading
  const sens = H.filter((h) => h.id === "sensor").sort((a, b) => b.post - a.post);
  const byCause = H.filter((h) => h.id !== "healthy" && h.id !== "sensor");
  if (sens.length) byCause.push({ ...sens[0], post: sens.reduce((s, h) => s + h.post, 0), sensors: sens.slice(0, 3) });
  const faultMass = byCause.reduce((s, h) => s + h.post, 0) || 1;

  const describe = (h) => {
    const fault = h.id === "sensor" ? null : withTraits(h.id, FAULTS[h.id], traits, ctx.type);
    const fit = [], against = [], because = [];
    for (const o of list) {
      if (h.id === "sensor" && (deps[o.f] || []).includes(h.field)) continue;
      const q = fault ? expect(fault, o).q : expect(FAULTS.healthy, o).q;
      const qs = q[o.state], mt = match(q, o.p);
      if (mt >= 0.3) fit.push(o.f); else if (mt < 0.15) against.push(o.f);
      const qh = expect(FAULTS.healthy, o).q[o.state];
      if (fault && o.state !== 1 && qs > qh) {
        const side = o.state === 2 ? o.hi : o.lo;
        because.push({ id: side.rule.id, f: o.f, x: o.x, lim: side.lim, ref: f.dshRef, est: o.est, src: side.rule.src });
      }
    }
    if (h.id === "sensor") {
      for (const c of checks) if (c.fields.includes(h.field) && (c.level === "fault" || VERIFY_WARNINGS.includes(c.id))) because.push({ check: c.id, field: h.field, est: false });
    }
    const n = fit.length + against.length + list.filter((o) => !fit.includes(o.f) && !against.includes(o.f) && !(h.id === "sensor" && (deps[o.f] || []).includes(h.field))).length;
    return { fit: fit.length, of: n, against, because };
  };

  res.causes = byCause
    .sort((a, b) => b.post - a.post)
    .filter((h) => h.post / faultMass > 0.01)
    .map((h) => ({
      id: h.id, p: h.post, share: h.post / faultMass,
      ...describe(h),
      ...(h.id === "sensor" ? { field: h.field, pred: h.pred, err: h.err, fields: h.sensors.map((s) => ({ field: s.field, p: s.post / h.post, err: s.err })) } : {}),
    }));
  // when nothing points away from a healthy unit there is no diagnosis; without a cycle it cannot be called
  // healthy either, only "not enough data"
  // a fault is named only when the observations favour it over a healthy unit (likelihood ratio, priors left out):
  // with few or normal readings the priors alone must not produce a diagnosis
  const hH = H.find((h) => h.id === "healthy");
  const lrOf = (h) => Math.exp((h.ll - h.lp) - (hH.ll - hH.lp));
  const evidence = H.some((h) => h.id !== "healthy" && lrOf(h) >= MIN_LR);
  if (!evidence || pHealthy >= 0.5) {
    res.alternatives = res.causes; res.causes = [];
    res.healthy = !!cyc0;
    if (res.healthy) res.healthyFit = describe(H.find((h) => h.id === "healthy"));
  }
  const top = res.causes[0];
  if (top) {
    const anyEst = top.because.some((b) => b.est);
    res.confidence = top.p >= 0.6 && top.of >= 3 && !anyEst ? "likely" : top.p >= 0.35 ? "probable" : "possible";
  }
  // a cold hot gas fits both a starving and a flooding valve: the superheat (suction gas) or the brine ΔT tells them
  // apart (flooding: superheat near 0 and brine ΔT normal; starving: superheat large, brine ΔT under 1 K, forum S4)
  res.asks = [];
  const top3 = (res.causes.length ? res.causes : res.alternatives || []).slice(0, 3).map((c) => c.id);
  if (top3.includes("txv_starved") && top3.includes("txv_flood") && !fin(f.sh) && !(ctx.type === "MLP" && fin(f.dtb)))
    res.asks.push({ id: "txv_split", fields: ["imu", ...(ctx.type === "MLP" ? ["lin", "lout"].filter((k) => !(m[k] && fin(m[k].v))) : [])] });
  return res;
}
