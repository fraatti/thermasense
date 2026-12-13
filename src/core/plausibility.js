/* Sensor plausibility: a reading can be wrong (research notes chapter 4; forum cases A01–A07).
 *
 * Only physically impossible or clearly suspicious states are flagged. A flagged field is left out of the
 * diagnosis (its features are dropped) until the user confirms it, for example with a surface measurement.
 * Each result: { id, level: "fault" | "warn" | "info", fields: [..], params: {..} }. Texts are i18n keys
 * "plaus.<id>.title" and "plaus.<id>.text".
 *
 * Assumes the compressor runs steadily in heating or hot water mode (the analysis view asks for that).
 */
import { reader } from "./cycle.js";

/** Plausible ranges while running, °C (outside: sensor open/short circuit or wrong field). */
export const RANGES = {
  meno: [10, 75], paluu: [5, 70], lin: [-25, 25], lout: [-28, 22], ulko: [-35, 40],
  huone: [5, 35], puhallus: [5, 70], poisto: [8, 35], jate: [-25, 25], td: [20, 150], tdj: [15, 150], tvi: [5, 90], neste: [-10, 70], imu: [-35, 40], hoyr: [-40, 25], lauh: [10, 75],
};

/** Readings the electric power rests on. */
const EL = ["teho", "virta", "virta1", "virta2", "virta3", "jannite"];
export function checkPlausibility(m, ctx, cyc) {
  const r = reader(m), out = [];
  const add = (id, level, fields, params = {}) => out.push({ id, level, fields, params });
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    if (!r.has(k)) continue;
    const x = r.v(k);
    if (x <= -45 || x >= 160 || x === -999) add("open_short", "fault", [k], { x });
    else if (x < lo || x > hi) add("range", "fault", [k], { x, lo, hi });
  }
  // the condenser heats the water: supply warmer than return (forum plausibility check 2)
  if (r.has("meno") && r.has("paluu") && r.v("meno") < r.v("paluu") - 0.5) add("supply_below_return", "fault", ["meno", "paluu"], { a: r.v("meno"), b: r.v("paluu") });
  if (r.has("lin") && r.has("lout") && r.v("lout") > r.v("lin") + 0.5) add("brine_reversed", "fault", ["lin", "lout"], { a: r.v("lin"), b: r.v("lout") });
  // possible but rare while running: ask for a check reading before trusting them (forum A05, A10, H02)
  const bad = (k) => out.some((x) => x.level === "fault" && x.fields.includes(k));
  if (ctx.type === "MLP" && r.has("lin") && !bad("lin") && r.v("lin") > 15) add("brine_in_warm", "warn", ["lin"], { x: r.v("lin") });
  if (r.has("lin") && r.has("lout") && !bad("lin") && !bad("lout") && r.v("lin") - r.v("lout") > 12) add("dtb_extreme", "warn", ["lin", "lout"], { x: r.v("lin") - r.v("lout") });
  if (r.has("meno") && r.has("paluu") && !bad("meno") && !bad("paluu") && r.v("meno") - r.v("paluu") > 20) add("dtw_extreme", "warn", ["meno", "paluu"], { x: r.v("meno") - r.v("paluu") });
  // exhaust air: the evaporator cools the air; NIBE F750 blocks the compressor below 16 °C room air (user manual)
  if (ctx.type === "PILP" && r.has("poisto") && r.has("jate") && r.v("jate") > r.v("poisto") + 0.5) add("exh_reversed", "fault", ["poisto", "jate"], { a: r.v("poisto"), b: r.v("jate") });
  if (ctx.type === "PILP" && r.has("poisto") && !bad("poisto") && r.v("poisto") < 16) add("exh_cold", "warn", ["poisto"], { x: r.v("poisto") });
  if (ctx.type === "ILP" && r.has("puhallus") && r.has("huone") && r.v("puhallus") < r.v("huone")) add("air_reversed", "fault", ["puhallus", "huone"], {});
  // pressure switch settings of the chosen preset (bar(g)): past them the unit would already have stopped
  const tr = ctx.traits || {}, ATM = 1.01325;
  if (r.has("lp") && Number.isFinite(tr.lpCut) && r.v("lp") < tr.lpCut + ATM) add("lp_below_cutout", "warn", ["lp"], { x: r.v("lp") - ATM, cut: tr.lpCut });
  if (r.has("hp") && Number.isFinite(tr.hpCut) && r.v("hp") > tr.hpCut + ATM) add("hp_above_cutout", "warn", ["hp"], { x: r.v("hp") - ATM, cut: tr.hpCut });
  // hot gas colder than the water it heats: the sensor is loose or broken (A01: 41.6 °C while running)
  if (r.has("td")) {
    const w = Math.max(...["meno", "paluu", "lauh"].filter(r.has).map(r.v));
    if (Number.isFinite(w) && r.v("td") < w + 5) add("td_below_water", "fault", ["td"], { td: r.v("td"), w });
    else if (r.v("td") > 125 && r.v("td") < 160) add("td_very_high", "warn", ["td"], { td: r.v("td") });
  }
  // desuperheater: the gas leaving it cannot be hotter than the gas entering it, nor colder than the heating water
  // (it would have condensed above that); a discharge reading close to the condensing temperature in a unit with a
  // desuperheater is often taken after it
  if (ctx.ds && r.has("tdj")) {
    if (r.has("td") && r.v("tdj") > r.v("td") + 2) add("ds_reversed", "fault", ["td", "tdj"], { a: r.v("td"), b: r.v("tdj") });
    else if (r.has("meno") && r.v("tdj") < r.v("meno") - 2) add("tdj_below_water", "fault", ["tdj"], { a: r.v("tdj"), b: r.v("meno") });
  }
  if (ctx.ds && cyc && r.has("td") && !r.has("tdj") && Number.isFinite(cyc.f.dsh) && cyc.f.dsh < 20 && !out.some((x) => x.fields.includes("td"))) add("td_after_ds", "warn", ["td"], { x: cyc.f.dsh });
  if (ctx.ds && cyc && Number.isFinite(cyc.f.q) && !Number.isFinite(cyc.f.qDs)) add("ds_heat_unknown", "info", [], {});
  if (cyc) {
    const th = cyc.th;
    // a cross-check against a reading that is itself already flagged proves nothing about the other one
    const bad = new Set(out.filter((x) => x.level === "fault").flatMap((x) => x.fields));
    const ok = (k) => r.has(k) && !bad.has(k);
    // pressure transmitters (ViCare card _sensorFaultAt, margins from a week of a healthy unit)
    if (r.has("hp")) {
      if (ok("meno") && cyc.tcM < r.v("meno") - 3) add("hp_below_supply", "fault", ["hp"], { a: cyc.tcM, b: r.v("meno") });
      else if (ok("neste") && cyc.tcB < r.v("neste") - 4) add("hp_below_liquid", "fault", ["hp"], { a: cyc.tcB, b: r.v("neste") });
      else if (ok("td") && r.v("td") < cyc.tc - 4) add("hp_above_hot", "fault", ["hp"], { a: cyc.tc, b: r.v("td") });
      if (r.v("hp") > th.pCrit * 1.1) add("p_scale", "fault", ["hp"], { p: r.v("hp") });
    }
    if (r.has("lp")) {
      const srcK = ctx.type === "PILP" ? "poisto" : "ulko";
      const src = ctx.type === "MLP" ? Math.max(...["lin", "lout"].filter(ok).map(r.v)) : ok(srcK) ? r.v(srcK) : NaN;
      if (Number.isFinite(src) && cyc.t0 > src + (ctx.type === "MLP" ? 3 : 4)) add("lp_above_source", "fault", ["lp"], { a: cyc.t0, b: src });
      else if (ok("imu") && r.v("imu") < cyc.t0 - 4) add("lp_above_suction", "fault", ["lp"], { a: cyc.t0, b: r.v("imu") });
    }
    // an evaporator tube reading warmer than the heat source cannot be a boiling temperature
    if (cyc.lo.how === "hoyr") {
      const src = ctx.type === "MLP" ? (r.has("lin") ? r.v("lin") : NaN) : r.v(ctx.type === "PILP" ? "poisto" : "ulko");
      if (Number.isFinite(src) && r.v("hoyr") > src + 1) add("evap_above_source", "fault", ["hoyr"], { a: r.v("hoyr"), b: src });
    }
    if (cyc.hi.how === "lauh" && r.has("meno") && r.v("lauh") < r.v("meno") - 2) add("cond_below_supply", "fault", ["lauh"], { a: r.v("lauh"), b: r.v("meno") });
    // negative superheat or subcooling: one of the two readings is wrong (or the estimate does not fit)
    if (Number.isFinite(cyc.f.sh) && cyc.f.sh < -Math.max(1.5, cyc.u.sh)) add(cyc.lo.est ? "sh_negative_est" : "sh_negative", cyc.lo.est ? "warn" : "fault", cyc.lo.est ? ["imu"] : ["imu", cyc.lo.how], { x: cyc.f.sh });
    if (Number.isFinite(cyc.f.sc) && cyc.f.sc < -Math.max(1.5, cyc.u.sc)) add(cyc.hi.est ? "sc_negative_est" : "sc_negative", cyc.hi.est ? "warn" : "fault", cyc.hi.est ? ["neste"] : ["neste", cyc.hi.how], { x: cyc.f.sc });
    // heat balance: a mismatch over 25 % means a flow, power or temperature reading is wrong (Li, Yu & Braun 2011)
    if (Number.isFinite(cyc.f.ebal) && Math.abs(cyc.f.ebal) > 0.25) add("energy_balance", "warn", ["virtaus", "lvirtaus", ...EL], { x: cyc.f.ebal * 100, q: cyc.f.q, qe: cyc.f.qEvap });
    if (Number.isFinite(cyc.f.eta) && cyc.f.eta > 0.7) add("cop_impossible", "fault", ["virtaus", ...EL], { cop: cyc.f.cop, eta: cyc.f.eta });
    if (cyc.lo.est) add("te_estimated", "info", [cyc.lo.how], { u: cyc.lo.u });
    if (cyc.hi.est) add("tc_estimated", "info", [cyc.hi.how], { u: cyc.hi.u });
  }
  const faults = out.filter((x) => x.level === "fault");
  // several sensors wrong at once: connector board or moisture (forum plausibility check 5)
  if (new Set(faults.flatMap((x) => x.fields)).size >= 3) add("many_faults", "warn", [], { n: faults.length });
  return out;
}

/** Fields whose readings should not be used for the diagnosis. */
export function suspectFields(checks) {
  return new Set(checks.filter((c) => c.level === "fault").flatMap((c) => c.fields));
}
