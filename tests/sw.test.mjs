import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

test("service worker caches every app file and its version matches the app", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  const files = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, "]"));
  for (const f of files) if (f !== "./") assert.ok(existsSync(new URL("../" + f, import.meta.url)), f);
  const app = readFileSync(new URL("../src/ui/app.js", import.meta.url), "utf8");
  const v = app.match(/VERSION = "([^"]+)"/)[1];
  assert.ok(sw.includes(`thermasense-${v}`), "bump sw.js VERSION with app VERSION");
});
