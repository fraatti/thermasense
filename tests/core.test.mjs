import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Thermo, REFRIGERANTS } from "../src/core/thermo.js";
import { analyseCycle, airApproach, roomApproach } from "../src/core/cycle.js";
import { analyse, unitTraits } from "../src/core/diagnose.js";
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
    const r = analyse(TH[ex.ref], ex.m, { type: ex.type, mode: "heat", ds: ex.ds || "", traits: unitTraits({ ds: ex.ds }) });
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

test("discharge limits follow the refrigerant: a normal R32 unit is not called undercharged (review)", () => {
  const r = analyse(TH.R32, { meno: S(45), paluu: S(40), ulko: S(-5), td: S(90), imu: S(-6) }, { type: "VILP" });
  assert.ok(!r.causes.some((c) => c.id === "undercharge"), JSON.stringify(r.causes));
  // the reference itself: R32 well above R407C, R290 below
  const ref = (k) => analyse(TH[k], { meno: S(40), paluu: S(34), ulko: S(0) }, { type: "VILP" }).cyc.f.dshRef;
  assert.ok(ref("R32") > ref("R407C") + 20 && ref("R290") < ref("R407C"));
});

test("extreme pressure ratio without a discharge reading still gives a finite cycle (review)", () => {
  for (const k of REFRIGERANTS) {
    const r = analyse(TH[k], { meno: S(45), paluu: S(40), ulko: S(-30), imu: S(15) }, { type: "VILP" });
    assert.ok(r.cyc.pts.every((p) => Number.isFinite(p.h) && Number.isFinite(p.p)), k);
  }
});

test("a loose discharge sensor does not take a good pressure transmitter with it (review, A01)", () => {
  const th = TH.R407C, m = { meno: S(45), paluu: S(39), td: S(41.6), hp: S(th.pMid(48)), lout: S(0), lin: S(3) };
  const r = analyse(th, m, { type: "MLP" });
  assert.ok(r.suspects.has("td"));
  assert.ok(!r.suspects.has("hp"), [...r.suspects].join());
});

test("COP efficiency far below 0.3 counts fully (review)", () => {
  const m = { meno: S(35), paluu: S(30), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(2), virtaus: S(10), teho: S(3) };
  const r = analyse(TH.R407C, m, { type: "MLP" });
  const f = r.fired.find((x) => x.id === "eta_low");
  assert.ok(f && f.s >= 0.6, JSON.stringify(f));
});

test("fault model: one reading that disagrees with consistent others points to its sensor, with the expected value", () => {
  const base = { meno: S(35), paluu: S(28), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(2) };
  const r = analyse(TH.R407C, { ...base, paluu: S(33.5) }, { type: "MLP" });
  assert.equal(r.causes[0].id, "sensor");
  assert.equal(r.causes[0].field, "paluu");
  assert.ok(Math.abs(r.causes[0].err - 5.5) < 0.01, String(r.causes[0].err));
  assert.equal(r.causes[0].against.length, 0);
});

test("fault model: readings that move together as a fingerprint predicts point to the process fault, not a sensor", () => {
  const ex = EXAMPLES.find((e) => e.type === "MLP" && e.id === "undercharge");
  const r = analyse(TH[ex.ref], ex.m, { type: "MLP" });
  assert.equal(r.causes[0].id, "undercharge");
  assert.equal(r.causes[0].fit, r.causes[0].of, JSON.stringify(r.causes[0]));
  assert.ok(r.causes[0].of >= 6);
  assert.ok((r.causes.find((c) => c.id === "sensor")?.share ?? 0) < 0.1);
});

test("fault model: no observation gives no diagnosis, and a contradiction is reported", () => {
  const none = analyse(TH.R407C, { teho: S(2) }, { type: "MLP" });
  assert.equal(none.causes.length, 0);
  assert.equal(none.healthy, false);
  // starved valve pattern, but the hot gas is cold: the valve stays top and the hot gas is named as not fitting txv_flood
  const m = { meno: S(35), paluu: S(30), lin: S(3), lout: S(2.5), td: S(50), neste: S(28), imu: S(8) };
  const r = analyse(TH.R407C, m, { type: "MLP" });
  const flood = r.causes.find((c) => c.id === "txv_flood");
  assert.ok(!flood || flood.against.length > 0, JSON.stringify(flood));
});

test("fault model: an indoor air flow fault shows in the indoor air ΔT", () => {
  const i = analyse(TH.R32, { huone: S(21), puhallus: S(62), ulko: S(0), td: S(95) }, { type: "ILP" });
  assert.equal(i.causes[0]?.id, "heat_flow", JSON.stringify(i.causes.map((c) => [c.id, c.p.toFixed(2)])));
});

