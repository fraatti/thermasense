/* Simulated fault scenarios: units, conditions, faults, measurement sets, noise and sensor faults.
 * Everything is drawn from a seeded generator, so a run is reproducible. */
import { readFileSync } from "node:fs";
import { Thermo, ATM } from "../../src/core/thermo.js";
import { sizeUnit, simulate, unitParams } from "./model.js";

const data = JSON.parse(readFileSync(new URL("../../src/data/refrigerants.json", import.meta.url)));
export const TH = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, new Thermo(k, v)]));

/** Small seeded generator (mulberry32) and a normal deviate. */
export function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  u.normal = () => Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u());
  u.pick = (arr) => arr[Math.floor(u() * arr.length)];
  u.range = (lo, hi) => lo + (hi - lo) * u();
  return u;
}

export const REFS = ["R407C", "R410A", "R32", "R290"];
export const TYPE_IDS = ["MLP", "VILP", "ILP", "PILP"];
export const CONDITIONS = {
  MLP: { src: [-3, 2, 7], sink: [25, 33, 42] },
  VILP: { src: [-12, 0, 7], sink: [25, 33, 42] },
  ILP: { src: [-12, 0, 7], sink: [19, 21, 23] },
  PILP: { src: [18, 21, 23], sink: [25, 33, 42] },
};

/** Physical faults of the model and the causes of src/core/diagnose.js that count as a correct answer.
 *  null: no cause class exists (reported separately). */
export const FAULTS = {
  healthy: { MLP: ["healthy"], air: ["healthy"] },
  undercharge: { MLP: ["undercharge"], air: ["undercharge"] },
  overcharge: { MLP: ["overcharge"], air: ["overcharge"] },
  txv_starved: { MLP: ["txv_starved"], air: ["txv_starved"] },
  txv_flood: { MLP: ["txv_flood"], air: ["txv_flood"] },
  liquid_restriction: { MLP: ["liquid_restriction"], air: ["liquid_restriction"] },
  compressor: { MLP: ["compressor"], air: ["compressor"] },
  condenser_fouling: { MLP: ["condenser_fouling"], air: ["condenser_fouling"] },
  heat_flow: { MLP: ["heat_flow"], air: ["heat_flow", "condenser_fouling"], PILP: ["heat_flow"] }, // ILP: indoor fan or filter
  brine_flow: { MLP: ["brine_flow"], air: ["evaporator_fouling", "brine_flow"], PILP: ["brine_flow"] }, // air units: outdoor fan; exhaust air: filter or fan
  evaporator_fouling: { MLP: ["evaporator_fouling"], air: ["evaporator_fouling"] }, // air units: frost, dirt
  noncondensable: { MLP: null, air: null },
};
export const SENSOR_FAULTS = ["sensor_offset", "sensor_stuck", "sensor_swap"];

/** Measurement sets: which readings the user has. "src" = own surface reading (more noise). */
export const SETS = {
  MLP: {
    full: ["meno", "paluu", "lin", "lout", "td", "imu", "neste", "hp", "lp", "teho", "virtaus"],
    nopress: ["meno", "paluu", "lin", "lout", "td", "imu", "neste", "hoyr", "teho"],
    display: ["meno", "paluu", "lin", "lout", "td"],
    minimal: ["meno", "paluu", "td"],
  },
  VILP: {
    full: ["meno", "paluu", "ulko", "td", "imu", "neste", "hp", "lp", "teho", "virtaus", "taaj"],
    nopress: ["meno", "paluu", "ulko", "td", "imu", "neste", "hoyr", "taaj"],
    display: ["meno", "paluu", "ulko", "td", "taaj"],
    minimal: ["meno", "paluu", "ulko"],
  },
  ILP: {
    full: ["huone", "puhallus", "ulko", "td", "lauh", "hoyr", "imu", "neste", "hp", "lp", "taaj"],
    nopress: ["huone", "puhallus", "ulko", "td", "lauh", "hoyr", "imu", "neste", "taaj"],
    display: ["huone", "puhallus", "ulko", "td", "taaj"],
    minimal: ["huone", "puhallus", "ulko"],
  },
  // exhaust air units show the exhaust air and the air after the evaporator (NIBE BT20 / BT21)
  PILP: {
    full: ["meno", "paluu", "poisto", "jate", "td", "imu", "neste", "hp", "lp", "teho", "virtaus", "taaj"],
    nopress: ["meno", "paluu", "poisto", "jate", "td", "imu", "neste", "hoyr", "taaj"],
    display: ["meno", "paluu", "poisto", "jate", "td", "taaj"],
    minimal: ["meno", "paluu", "poisto"],
  },
};
const OWN = new Set(["imu", "neste", "hoyr", "lauh", "puhallus"]);
const SWAPS = { MLP: [["meno", "paluu"], ["lin", "lout"], ["imu", "neste"]], VILP: [["meno", "paluu"], ["imu", "neste"]], ILP: [["huone", "puhallus"], ["imu", "neste"]],
  PILP: [["meno", "paluu"], ["poisto", "jate"], ["imu", "neste"]] };
