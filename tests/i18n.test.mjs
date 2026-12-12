import { test } from "node:test";
import assert from "node:assert/strict";
import fi from "../src/i18n/fi.js";
import en from "../src/i18n/en.js";
import { FIELDS } from "../src/data/fields.js";
import { RULES, CAUSES } from "../src/core/diagnose.js";
import { NODES, SYMPTOMS } from "../src/data/symptoms.js";

function shape(o, p = "") {
  if (Array.isArray(o)) return [`${p}[${o.length}]`, ...o.flatMap((x, i) => (typeof x === "object" ? shape(x, `${p}.${i}`) : []))];
  if (o && typeof o === "object") return Object.keys(o).sort().flatMap((k) => shape(o[k], p ? `${p}.${k}` : k));
  return [p];
}

test("English has the same keys as Finnish", () => {
  const a = shape(fi), b = new Set(shape(en));
  assert.deepEqual(a.filter((k) => !b.has(k)), []);
});

test("every field, rule, cause, symptom and question has a text", () => {
  for (const d of [fi, en]) {
    for (const f of FIELDS) assert.ok(d.field[f.id], f.id);
    for (const f of FIELDS) assert.ok(d.howto[f.id], "howto " + f.id);
    for (const r of RULES) assert.ok(d.rule[r.id], r.id);
    for (const c of Object.keys(CAUSES)) assert.ok(d.cause[c], c);
    for (const s of SYMPTOMS) assert.ok(d.sym[s.id], s.id);
    for (const [id, n] of Object.entries(NODES)) assert.equal(d.q[id].length - 2, n.a.length, "answers of " + id);
  }
});

test("the symptom trees end and only use known causes", () => {
  for (const s of SYMPTOMS) {
    const seen = new Set(), stack = [s.start];
    while (stack.length) {
      const id = stack.pop();
      if (id === "end" || seen.has(id)) continue;
      seen.add(id);
      assert.ok(NODES[id], id);
      for (const a of NODES[id].a) { for (const c of Object.keys(a.w)) assert.ok(CAUSES[c], c); stack.push(a.next); }
    }
  }
});
