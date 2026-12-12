/* Simulated fault test of a diagnosis engine.
 *
 *   node tests/sim/run.mjs [--engine src/core/diagnose.js] [--seed 1] [--per 3] [--noise 1] [--json out.json]
 *                          [--types MLP,VILP,ILP,PILP]
 *
 * The engine module must export analyse(th, m, ctx) returning { causes: [{ id }], healthy? } with the
 * measurement format of src/core/cycle.js (m = { field: { v, src } }, ctx = { type, mode }). A different
 * engine (for example the fault-model version) is tested by pointing --engine at it.
 * Prints the top-1/top-3 accuracy per measurement set, the false alarm rate on healthy units (a fault
 * named; "no_result" = too few readings is counted apart) and the confusion matrices. */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildScenarios, readings, applySensorFault, accepted, SETS, SENSOR_FAULTS, TH, rng, TYPE_IDS } from "./scenarios.js";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const enginePath = resolve(arg("engine", "src/core/diagnose.js"));
const { analyse } = await import(pathToFileURL(enginePath).href);
const seed = +arg("seed", 1), per = +arg("per", 3), noise = +arg("noise", 1);
const types = arg("types", TYPE_IDS.join(",")).split(",");

export function runAll() {
  const t0 = Date.now();
  const scen = buildScenarios({ seed, perCell: per, types });
  const r = rng(seed + 1000);
  const rows = [];
  let failed = 0;
  const judge = (s, set, m, fault, sev, extra = {}) => {
    const ctx = { type: s.type, mode: "heat" };
    let res;
    try { res = analyse(TH[s.ref], m, ctx); } catch (e) { res = { causes: [], error: String(e.message || e) }; }
    const ranked = (res.causes || []).map((c) => c.id);
    const top = ranked[0] ?? (res.healthy ? "healthy" : res.error ? "error" : "no_result");
    const acc = accepted(fault, s.type);
    const hit = (k) => (acc ? (acc.includes("healthy") ? top === "healthy" : ranked.slice(0, k).some((x) => acc.includes(x))) : null);
    rows.push({ ref: s.ref, type: s.type, set, fault, sev, top, top3: ranked.slice(0, 3), hit1: hit(1), hit3: hit(3), cond: s.cond, ...extra });
  };
  for (const s of scen) {
    if (!s.sim.ok) { failed++; continue; }
    for (const [set, fields] of Object.entries(SETS[s.type])) {
      judge(s, set, readings(s.sim.truth, fields, r, noise), s.fault, s.sev);
      if (s.fault !== "healthy") continue;
      for (const kind of SENSOR_FAULTS) for (const sev of [1, 2, 3]) {
        const m = readings(s.sim.truth, fields, r, noise);
        const changed = applySensorFault(m, kind, sev, s.type, r);
        if (changed.length) judge(s, set, m, kind, sev, { changed });
      }
    }
  }
  return { rows, failed, total: scen.length, ms: Date.now() - t0 };
}

const pct = (a, b) => (b ? Math.round((100 * a) / b) + " %" : "–");
function summarise({ rows }) {
  const out = {};
  const sets = [...new Set(rows.map((x) => x.set))];
  const physical = rows.filter((x) => x.fault !== "healthy" && !SENSOR_FAULTS.includes(x.fault) && x.hit1 !== null);
  out.bySet = sets.map((set) => {
    const p = physical.filter((x) => x.set === set), h = rows.filter((x) => x.set === set && x.fault === "healthy");
    const sn = rows.filter((x) => x.set === set && SENSOR_FAULTS.includes(x.fault));
    return {
      set, faults: p.length, top1: pct(p.filter((x) => x.hit1).length, p.length), top3: pct(p.filter((x) => x.hit3).length, p.length),
      "missed (healthy/none)": pct(p.filter((x) => x.top === "healthy" || x.top === "no_result").length, p.length),
      "false alarm": pct(h.filter((x) => x.top !== "healthy" && x.top !== "no_result").length, h.length),
      "healthy: no result": pct(h.filter((x) => x.top === "no_result").length, h.length),
      "sensor top3": pct(sn.filter((x) => x.hit3).length, sn.length),
    };
  });
  const faults = [...new Set(rows.map((x) => x.fault))];
  out.byFault = faults.map((f) => {
    const o = { fault: f };
    for (const set of sets) {
      const p = rows.filter((x) => x.fault === f && x.set === set);
      o[set] = p[0]?.hit1 === null ? "no class" : `${pct(p.filter((x) => x.hit1).length, p.length)} / ${pct(p.filter((x) => x.hit3).length, p.length)}`;
    }
    return o;
  });
  out.bySeverity = [1, 2, 3].map((sev) => {
    const o = { sev };
    for (const set of sets) { const p = physical.filter((x) => x.sev === sev && x.set === set); o[set] = pct(p.filter((x) => x.hit3).length, p.length); }
    return o;
  });
  out.byType = [];
  for (const type of [...new Set(rows.map((x) => x.type))]) for (const set of sets) {
    const p = physical.filter((x) => x.type === type && x.set === set), h = rows.filter((x) => x.type === type && x.set === set && x.fault === "healthy");
    out.byType.push({ type, set, top1: pct(p.filter((x) => x.hit1).length, p.length), top3: pct(p.filter((x) => x.hit3).length, p.length),
      "false alarm": pct(h.filter((x) => x.top !== "healthy" && x.top !== "no_result").length, h.length) });
  }
  out.byTypeRef = [];
  for (const type of [...new Set(rows.map((x) => x.type))]) for (const ref of ["R407C", "R410A", "R32", "R290"]) {
    const o = { type, ref };
    for (const set of sets) { const p = physical.filter((x) => x.type === type && x.ref === ref && x.set === set); o[set] = pct(p.filter((x) => x.hit3).length, p.length); }
    const h = rows.filter((x) => x.type === type && x.ref === ref && x.fault === "healthy");
    o["false alarm"] = pct(h.filter((x) => x.top !== "healthy" && x.top !== "no_result").length, h.length);
    out.byTypeRef.push(o);
  }
  // confusion matrix of the top answer, all sets pooled per set given
  out.confusion = (set) => {
    const rs = rows.filter((x) => x.set === set);
    const cols = [...new Set(rs.map((x) => x.top))].sort();
    return faults.map((f) => {
      const o = { fault: f };
      const p = rs.filter((x) => x.fault === f);
      for (const c of cols) { const n = p.filter((x) => x.top === c).length; o[c] = n ? n : ""; }
      return o;
    });
  };
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = runAll();
  console.log(`engine ${enginePath}, ${res.total} simulations (${res.failed} did not converge), ${res.rows.length} diagnoses, ${res.ms} ms`);
  const s = summarise(res);
  console.log("\nPer measurement set (physical faults with a cause class; false alarm = a fault named for a healthy unit)");
  console.table(s.bySet);
  console.log("\nPer fault: top-1 / top-3");
  console.table(s.byFault);
  console.log("\nTop-3 per severity");
  console.table(s.bySeverity);
  console.log("\nPer type and measurement set");
  console.table(s.byType);
  console.log("\nTop-3 per type and refrigerant");
  console.table(s.byTypeRef);
  for (const set of (arg("confusion", "full,nopress")).split(",")) {
    console.log(`\nConfusion matrix, set "${set}" (rows: true fault, columns: top answer)`);
    console.table(s.confusion(set));
  }
  const out = arg("json");
  if (out) writeFileSync(out, JSON.stringify(res.rows));
}

export { summarise };