test("symptom search: questions for other pump types are passed by", async () => {
  const { NODES, nextNode } = await import("../src/data/symptoms.js");
  assert.equal(nextNode("air1", "MLP"), "cop2");
  assert.equal(nextNode("air1", "ILP"), "air1");
  assert.equal(nextNode("hp5", "ILP"), "hp1");
  assert.equal(nextNode("lp9", "VILP"), "lp3");
  // exhaust air questions: other types pass by, an unanswered question goes on to the next one
  assert.equal(nextNode("fan1", "MLP"), "lp3");
  assert.equal(nextNode("fan1", "PILP"), "pf1");
  assert.equal(nextNode("pa1", "VILP"), "cop2");
  for (const [id, n] of Object.entries(NODES)) if (n.types) assert.ok(n.skip, `${id} needs a skip`);
});

test("presets: a superheat-type pump runs hot without being called undercharged, an EEV unit reads the charge from subcooling", async () => {
  const { presetTraits } = await import("../src/data/presets.js");
  const m = { meno: S(45), paluu: S(39), lin: S(3), lout: S(0), td: S(105), neste: S(43), imu: S(2) };
  const plain = analyse(TH.R407C, m, { type: "MLP" });
  const hot = analyse(TH.R407C, m, { type: "MLP", traits: presetTraits("lampoassa") });
  assert.ok(!plain.healthy && plain.fired.some((x) => x.id === "dsh_high"), JSON.stringify(plain.fired));
  assert.ok(hot.healthy, JSON.stringify(hot.causes.map((c) => [c.id, c.p.toFixed(2)])));
  // high superheat alone, subcooling normal: with an EEV the charge is not suspected from the superheat
  const sh = { meno: S(35), paluu: S(29), lin: S(3), lout: S(0), td: S(85), neste: S(31), imu: S(9) };
  const eev = analyse(TH.R407C, sh, { type: "MLP", traits: presetTraits("viessmann") });
  assert.notEqual(eev.causes[0]?.id, "undercharge");
  // a pressure switch setting flags a suction pressure the unit could not run at
  const th = TH.R407C;
  const lp = analyse(th, { meno: S(35), paluu: S(29), lp: S(1.6) }, { type: "MLP", traits: presetTraits("thermia") });
  assert.ok(lp.checks.some((c) => c.id === "lp_below_cutout"));
});

test("a heat balance mismatch is flagged", () => {
  const m = { meno: S(35), paluu: S(26), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(2) };
  // condenser 20 l/min × 7 K = 9.8 kW, evaporator 25 l/min × 3 K = 4.7 kW, power 1.9 kW: 3.4 kW missing
  const e = analyse(TH.R407C, { ...m, paluu: S(28), virtaus: S(20), lvirtaus: S(25), teho: S(1.9) }, { type: "MLP" });
  assert.ok(e.checks.some((c) => c.id === "energy_balance"), JSON.stringify(e.cyc.f.ebal));
  const ok = analyse(TH.R407C, { ...m, paluu: S(28), virtaus: S(20), lvirtaus: S(40), teho: S(2.2) }, { type: "MLP" });
  assert.ok(!ok.checks.some((c) => c.id === "energy_balance"), JSON.stringify(ok.cyc.f.ebal));
});

test("expected COP as in the HA card: 0.5 × supply–source Carnot, else 0.6 × refrigerant Carnot", () => {
  const m = { meno: S(35), paluu: S(28.5), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(4), hoyr: S(-6) };
  const a = analyseCycle(TH.R407C, m, { type: "MLP", mode: "heat" });
  assert.ok(a.copBasis.fluid);
  assert.ok(Math.abs(a.f.carnot - 308.15 / 32) < 1e-9);
  assert.ok(Math.abs(a.f.copExp - 0.5 * a.f.carnot) < 1e-9);
  const { lin, ...noSrc } = m;
  const b = analyseCycle(TH.R407C, noSrc, { type: "MLP", mode: "heat" });
  assert.ok(!b.copBasis.fluid);
  assert.ok(Math.abs(b.f.carnot - (b.tcM + 273.15) / (b.tcM - b.t0M)) < 1e-9);
  assert.ok(Math.abs(b.f.copExp - 0.6 * b.f.carnot) < 1e-9);
  // the evaporator approach is taken from the dew point, as in the card
  assert.ok(Math.abs(a.f.apprEvap - (0 - a.t0)) < 1e-9);
});

