/* The fault simulator (tests/sim) itself: a healthy unit at its design point looks like the design, and
 * every fault moves the readings the way its textbook signature says. The diagnosis is not scored here:
 * that is the report of npm run sim, which must not become a tuning target. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { sizeUnit, simulate, unitParams, DESIGN } from "./sim/model.js";
import { TH, buildScenarios, readings, SETS, rng } from "./sim/scenarios.js";
import { analyse } from "../src/core/diagnose.js";

const units = [["R407C", "MLP"], ["R410A", "VILP"], ["R32", "ILP"], ["R290", "VILP"], ["R407C", "PILP"]].map(([ref, type]) => ({ ref, type, u: sizeUnit(TH[ref], type, unitParams()) }));
const sinkDt = (s) => (s.truth.meno ?? s.truth.puhallus) - (s.truth.paluu ?? s.truth.huone);
const srcDt = (s) => (s.truth.lin ?? s.truth.ulko ?? s.truth.poisto) - (s.truth.lout ?? s.truth.ulkoout ?? s.truth.jate);

test("healthy unit at its design point: output, superheat and subcooling as designed", () => {
  for (const { ref, type, u } of units) {
    const s = simulate(u, DESIGN[type]);
    assert.ok(s.ok, `${ref} ${type}`);
    assert.ok(Math.abs(s.Qc - u.design.Qc) / u.design.Qc < 0.03, `${ref} ${type} Q ${s.Qc}`);
    assert.ok(Math.abs(s.sc - 4) < 0.1 && s.sh > 3 && s.sh <= 5.01, `${ref} ${type} sh ${s.sh} sc ${s.sc}`);
    assert.ok(s.truth.imu <= DESIGN[type].src, `${ref} ${type}: suction gas warmer than the source`);
    assert.ok(s.cop > 2.5 && s.cop < 6, `${ref} ${type} COP ${s.cop}`);
  }
});

test("each fault moves the readings in the direction of its signature", () => {
  for (const { ref, type, u } of units) {
    const c = DESIGN[type], h = simulate(u, c), f = (id) => simulate(u, c, { id, sev: 2 });
    const tag = `${ref} ${type}`;
    let s = f("undercharge"); assert.ok(s.sh > h.sh + 2 && s.sc < h.sc - 2 && s.truth.td > h.truth.td, `${tag} undercharge`);
    s = f("overcharge"); assert.ok(s.sc > h.sc + 4 && s.tc > h.tc, `${tag} overcharge`);
    s = f("txv_starved"); assert.ok(s.sh > h.sh + 5 && s.te < h.te - 3, `${tag} txv_starved`);
    s = f("txv_flood"); assert.ok(s.sh === 0 && s.truth.td < h.truth.td - 10, `${tag} txv_flood`);
    s = f("compressor"); assert.ok(s.Qc < h.Qc * 0.9 && s.truth.td - s.tc > h.truth.td - h.tc, `${tag} compressor`);
    s = f("condenser_fouling"); assert.ok(s.tc > h.tc + 3, `${tag} condenser_fouling`);
    s = f("heat_flow"); assert.ok(sinkDt(s) > sinkDt(h) * 1.5, `${tag} heat_flow`);
    // the exhaust air is already cooled close to the evaporating temperature, so its ΔT can grow only a few kelvin
    s = f("brine_flow"); assert.ok((type === "PILP" ? srcDt(s) > srcDt(h) + 3 : srcDt(s) > srcDt(h) * 1.5) && s.te < h.te, `${tag} brine_flow ${srcDt(h)} ${srcDt(s)}`);
    s = f("evaporator_fouling"); assert.ok(s.te < h.te - 2 && srcDt(s) <= srcDt(h), `${tag} evaporator_fouling`);
    s = f("noncondensable"); assert.ok(TH[ref].tMid(s.truth.hp) > s.tc + 2, `${tag} noncondensable`);
  }
});

test("a small scenario run converges and the diagnosis never throws", () => {
  const sc = buildScenarios({ seed: 7, perCell: 1, refs: ["R407C", "R32"] });
  assert.ok(sc.every((s) => s.sim.ok), sc.filter((s) => !s.sim.ok).map((s) => `${s.ref} ${s.type} ${s.fault} ${s.sev}`).join(", "));
  const r = rng(3);
  for (const s of sc) for (const fields of Object.values(SETS[s.type])) analyse(TH[s.ref], readings(s.sim.truth, fields, r), { type: s.type, mode: "heat" });
});
