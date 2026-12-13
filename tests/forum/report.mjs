/* Hit-rate report of the forum cases: node tests/forum/report.mjs [--json]
 * Prints, per case, what the measurement analysis (modes "reported" and "completed") and the
 * symptom-first walk rank first, and a summary table per set. */
import { CASES, SENSOR_CASES, OPEN_CASES, HEALTHY_CASES } from "./cases.js";
import { runAnalysis, runSymptom, runSensor, hitAt } from "./harness.js";

const scored = CASES.filter((c) => c.conf !== "A" && c.scope !== "none");
const rows = scored.map((c) => {
  const rep = runAnalysis(c, "reported"), com = runAnalysis(c, "completed"), sym = runSymptom(c);
  const scoreA = (r) => (r.status !== "diagnosis" ? r.status : hitAt(r.ranked, c.expect, 1) ? "top1" : hitAt(r.ranked, c.expect, 3) ? "top3" : "miss");
  return {
    id: c.id, set: c.set, conf: c.conf, scope: c.scope, expect: c.expect.join("/") || "(ei luokkaa)",
    reported: scoreA(rep), completed: scoreA(com), comTop: com.ranked.slice(0, 3).join(" > ") || com.status,
    comFired: com.fired.join(","), comFaults: com.faults.join(","), filled: com.filled.join(","),
    sym: sym ? (hitAt(sym.ranked, c.expect, 1) ? "top1" : hitAt(sym.ranked, c.expect, 3) ? "top3" : "miss") : "–",
    symTop: sym ? sym.shares.slice(0, 3).map(([k, p]) => `${k} ${p}`).join(" > ") : "", symPath: sym ? sym.path.join(" ") : "",
  };
});

const sensor = SENSOR_CASES.map((c) => ({ id: c.id, expectFault: c.fault, synthetic: !!c.synthetic, ...runSensor(c) }));
const healthy = HEALTHY_CASES.map((c) => ({ id: c.id, note: c.note, ...(({ status, ranked, fired, faults }) => ({ status, falseAlarm: ranked.length > 0, top: ranked.slice(0, 3).join(" > "), fired: fired.join(","), faults: faults.join(",") }))(runAnalysis(c, "reported")) }));
const open = OPEN_CASES.map((c) => ({ id: c.id, cause: c.cause, ...(({ status, ranked, fired, faults }) => ({ status, top: ranked.slice(0, 3).join(" > "), fired: fired.join(","), faults: faults.join(",") }))(runAnalysis(c, "completed")) }));

function summary(filter, key) {
  const rs = rows.filter(filter);
  const n = rs.length, has = rs.filter((r) => r[key] !== "no_cycle" && r[key] !== "–");
  const t1 = rs.filter((r) => r[key] === "top1").length, t3 = t1 + rs.filter((r) => r[key] === "top3").length;
  return { n, usable: has.length, top1: t1, top3: t3, healthy: rs.filter((r) => r[key] === "healthy").length, noCycle: rs.filter((r) => r[key] === "no_cycle").length };
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ rows, sensor, healthy, open }, null, 1));
} else {
  console.table(rows.map(({ id, set, conf, scope, expect, reported, completed, comTop, sym, symTop }) => ({ id, set, conf, scope, expect, reported, completed, comTop, sym, symTop })));
  console.table(rows.map(({ id, comFired, comFaults, filled, symPath }) => ({ id, comFired, comFaults, filled, symPath })));
  const sets = {
    "dev (in+partial)": (r) => r.set === "dev" && r.scope !== "out", "holdout+semi": (r) => r.set === "holdout" || r.set === "semi",
    "ext (uusi held-out)": (r) => r.set === "ext", "nähty (pilp + seen, ei held-out)": (r) => r.set === "pilp" || r.set === "seen", "kaikki (myös out)": () => true,
  };
  const tab = [];
  for (const [name, f] of Object.entries(sets)) for (const key of ["reported", "completed", "sym"]) tab.push({ joukko: name, polku: key, ...summary(f, key) });
  console.table(tab);
  console.table(sensor);
  console.table(healthy);
  console.table(open);
}