test("electric power from clamp meter currents; phase current unbalance points to an electrical fault", async () => {
  const { electricPower } = await import("../src/core/cycle.js");
  const one = electricPower({ virta: S(10), jannite: S(230) });
  assert.ok(Math.abs(one.P - 2.07) < 1e-9 && one.est);
  const three = electricPower({ vaiheet: S(3), virta1: S(3), virta2: S(3), virta3: S(3) });
  assert.ok(Math.abs(three.P - (Math.sqrt(3) * 400 * 3 * 0.9) / 1000) < 1e-9);
  assert.ok(three.unb === 0);
  const base = { meno: S(35), paluu: S(28.5), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(4), vaiheet: S(3) };
  const bad = analyse(TH.R407C, { ...base, virta1: S(4.2), virta2: S(4.1), virta3: S(1.2) }, { type: "MLP" });
  assert.equal(bad.causes[0]?.id, "soft_starter");
  const ok = analyse(TH.R407C, { ...base, virta1: S(3.0), virta2: S(3.1), virta3: S(3.05) }, { type: "MLP" });
  assert.ok(!ok.causes.some((c) => c.id === "soft_starter"));
});

test("compressor frequency: ΔTs are judged at the design speed (modulation is not a fault)", () => {
  const m = (hz) => ({ meno: S(35), paluu: S(32.5), ulko: S(2), td: S(70), taaj: S(hz) });
  const at = (hz) => analyse(TH.R410A, m(hz), { type: "VILP" });
  assert.ok(at(30).fired.every((x) => x.id !== "dtw_low"), "30 Hz: 2.5 K is normal modulation");
  assert.ok(at(90).fired.some((x) => x.id === "dtw_low"), "90 Hz: 2.5 K is too little output");
});

test("exhaust air: a small air flow cools the exhaust air far down and points to the air flow", () => {
  const base = { meno: S(35), paluu: S(30), poisto: S(21), td: S(80), imu: S(-1.5), hoyr: S(-11) };
  const ok = analyse(TH.R407C, { ...base, jate: S(-1) }, { type: "PILP" });
  assert.ok(ok.healthy, JSON.stringify(ok.causes.map((c) => c.id)));
  const low = analyse(TH.R407C, { ...base, jate: S(-9), hoyr: S(-15), imu: S(-5), td: S(90) }, { type: "PILP" });
  assert.equal(low.causes[0]?.id, "brine_flow");
  assert.ok(low.fired.some((x) => x.id === "dta_high"));
  // the air after the evaporator cannot be warmer than the exhaust air
  const sw = analyse(TH.R407C, { ...base, poisto: S(-1), jate: S(21) }, { type: "PILP" });
  assert.ok(sw.checks.some((c) => c.id === "exh_reversed"));
});

test("air evaporator approach follows the compressor speed (tests/forum/approach-air.md)", () => {
  assert.deepEqual(airApproach(NaN), { a: 10, u: 5 });
  assert.equal(airApproach(60).a, 10);
  assert.ok(Math.abs(airApproach(30).a - 7.07) < 0.01);
  assert.ok(Math.abs(airApproach(90).a - 12.25) < 0.01);
  assert.equal(airApproach(500).a, airApproach(120).a);
  assert.equal(airApproach(60).u, 3);
});

test("ILP condensing estimate: supply air first, room air scaled with the compressor speed", () => {
  assert.deepEqual(roomApproach(NaN), { a: 20, u: 5 });
  assert.ok(Math.abs(roomApproach(30).a - 14.14) < 0.01);
  const th = TH.R32;
  const withSupply = analyseCycle(th, { huone: S(21), puhallus: S(40), ulko: S(0) }, { type: "ILP", mode: "heat" });
  assert.equal(withSupply.hi.how, "puhallus");
  assert.ok(Math.abs(withSupply.tcM - 46) < 0.6);
  const roomOnly = analyseCycle(th, { huone: S(21), ulko: S(0), taaj: S(30) }, { type: "ILP", mode: "heat" });
  assert.equal(roomOnly.hi.how, "huone");
  assert.ok(Math.abs(roomOnly.tcM - 35.1) < 0.6);
});

/* Desuperheater (tulistuksenpoisto): superheat pumps run a hot discharge by design, part of the heat goes to hot
 * water, and a fouled or blocked desuperheater leaves the hot gas hot (forum C28). */
const DS_BASE = { meno: S(45), paluu: S(38), lin: S(3), lout: S(0), neste: S(41), imu: S(2), virtaus: S(20), virta1: S(4.5), virta2: S(4.5), virta3: S(4.5) };
const dsRun = (m, ds) => analyse(TH.R407C, m, { type: "MLP", ds, traits: unitTraits({ ds }) });