const TEMP_FIELDS = (fields) => fields.filter((f) => !["hp", "lp", "teho", "virtaus", "taaj"].includes(f));

/** Readings for one measurement set, with noise: temperatures ±0.3 K (sensor) or ±0.6 K (own),
 *  pressures 1 %, power and flow 3 %. Pressures are absolute bar as the app expects. */
export function readings(truth, fields, r, noise = 1) {
  const m = {};
  for (const k of fields) {
    let v = truth[k];
    if (!Number.isFinite(v)) continue;
    const own = OWN.has(k);
    if (k === "hp" || k === "lp") v *= 1 + 0.01 * noise * r.normal();
    else if (k === "teho" || k === "virtaus") v *= 1 + 0.03 * noise * r.normal();
    else if (k !== "taaj") v += (own ? 0.6 : 0.3) * noise * r.normal();
    m[k] = { v: Math.round(v * 10) / 10, src: own ? "own" : "sensor" };
  }
  return m;
}

/** Applies a sensor fault to a reading set. sev 1–3: offset 4/8/15 K; stuck at a plausible but stale value;
 *  swapped pair. Returns the changed field ids. */
export function applySensorFault(m, kind, sev, type, r) {
  const temps = TEMP_FIELDS(Object.keys(m));
  if (!temps.length) return [];
  if (kind === "sensor_offset") {
    const k = r.pick(temps), d = [0, 4, 8, 15][sev] * (r() < 0.5 ? -1 : 1);
    m[k] = { ...m[k], v: m[k].v + d };
    return [k];
  }
  if (kind === "sensor_stuck") {
    // reading frozen at a stale value: the compressor-off temperature of that point (about the room or
    // source temperature), further from the truth with severity
    const k = r.pick(temps);
    const stale = { td: 25, imu: 15, neste: 20, hoyr: 15, lauh: 20, meno: 22, paluu: 22, lin: 8, lout: 8, puhallus: m.huone?.v ?? 21, poisto: 21, jate: m.poisto?.v ?? 21 };
    const target = stale[k] ?? m[k].v;
    m[k] = { ...m[k], v: Math.round((m[k].v + (target - m[k].v) * [0, 0.4, 0.7, 1][sev]) * 10) / 10 };
    return [k];
  }
  const pairs = SWAPS[type].filter(([a, b]) => m[a] && m[b]);
  if (!pairs.length) return [];
  const [a, b] = r.pick(pairs);
  [m[a], m[b]] = [m[b], m[a]];
  return [a, b];
}

/**
 * All scenarios: per refrigerant, type, fault and severity a few units with random variation and random
 * conditions. Returns [{ ref, type, fault, sev, cond, sim, unitSeed }]. Sensor faults reuse healthy sims.
 */
export function buildScenarios({ seed = 1, perCell = 3, refs = REFS, types = TYPE_IDS } = {}) {
  const r = rng(seed), out = [];
  for (const ref of refs) for (const type of types) {
    for (const [fault] of Object.entries(FAULTS)) {
      for (const sev of fault === "healthy" ? [0] : [1, 2, 3]) {
        for (let i = 0; i < (fault === "healthy" ? perCell * 3 : perCell); i++) {
          const prm = unitParams({ etaIs: r.range(0.58, 0.72), shSet: r.range(3.5, 7), sc0: r.range(2.5, 6), valveMargin: r.range(1.3, 1.8) });
          const unit = sizeUnit(TH[ref], type, prm);
          const C = CONDITIONS[type], cond = { src: r.pick(C.src), sink: r.pick(C.sink) };
          // inverter units at part, design and high speed (deterministic, so the random draws stay the same)
          if (type !== "MLP") cond.hz = [35, 60, 85][(i + sev) % 3];
          const sim = simulate(unit, cond, { id: fault, sev });
          out.push({ ref, type, fault, sev, cond, prm, sim });
        }
      }
    }
  }
  return out;
}

export const accepted = (fault, type) => {
  const f = FAULTS[fault];
  if (!f) return SENSOR_FAULTS.includes(fault) ? ["sensor"] : null;
  return f[type] !== undefined ? f[type] : f[type === "MLP" ? "MLP" : "air"];
};
export { ATM };
