import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Thermo, REFRIGERANTS } from "../src/core/thermo.js";
import { analyseCycle } from "../src/core/cycle.js";
import { analyse } from "../src/core/diagnose.js";
import { checkPlausibility } from "../src/core/plausibility.js";
import { EXAMPLES } from "../src/data/examples.js";

const data = JSON.parse(readFileSync(new URL("../src/data/refrigerants.json", import.meta.url)));
const TH = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, new Thermo(k, v)]));
const S = (v) => ({ v, src: "sensor" });

test("all eight refrigerants load", () => {
  assert.deepEqual(Object.keys(TH).sort(), [...REFRIGERANTS].sort());
});

test("pMid is the inverse of tMid and pFromEvapIn of tEvapIn", () => {
  for (const th of Object.values(TH)) {
    for (const T of [-10, 0, 40]) assert.ok(Math.abs(th.tMid(th.pMid(T)) - T) < 0.02, th.name);
    const h3 = th.hLiq(30), p = th.pMid(-5);
    assert.ok(Math.abs(th.pFromEvapIn(th.tEvapIn(p, h3), h3) - p) / p < 0.005, th.name);
  }
});

test("blend point 4 from the two-phase state (ViCare card 041d6f0; CoolProp R407C 4.5 bar, 242.1 kJ/kg: -5.47 °C)", () => {
  const T4 = TH.R407C.tEvapIn(4.5, 242.1);
  assert.ok(Math.abs(T4 + 5.47) < 0.15, String(T4));
  assert.ok(T4 > TH.R407C.tBub(4.5) + 1);
});

test("Thermia R407C reference (forum S19): subcooling 7 K from the condensing pressure", () => {
  const th = TH.R407C, p2 = th.pBub(42.5 + 7);
  const m = { meno: S(49), paluu: S(42), lin: S(3), lout: S(0), neste: S(42.5), imu: S(-3.3), td: S(80), lp: S(3.5 + 1.01325), hp: S(p2) };
  const c = analyseCycle(th, m, { type: "MLP" });
  assert.ok(Math.abs(c.f.sc - 7) < 0.3, `sc ${c.f.sc}`);
  assert.equal(c.lo.est || c.hi.est, false);
});

test("without pressures the cycle is estimated with about 3 K uncertainty", () => {
  const c = analyseCycle(TH.R407C, { meno: S(35), paluu: S(28), lout: S(0), lin: S(3), imu: S(4), neste: S(31), td: S(76) }, { type: "MLP" });
  assert.ok(c.lo.est && c.hi.est);
  assert.ok(c.u.sh >= 3);
  assert.ok(Math.abs(c.tcM - 38) < 0.05);
});

test("examples give the expected top cause", () => {
  for (const ex of EXAMPLES) {
    const r = analyse(TH[ex.ref], ex.m, { type: ex.type, mode: "heat" });
    const top = r.causes[0]?.id ?? "healthy";
    assert.equal(top, ex.expect, `${ex.type} ${ex.id}: ${JSON.stringify(r.causes.map((c) => [c.id, c.share.toFixed(2)]))}`);
  }
});

test("sensor faults from the forum are flagged (A01 hot gas 41.6 °C, A06 brine 79 °C, swapped supply/return)", () => {
  const ctx = { type: "MLP" };
  const ids = (m) => checkPlausibility(m, ctx, analyseCycle(TH.R407C, m, ctx)).filter((c) => c.level === "fault").map((c) => c.id);
  assert.ok(ids({ meno: S(45), paluu: S(39), td: S(41.6) }).includes("td_below_water"));
  assert.ok(ids({ meno: S(35), paluu: S(29), lin: S(79), lout: S(0) }).includes("range"));
  assert.ok(ids({ meno: S(28), paluu: S(35), lout: S(0) }).includes("supply_below_return"));
});

test("a suspect sensor is left out of the diagnosis", () => {
  const m = { meno: S(28.5), paluu: S(35), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(4) };
  const r = analyse(TH.R407C, m, { type: "MLP" });
  assert.ok(r.suspects.has("meno") && r.suspects.has("paluu"));
  assert.equal(r.causes[0].id, "sensor");
  assert.ok(!r.fired.some((x) => x.f === "dtw"));
});