test("a healthy superheat pump is not a hot gas fault once the choice is made", () => {
  const m = { ...DS_BASE, td: S(100) };
  assert.ok(dsRun(m, "").fired.some((f) => f.id === "dsh_high"), "without the choice 100 °C is high");
  const r = dsRun(m, "hot");
  assert.ok(!r.fired.some((f) => f.id === "dsh_high"), JSON.stringify(r.fired));
  assert.ok(r.healthy, JSON.stringify(r.causes.map((c) => c.id)));
});

test("desuperheater: the COP is left out without its share and corrected with it", () => {
  const r0 = dsRun({ ...DS_BASE, td: S(100) }, "hot");
  assert.ok(!Number.isFinite(r0.cyc.f.cop));
  assert.ok(r0.checks.some((c) => c.id === "ds_heat_unknown"));
  const r = dsRun({ ...DS_BASE, td: S(100), tdj: S(60), tvi: S(48) }, "hot");
  assert.ok(r.cyc.f.dsEff > 0.7, String(r.cyc.f.dsEff));
  assert.ok(r.cyc.f.qDs > 1 && r.cyc.f.qDs < 5, String(r.cyc.f.qDs));
  assert.ok(Math.abs(r.cyc.f.cop - (r.cyc.f.q + r.cyc.f.qDs) / r.cyc.f.pEl) < 1e-9);
  assert.ok(!r.checks.some((c) => c.id === "ds_heat_unknown"));
});

test("a fouled or blocked desuperheater is found, with or without the water temperature", () => {
  for (const m of [{ ...DS_BASE, td: S(103), tdj: S(95), tvi: S(48) }, { ...DS_BASE, td: S(103), tdj: S(95) }]) {
    const r = dsRun(m, "hot");
    assert.equal(r.causes[0]?.id, "desuperheater_fouling", JSON.stringify(r.causes.map((c) => [c.id, c.share.toFixed(2)])));
    assert.ok(r.fired.some((f) => f.id === "ds_eff_low"));
  }
  // the fault does not exist without a desuperheater
  assert.ok(!dsRun({ ...DS_BASE, td: S(80), tdj: S(78) }, "").causes.some((c) => c.id === "desuperheater_fouling"));
});

test("condenser fouling is still found in a unit with a desuperheater", () => {
  const r = dsRun({ ...DS_BASE, td: S(105), tdj: S(62), tvi: S(48), hp: S(TH.R407C.pMid(52)) }, "hot");
  assert.equal(r.causes[0]?.id, "condenser_fouling", JSON.stringify(r.causes.map((c) => [c.id, c.share.toFixed(2)])));
});

test("desuperheater readings are checked: swapped, below the water, hot gas taken after it", () => {
  const ids = (m) => dsRun(m, "hot").checks.map((c) => c.id);
  assert.ok(ids({ ...DS_BASE, td: S(60), tdj: S(100) }).includes("ds_reversed"));
  assert.ok(ids({ ...DS_BASE, td: S(100), tdj: S(30) }).includes("tdj_below_water"));
  const r = dsRun({ ...DS_BASE, td: S(58) }, "hot");
  assert.ok(r.checks.some((c) => c.id === "td_after_ds"));
  assert.equal(r.causes[0]?.id, "sensor", JSON.stringify(r.causes.map((c) => [c.id, c.share.toFixed(2)])));
});

test("an electronic valve choice turns on the EEV undercharge fingerprint", () => {
  assert.deepEqual(unitTraits({ valve: "eev" }), { eev: true });
  assert.deepEqual(unitTraits({ ds: "ds" }), {});
  assert.deepEqual(unitTraits({ ds: "hot", valve: "txv" }), { tdHot: true, txv: true });
});

test("settings and readings nothing rests on are not sensor candidates (0.7.0)", () => {
  const base = { meno: S(45), paluu: S(38), lin: S(3), lout: S(0), td: S(83) };
  for (const extra of [{}, { vaiheet: { v: 3, src: "own" }, jannite: S(400), taaj: S(50) }]) {
    const r = analyse(TH.R407C, { ...base, ...extra }, { type: "MLP", traits: {} });
    const all = [...r.causes, ...(r.alternatives || [])].filter((c) => c.id === "sensor").flatMap((c) => c.fields.map((x) => x.field));
    assert.ok(!all.includes("vaiheet") && !all.includes("jannite") && !all.includes("taaj"), JSON.stringify(all));
  }
  // the share of a sensor fault does not grow with readings that say nothing
  const share = (m) => { const r = analyse(TH.R407C, m, { type: "MLP", traits: {} }); return [...r.causes, ...(r.alternatives || [])].find((c) => c.id === "sensor")?.p ?? 0; };
  assert.ok(Math.abs(share(base) - share({ ...base, vaiheet: { v: 3, src: "own" }, jannite: S(400) })) < 0.005);
});

