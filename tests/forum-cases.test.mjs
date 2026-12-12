/* Real fault cases from maalampofoorumi.fi and lampopumput.info (tests/forum). Guards against regressions:
 * a rule change must not lose a case that is diagnosed right now. The hit-rate report: npm run cases. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASES, SENSOR_CASES, OPEN_CASES } from "./forum/cases.js";
import { BASELINE } from "./forum/baseline.js";
import { runAnalysis, runSymptom, runSensor, hitAt, CAUSES } from "./forum/harness.js";
import { SYMPTOMS, NODES } from "../src/data/symptoms.js";

const scored = CASES.filter((c) => c.conf !== "A" && c.scope !== "none");

test("case file is consistent", () => {
  const ids = new Set();
  for (const c of [...CASES, ...OPEN_CASES]) {
    assert.ok(!ids.has(c.id), `duplicate ${c.id}`); ids.add(c.id);
    for (const e of c.expect || []) assert.ok(CAUSES[e], `${c.id}: unknown cause ${e}`);
    if (c.scope === "out") assert.equal(c.expect.length, 0, c.id);
    if (c.sym) {
      assert.ok(SYMPTOMS.some((s) => s.id === c.sym.id), `${c.id}: symptom ${c.sym.id}`);
      for (const [n, i] of Object.entries(c.sym.a)) assert.ok(NODES[n]?.a[i], `${c.id}: answer ${n}:${i}`);
    }
  }
});

for (const mode of ["reported", "completed"]) {
  test(`measurement analysis (${mode}) keeps every case it gets right`, (t) => {
    const res = scored.map((c) => ({ c, r: runAnalysis(c, mode) }));
    const top1 = res.filter(({ c, r }) => hitAt(r.ranked, c.expect, 1)).map(({ c }) => c.id);
    const top3 = res.filter(({ c, r }) => hitAt(r.ranked, c.expect, 3)).map(({ c }) => c.id);
    t.diagnostic(`top-1 ${top1.length}/${scored.length}, top-3 ${top3.length}/${scored.length}`);
    for (const id of BASELINE[mode].top1) assert.ok(top1.includes(id), `${id} lost top-1: ${JSON.stringify(res.find((x) => x.c.id === id).r.shares)}`);
    for (const id of BASELINE[mode].top3) assert.ok(top3.includes(id), `${id} lost top-3: ${JSON.stringify(res.find((x) => x.c.id === id).r.shares)}`);
  });
}

test("symptom-first walk keeps every case it gets right", (t) => {
  const res = scored.filter((c) => c.sym).map((c) => ({ c, r: runSymptom(c) }));
  const top1 = res.filter(({ c, r }) => hitAt(r.ranked, c.expect, 1)).map(({ c }) => c.id);
  const top3 = res.filter(({ c, r }) => hitAt(r.ranked, c.expect, 3)).map(({ c }) => c.id);
  t.diagnostic(`top-1 ${top1.length}/${res.length}, top-3 ${top3.length}/${res.length}`);
  for (const id of BASELINE.sym.top1) assert.ok(top1.includes(id), `${id} lost top-1`);
  for (const id of BASELINE.sym.top3) assert.ok(top3.includes(id), `${id} lost top-3`);
});

test("sensor faults stay flagged and the real reading of A04 is not flagged", () => {
  const res = Object.fromEntries(SENSOR_CASES.map((c) => [c.id, runSensor(c)]));
  for (const id of BASELINE.sensorFlagged) assert.ok(res[id].flagged, `${id} no longer flagged`);
  assert.equal(res.A04.flagged, false, `A04 is a real reading: ${res.A04.faults}`);
});