test("a lukewarm hot gas with no water or brine ΔT points to a wrong phase sequence, not on a single-phase ILP", () => {
  const r = analyse(TH.R407C, { meno: S(31), paluu: S(30.5), lin: S(4), lout: S(3.6), td: S(38), imu: S(6) }, { type: "MLP", traits: {} });
  const ids = [...r.causes, ...(r.alternatives || [])].slice(0, 3).map((c) => c.id);
  assert.ok(ids.includes("phase_reversal"), JSON.stringify(ids));
  const i = analyse(TH.R32, { huone: S(21), puhallus: S(22), ulko: S(0), td: S(25) }, { type: "ILP", traits: {} });
  assert.ok(![...i.causes, ...(i.alternatives || [])].some((c) => c.id === "phase_reversal"));
});

test("a cold hot gas asks for the suction gas or the brine ΔT when a starving and a flooding valve both fit", () => {
  const r = analyse(TH.R407C, { meno: S(40), paluu: S(34), lout: S(0), td: S(52) }, { type: "MLP", traits: {} });
  const ids = r.causes.slice(0, 3).map((c) => c.id);
  assert.ok(ids.includes("txv_starved") && ids.includes("txv_flood"), JSON.stringify(ids));
  assert.deepEqual(r.asks, [{ id: "txv_split", fields: ["imu", "lin"] }]);
  // with the suction gas measured there is nothing to ask
  const s = analyse(TH.R407C, { meno: S(40), paluu: S(34), lin: S(3), lout: S(0), td: S(52), imu: S(-3) }, { type: "MLP", traits: {} });
  assert.equal(s.asks.length, 0);
});

/* Inverter vs on/off compressor (tests/forum/invertteri.md). */
test("on/off compressor: no speed scaling, 12 K air approach, a 50 Hz entry is ignored", () => {
  assert.deepEqual(airApproach(NaN, true), { a: 12, u: 3 });
  const m = { meno: S(40), paluu: S(33), ulko: S(2), hoyr: S(-12), td: S(80), taaj: S(50) };
  const on = analyse(TH.R410A, m, { type: "VILP", comp: "onoff" });
  assert.equal(on.cyc.f.hz, undefined);
  assert.ok(Math.abs(on.cyc.f.dtw - 7) < 1e-9); // not scaled × 60/50
  // the approach of a healthy on/off unit at full load (about 14 K here) is no fault for it
  assert.ok(!on.fired.some((x) => x.id === "appr_air_high"));
  // the same 50 Hz taken as an inverter would scale the ΔT and lower the approach limit
  const inv = analyse(TH.R410A, m, { type: "VILP" });
  assert.equal(inv.cyc.f.hz, 50);
  assert.ok(Math.abs(inv.cyc.f.dtw - 8.4) < 1e-9);
});

test("inverter without its speed: a small ΔT is not a fault, an undercharge does not need a small ΔT", () => {
  const m = { meno: S(32), paluu: S(30), lin: S(3), lout: S(1.5), td: S(70), imu: S(2), neste: S(31) };
  const unknown = analyse(TH.R407C, m, { type: "MLP" });
  assert.ok(unknown.fired.some((x) => x.id === "dtw_low"));
  const inv = analyse(TH.R407C, m, { type: "MLP", comp: "inv" });
  assert.ok(!inv.fired.some((x) => x.id === "dtw_low" || x.id === "dtb_low"));
  // the frequency given makes it an inverter, and the low edge applies to the speed-scaled ΔT again
  const hz = analyse(TH.R407C, { ...m, taaj: S(90) }, { type: "MLP" });
  assert.equal(hz.cyc.f.hz, 90);
  assert.ok(hz.fired.some((x) => x.id === "dtw_low"));
});

test("speed-scaled ΔTs carry half the correction as extra uncertainty (pumps that hold the ΔT)", () => {
  const m = { meno: S(40), paluu: S(35), ulko: S(2), hoyr: S(-6), taaj: S(30) };
  const r = analyseCycle(TH.R410A, m, { type: "VILP", mode: "heat" });
  assert.ok(Math.abs(r.f.dtw - 10) < 1e-9);
  assert.ok(r.u.dtw > 2.5 && r.u.dtw < 3.5);
});
