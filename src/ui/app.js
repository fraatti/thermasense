/* ThermaSense user interface: Analysis (log p-h with tappable measuring points), symptom-first
 * troubleshooting and About. State is kept in localStorage on this device only. */
import { loadRefrigerants, REFRIGERANTS } from "../core/thermo.js";
import { analyse, CAUSES, RULES, limitOf, unitTraits, compTraits } from "../core/diagnose.js";
import { FIELDS, GROUPS, DEFAULT_REF, TYPES, DS_TYPES, fieldsFor } from "../data/fields.js";
import { EXAMPLES } from "../data/examples.js";
import { SYMPTOMS, NODES, nextNode, symptomsFor } from "../data/symptoms.js";
import { t, tr, fmt, setLang, getLang, detectLang } from "../i18n/i18n.js";
import { drawPH } from "./phchart.js";
import { explain, pointTable } from "./phexplain.js";

export const VERSION = "0.8.1";
const KEY = "thermasense.v1";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ATM = 1.01325;
let REF = null;

/* ---------- state ---------- */
/* ex: the loaded example's id, or "s:<id>" for a saved measurement; "" once a value is changed.
 * saved: measurements saved on this device; cmp: the id of the saved one drawn for comparison.
 * ds: desuperheater "" (none) | "ds" (desuperheater) | "hot" (superheat pump); valve: "" (not known) | "txv" | "eev" */
const st = { lang: "fi", type: "MLP", ref: "R407C", lo: "pipe", hi: "t", ex: "undercharge", m: {}, sel: null, fam: null, theme: "auto", ds: "", valve: "", comp: "", saved: [], cmp: "" };
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ lang: st.lang, type: st.type, ref: st.ref, lo: st.lo, hi: st.hi, ex: st.ex, m: st.m, fam: st.fam, theme: st.theme, ds: st.ds, valve: st.valve, comp: st.comp, saved: st.saved, cmp: st.cmp })); } catch { /* private mode */ }
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && typeof s === "object") {
      for (const k of ["lang", "type", "ref", "lo", "hi", "ex", "theme", "ds", "valve", "comp", "cmp"]) if (typeof s[k] === "string") st[k] = s[k];
      if (Array.isArray(s.saved)) st.saved = s.saved.map(cleanCase).filter(Boolean);
      if (s.m && typeof s.m === "object") st.m = s.m;
      if (s.fam && typeof s.fam === "object") st.fam = s.fam;
      return true;
    }
  } catch { /* ignore */ }
  return false;
}
function loadExample(id) {
  const ex = EXAMPLES.find((e) => e.type === st.type && e.id === id) || EXAMPLES.find((e) => e.type === st.type);
  st.ex = ex.id;
  st.ref = ex.ref;
  st.m = JSON.parse(JSON.stringify(ex.m));
  st.ds = ex.ds || "";
  st.valve = ex.valve || "";
  st.comp = ex.comp || "";
  st.lo = ex.m.lp ? "a" : "pipe";
  st.hi = ex.m.hp ? "a" : ex.m.lauh ? "pipe" : st.hi === "pipe" ? "t" : st.hi;
  st.sel = null;
}
/* ---------- saved, shared and imported measurements ---------- */
const SRCS = new Set(["sensor", "own", "none"]);
/** A measurement from storage, a link or a file, checked: known type, fields and sources only. */
function cleanCase(x) {
  if (!x || typeof x !== "object" || !TYPES.includes(x.type) || !x.m || typeof x.m !== "object") return null;
  const ids = new Set([...FIELDS.map((f) => f.id), "vaiheet"]), m = {};
  for (const [k, v] of Object.entries(x.m)) {
    const val = Array.isArray(v) ? { v: v[0], src: v[1] } : v;
    if (ids.has(k) && val && typeof val.v === "number" && Number.isFinite(val.v) && SRCS.has(val.src)) m[k] = { v: val.v, src: val.src };
  }
  const str = (v, d) => (typeof v === "string" ? v.slice(0, 80) : d);
  return { id: str(x.id, Date.now().toString(36)), name: str(x.name, ""), at: str(x.at, ""), type: x.type, ref: str(x.ref, DEFAULT_REF[x.type]),
    lo: str(x.lo, "pipe"), hi: str(x.hi, "t"), ds: ["ds", "hot"].includes(x.ds) ? x.ds : "", valve: ["txv", "eev"].includes(x.valve) ? x.valve : "", comp: ["inv", "onoff"].includes(x.comp) ? x.comp : "", m };
}
const caseOf = (name = "") => ({ name, at: new Date().toISOString(), type: st.type, ref: st.ref, lo: st.lo, hi: st.hi, ds: st.ds, valve: st.valve, comp: st.comp, m: JSON.parse(JSON.stringify(st.m)) });
/** Put a measurement into the inputs; returns what was there so that it can be undone. */
function applyCase(c, ex = "") {
  const was = { type: st.type, ref: st.ref, lo: st.lo, hi: st.hi, ds: st.ds, valve: st.valve, comp: st.comp, m: st.m, ex: st.ex };
  Object.assign(st, { type: c.type, ref: REF && REF[c.ref] ? c.ref : DEFAULT_REF[c.type], lo: c.lo, hi: c.hi, ds: c.ds || "", valve: c.valve || "", comp: c.comp || "", m: JSON.parse(JSON.stringify(c.m)), ex, sel: null });
  return was;
}
/** The core's input and context for another measurement (a saved one), read the same way as the current one. */
function withCase(c, fn) {
  const keep = { type: st.type, ref: st.ref, lo: st.lo, hi: st.hi, ds: st.ds, valve: st.valve, comp: st.comp, m: st.m };
  Object.assign(st, { type: c.type, ref: c.ref, lo: c.lo, hi: c.hi, ds: c.ds || "", valve: c.valve || "", comp: c.comp || "", m: c.m });
  try { return fn(); } finally { Object.assign(st, keep); }
}
const coreInputFor = (c) => withCase(c, coreInput);
/* A share link carries the measurement in ?d= as base64url JSON; values as [value, source]. */
function shareLink() {
  const m = Object.fromEntries(Object.entries(st.m).filter(([, x]) => hasVal(x)).map(([k, x]) => [k, [x.v, x.src]]));
  const json = JSON.stringify({ v: 1, type: st.type, ref: st.ref, lo: st.lo, hi: st.hi, ds: st.ds, valve: st.valve, comp: st.comp, m });
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${location.origin}${location.pathname}?d=${b64}#analysis`;
}
function readLink() {
  const d = new URLSearchParams(location.search).get("d");
  if (!d) return null;
  history.replaceState(null, "", location.pathname + (location.hash || "#analysis"));
  try {
    const bin = atob(d.replace(/-/g, "+").replace(/_/g, "/"));
    return cleanCase(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))));
  } catch { return null; }
}
let toastT = null;
/** A short note at the bottom; with undo, a button that calls it. */
function toast(msg, undo = null) {
  const el = $("toast"), u = $("toastUndo");
  $("toastMsg").textContent = msg;
  u.hidden = !undo;
  u.textContent = t("io.undo");
  u.onclick = undo ? () => { el.hidden = true; undo(); } : null;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, undo ? 9000 : 4000);
}
function saveDialog() {
  const d = new Date(), name = `${d.toLocaleDateString(getLang() === "fi" ? "fi-FI" : "en-GB")} ${d.toLocaleTimeString(getLang() === "fi" ? "fi-FI" : "en-GB", { hour: "2-digit", minute: "2-digit" })} · ${st.type}`;
  $("howBody").innerHTML = `<h2 class="dlgh">${esc(t("io.saveTitle"))}<button type="button" class="x" data-close aria-label="${esc(t("chart.close"))}">×</button></h2>` +
    `<form id="saveForm" method="dialog"><label class="field"><span>${esc(t("io.name"))}</span><input id="saveName" maxlength="80" value="${esc(name)}"></label><p class="note">${esc(t("io.saveHint"))}</p>` +
    `<div class="actions"><button type="submit" class="btn">${esc(t("io.save"))}</button><button type="button" class="btn sec" data-close>${esc(t("io.cancel"))}</button></div></form>`;
  $("howDlg").showModal();
  $("saveName").select();
  $("saveForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const c = { id: Date.now().toString(36), ...caseOf($("saveName").value.trim() || name) };
    st.saved = [c, ...st.saved].slice(0, 50);
    st.ex = "s:" + c.id;
    save(); $("howDlg").close(); renderSetup(); toast(t("io.savedOk"));
  });
}
function exportFile() {
  const cur = st.ex.startsWith("s:") ? st.saved.find((x) => "s:" + x.id === st.ex) : null;
  const data = { app: "ThermaSense", version: VERSION, ...caseOf(cur?.name || "") };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  a.download = `thermasense-${st.type}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importFile(file) {
  try {
    const c = cleanCase(JSON.parse(await file.text()));
    if (!c) throw new Error("bad");
    const was = applyCase(c);
    save(); route();
    toast(t("io.imported"), () => { applyCase(was, was.ex); save(); route(); });
  } catch { toast(t("io.importFail")); }
}
async function copyLink() {
  const url = shareLink();
  try { await navigator.clipboard.writeText(url); toast(t("io.copied")); }
  catch {
    $("howBody").innerHTML = `<h2 class="dlgh">${esc(t("io.link"))}<button type="button" class="x" data-close aria-label="${esc(t("chart.close"))}">×</button></h2><p>${esc(t("io.copyFail"))}</p><input class="linkbox" readonly value="${esc(url)}">`;
    $("howDlg").showModal();
    $("howBody").querySelector("input").select();
  }
}

/** Measurements for the core: only fields of this unit type, pressures to bar(a). */
const phases = () => (st.m.vaiheet?.v === 1 ? 1 : st.m.vaiheet?.v === 3 ? 3 : st.type === "ILP" ? 1 : 3);
/** Fields shown for this unit type and number of phases. */
const shownFields = () => fieldsFor(st.type, !!dsOn()).filter((f) => (!f.ph || f.ph === phases()) && !(f.id === "taaj" && st.comp === "onoff"));
/** The desuperheater choice where the unit type can have one. */
const dsOn = () => (DS_TYPES.includes(st.type) ? st.ds : "");
/** Context of the core analysis: unit type, desuperheater and the traits of the unit choices. */
const ctxOf = () => ({ type: st.type, ds: dsOn(), comp: st.comp, traits: unitTraits({ ds: dsOn(), valve: st.valve }) });
/* Pressures are entered as bar(a), bar(g) or as the saturation temperature the unit's display computes from
 * its transmitter. That temperature goes to pressure by the refrigerant: LP at the dew point (as superheat is
 * computed), HP at the middle of the glide (a display may use either the dew or the bubble point; for
 * single-component refrigerants they are the same). */
/* Evaporation (lo) and condensation (hi) are each one row: entered as the pipe temperature in the two-phase
 * part (hoyr / lauh), as the unit's displayed saturation temperature (t) or as pressure bar(a) / bar(g). */
const SIDE = { lo: { pipe: "hoyr", p: "lp", pt: 4 }, hi: { pipe: "lauh", p: "hp" } };
const kindsFor = (side) => (side === "lo" || st.type === "ILP" ? ["pipe", "t", "a", "g"] : ["t", "a", "g"]);
/** Outdoor air units: the outdoor coil is the evaporator and the outdoor fan is near the measuring points. */
const outdoorUnit = () => st.type === "VILP" || st.type === "ILP";
const kindOf = (side) => { const ks = kindsFor(side); return ks.includes(st[side]) ? st[side] : ks[0]; };
const sideField = (side) => (kindOf(side) === "pipe" ? SIDE[side].pipe : SIDE[side].p);
const pUnitOf = (k) => kindOf(k === "lp" ? "lo" : "hi");
function pAbs(k, x) {
  const u = pUnitOf(k);
  if (u === "g") return x + ATM;
  if (u === "t") { const th = REF[st.ref]; return th ? (k === "lp" ? th.pDew(x) : th.pMid(x)) : NaN; }
  return x;
}
/** The other way round, shown under a pressure field: pressure ↔ saturation temperature (dew/bubble). */
function pConv(k) {
  const x = st.m[k], th = REF[st.ref];
  if (!th || !x || x.src === "none" || !Number.isFinite(x.v)) return "";
  const p = pAbs(k, x.v);
  if (!Number.isFinite(p)) return "";
  const td = th.tDew(p), tb = th.tBub(p), glide = Math.abs(td - tb) >= 0.3;
  const pTxt = `${fmt(p, 2)} bar(a) · ${fmt(p - ATM, 2)} bar(g)`;
  const tTxt = glide ? t("pUnit.dewBub", { d: fmt(td, 1), b: fmt(tb, 1) }) : `${fmt(td, 1)} °C`;
  return pUnitOf(k) === "t" ? `= ${pTxt}` : `= ${tTxt}`;
}
function coreInput() {
  const ids = new Set(shownFields().map((f) => f.id)), m = { vaiheet: { v: phases(), src: "own" } };
  for (const side of ["lo", "hi"]) for (const k of [SIDE[side].pipe, SIDE[side].p]) if (k !== sideField(side)) ids.delete(k);
  for (const [k, x] of Object.entries(st.m)) {
    if (!ids.has(k) || !x || !Number.isFinite(x.v) || x.src === "none") continue;
    m[k] = { v: k === "hp" || k === "lp" ? pAbs(k, x.v) : x.v, src: x.src };
  }
  return m;
}

/* Light, dark or the device's choice: the colours are light-dark() pairs, so only color-scheme changes. */
const THEMES = ["auto", "light", "dark"];
function applyTheme() {
  if (!THEMES.includes(st.theme)) st.theme = "auto";
  document.documentElement.style.colorScheme = st.theme === "auto" ? "" : st.theme;
  const b = $("themeBtn");
  // drawn icons: the ◐ ☀ ☾ characters are missing from the fonts and fall back unevenly
  const g = { auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>' }[st.theme];
  b.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${g}</svg>`;
  b.title = t("app.theme_" + st.theme);
  b.setAttribute("aria-label", t("app.theme_" + st.theme));
}
/* ---------- static texts ---------- */
function applyTexts() {
  document.querySelectorAll("[data-t]").forEach((e) => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll("[data-t-aria]").forEach((e) => e.setAttribute("aria-label", t(e.dataset.tAria)));
  document.querySelectorAll("[data-t-tip]").forEach((e) => { e.dataset.tip = t(e.dataset.tTip); });
  applyTheme();
  $("langBtn").textContent = t("app.other");
  $("langBtn").setAttribute("aria-label", t("app.otherLabel"));
  document.title = "ThermaSense · " + t("app.tagline");
}

/* ---------- analysis view ---------- */
function renderSetup() {
  $("selRef").innerHTML = REFRIGERANTS.map((k) => `<option ${k === st.ref ? "selected" : ""}>${k}</option>`).join("");
  $("segType").innerHTML = TYPES.map((k) => `<button type="button" aria-pressed="${k === st.type}" data-type="${k}" title="${esc(t("types." + k))}">${k}</button>`).join("");
  const exs = EXAMPLES.filter((e) => e.type === st.type), opt = (v, txt) => `<option value="${esc(v)}" ${v === st.ex ? "selected" : ""}>${esc(txt)}</option>`;
  $("selEx").innerHTML = `<option value="">${esc(t("setup.own"))}</option>` +
    (st.saved.length ? `<optgroup label="${esc(t("io.saved"))}">${st.saved.map((s) => opt("s:" + s.id, s.name + (s.type !== st.type ? ` (${s.type})` : ""))).join("")}</optgroup>` : "") +
    `<optgroup label="${esc(t("io.examples"))}">${exs.map((e) => opt(e.id, t("ex." + e.id))).join("")}</optgroup>`;
  if (st.cmp && !st.saved.some((s) => s.id === st.cmp)) st.cmp = "";
  $("cmpLbl").hidden = !st.saved.length;
  $("selCmp").innerHTML = `<option value="">${esc(t("io.cmpNone"))}</option>` + st.saved.map((s) => `<option value="${esc(s.id)}" ${s.id === st.cmp ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  $("delSaved").hidden = !st.ex.startsWith("s:");
}

let R = null, XY = null, P2S = null;
/* A picked spot on the chart (phexplain.js): mouse hover previews, a click or tap locks, × or Esc clears. */
let phSel = null, phLock = false, big = false;
/* Line families on the chart: the user's choice, else isotherms only (the rest are a tap away). */
const FAMS = ["iso", "ise", "isd", "qual"];
const famOf = () => st.fam || { iso: true };
/* Normal and clearly abnormal limits of the figures: [ok from, ok to, bad below, bad above]. */
const LIM = { dsEff: [0.5, 1, 0.3, 1.1], sh: [3, 10, 1.5, 14], sc: [2, 8, 0.8, 12], dsh: [15, 40, 10, 50], dtw: [4, 10, 2.5, 12], dtb: [2, 5, 1.2, 6], dti: [14, 26, 10, 30], dta: [15, 26, 12, 28], eta: [0.38, 0.6, 0.3, 0.7], iUnb: [0, 10, -1, 15] };
const dshLim = (f) => { const tr = ctxOf().traits; return [limitOf(RULES.find((r) => r.id === "dsh_low"), f, tr), limitOf(RULES.find((r) => r.id === "dsh_high"), f, tr)]; };
const stat = (k, x, f = {}) => {
  if (k === "dsh" && Number.isFinite(x)) {
    const tr = ctxOf().traits, hi = limitOf(RULES.find((r) => r.id === "dsh_high"), f, tr), lo = limitOf(RULES.find((r) => r.id === "dsh_low"), f, tr);
    return x > hi + 10 || x < lo - 5 ? "bad" : x > hi || x < lo ? "warn" : "ok";
  }
  const lim = LIM[k];
  if (!lim || !Number.isFinite(x)) return "";
  // an inverter without its speed may be modulating down: a small ΔT is not marked (diagnose.js dtw_low)
  if (["dtw", "dtb", "dti"].includes(k) && x < lim[0]) { const tr = compTraits(ctxOf(), coreInput()); if (tr.inv && tr.noHz) return "ok"; }
  return x < lim[2] || x > lim[3] ? "bad" : x < lim[0] || x > lim[1] ? "warn" : "ok";
};

function renderAnalysis() {
  const th = REF[st.ref];
  R = analyse(th, coreInput(), ctxOf());
  const c = R.cyc, svg = $("mainChart");
  // a saved measurement for comparison: drawn only when it is of the same unit type and refrigerant
  const cmpC = st.cmp ? st.saved.find((s) => s.id === st.cmp) : null, same = cmpC && cmpC.type === st.type && cmpC.ref === st.ref;
  const RC = same ? withCase(cmpC, () => analyse(th, coreInput(), ctxOf())) : null;
  $("lgCmp").hidden = !RC?.cyc;
  $("lgCmpName").textContent = cmpC ? t("cmp.lg") + ": " + cmpC.name : "";
  if (!c) {
    svg.innerHTML = "";
    svg.removeAttribute("height");
    $("chartEmpty").hidden = false;
    $("pop").hidden = true;
    $("figs").innerHTML = "";
    $("cops").innerHTML = "";
    $("phinfo").innerHTML = "";
    $("phinfo").hidden = true;
    $("chartTools").hidden = true;
    $("phtab").innerHTML = "";
    $("cmpTab").innerHTML = "";
    $("resCard").hidden = true;
    XY = null;
  } else {
    $("chartEmpty").hidden = true;
    $("resCard").hidden = false;
    $("phinfo").hidden = false;
    $("chartTools").hidden = false;
    const ann = [];
    if (Number.isFinite(c.f.sh)) ann.push({ i: 0, txt: `SH ${fmt(c.f.sh)} K`, s: stat("sh", c.f.sh), dx: 14, dy: 26 });
    if (Number.isFinite(c.f.dsh)) ann.push({ i: 1, txt: `Td−Tc ${fmt(c.f.dsh, 0)} K`, s: stat("dsh", c.f.dsh, c.f), dx: -16, dy: -24, anchor: "end" });
    if (Number.isFinite(c.f.sc)) ann.push({ i: 2, txt: `SC ${fmt(c.f.sc)} K`, s: stat("sc", c.f.sc), dx: 16, dy: -24 });
    const bands = [];
    if (c.lo.est) bands.push([th.pMid(c.t0M - c.lo.u), th.pMid(c.t0M + c.lo.u)]);
    if (c.hi.est) bands.push([th.pMid(c.tcM - c.hi.u), th.pMid(c.tcM + c.hi.u)]);
    // source and sink as saturation pressure levels: their gaps to the cycle are the heat exchangers' approaches
    const m = coreInput(), val = (k) => (m[k] && Number.isFinite(m[k].v) ? m[k].v : NaN), air = outdoorUnit();
    const levels = [
      st.type === "PILP" ? (Number.isFinite(val("jate")) ? { T: val("jate"), cls: "src", name: t("chart.srcExh") } : { T: val("poisto"), cls: "src", name: t("chart.srcExhIn") })
      : air ? { T: val("ulko"), cls: "src", name: t("chart.srcAir") }
        : Number.isFinite(val("lout")) ? { T: val("lout"), cls: "src", name: t("chart.src") } : { T: val("lin"), cls: "src", name: t("chart.srcIn") },
      { T: val(st.type === "ILP" ? "puhallus" : "meno"), cls: "snk", name: t(st.type === "ILP" ? "chart.snkAir" : "chart.snk") },
    ].filter((l) => Number.isFinite(l.T));
    const fam = famOf();
    // end of ideal (isentropic) compression from point 1 to the condensing pressure
    const iso = th.isentropicTo(c.p2, th.sVap(c.p1, c.pts[0].T));
    P2S = iso && Number.isFinite(iso.h) ? { h: iso.h, p: c.p2, T: iso.T } : null;
    // the chart, the explanation box and the hint below it fit the window together
    const below = $("phinfo").offsetHeight + 20;
    const bars = big ? 0 : document.querySelector(".top").offsetHeight + (getComputedStyle(document.querySelector(".bnav")).display === "none" ? 0 : document.querySelector(".bnav").offsetHeight);
    const room = window.innerHeight - bars - below - (big ? $("chartWrap").getBoundingClientRect().top + $("chartCard").scrollTop : 8);
    XY = drawPH(svg, { id: "m", th, cycle: c.pts, ghost: R.ghost, ann, bands, levels, fam, interactive: true, sel: st.sel, p2s: P2S, cmp: RC?.cyc?.pts, H: big ? Math.max(300, room) : 0, maxH: Math.max(300, room) });
    explain(XY, c, P2S, phSel, svg, $("phinfo"));
    $("phtab").innerHTML = pointTable(c, P2S);
    $("famChips").innerHTML = FAMS.map((k) => `<button type="button" class="chip f-${k}${fam[k] ? " on" : ""}" data-fam="${k}" aria-pressed="${!!fam[k]}" data-tip="${esc(t("tip.fam_" + k))}">${esc(t("chart.fam_" + k))}</button>`).join("");
    renderFigs(c);
    $("cmpTab").innerHTML = cmpC ? cmpTable(c, RC?.cyc, cmpC) : "";
  }
  renderDiag();
  renderDerived();
  if (st.sel && c) openPop(st.sel, false);
  holdHeight();
}
/* Keep the chart and diagnosis cards at the tallest height seen for this unit type and window width, so that
 * changing a value or a source (a cycle that comes and goes, a longer diagnosis) does not make the page jump. */
let held = "";
function holdHeight() {
  const key = st.type + ":" + window.innerWidth;
  for (const id of ["chartCard", "resCard", "diag"]) {
    const el = $(id);
    if (key !== held) el.style.minHeight = "";
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > (parseFloat(el.style.minHeight) || 0)) el.style.minHeight = h + "px";
  }
  held = key;
  // wide layout: the inputs sit beside the chart and scroll in their own column, as tall as the chart
  const fc = $("fieldsCard"), cc = $("chartCard"), side = fc.getBoundingClientRect().top === cc.getBoundingClientRect().top;
  fc.style.maxHeight = "";
  if (side) {
    // a few rows more than the chart is tall (e.g. with a desuperheater): the chart card grows to the inputs'
    // height as long as both fit the window, so the inputs need no scrolling (Tero 13.12.2026)
    const need = fc.scrollHeight + 2, room = window.innerHeight - document.querySelector(".top").offsetHeight - 12;
    if (need > cc.getBoundingClientRect().height && need <= room) cc.style.minHeight = need + "px";
    fc.style.maxHeight = cc.getBoundingClientRect().height + "px";
  }
}

/** Key figures now and in the compared save, with the difference. */
function cmpTable(c, k, s) {
  if (!k) return `<p class="note">${esc(t("cmp.other"))}</p>`;
  const m = coreInput(), mk = coreInputFor(s), raw = (mm, a, b) => (mm[a] && mm[b] ? mm[a].v - mm[b].v : NaN);
  const src = st.type === "MLP" ? ["dtb", "lin", "lout"] : st.type === "PILP" ? ["dta", "poisto", "jate"] : st.type === "ILP" ? ["dti", "puhallus", "huone"] : null;
  const rows = [["fig.te", c.t0, k.t0, "°C"], ["fig.tc", c.tcM, k.tcM, "°C"], ["fig.sh", c.f.sh, k.f.sh, "K"], ["fig.sc", c.f.sc, k.f.sc, "K"], ["fig.dsh", c.f.dsh, k.f.dsh, "K"],
    ...(st.type !== "ILP" ? [["fig.dtw", raw(m, "meno", "paluu"), raw(mk, "meno", "paluu"), "K"]] : []),
    ...(src ? [["fig." + src[0], raw(m, src[1], src[2]), raw(mk, src[1], src[2]), "K"]] : []),
    ["fig.copCycle", c.f.copCycle, k.f.copCycle, ""], ["fig.cop", c.f.cop, k.f.cop, ""], ["fig.q", c.f.q, k.f.q, "kW"], ["fig.pEl", c.f.pEl, k.f.pEl, "kW"]]
    .filter((r) => Number.isFinite(r[1]) || Number.isFinite(r[2]));
  const d = (v) => (Math.abs(v) >= 20 ? 0 : 1), sign = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  return `<table class="cmptab"><caption><i class="cm"></i>${esc(t("cmp.title"))}</caption><thead><tr><th></th><th>${esc(t("cmp.now"))}</th><th>${esc(s.name)}</th><th>${esc(t("cmp.diff"))}</th></tr></thead><tbody>` +
    rows.map(([key, a, b, u]) => { const x = a - b; return `<tr><th>${esc(t(key))}</th><td>${fmt(a, d(a))}</td><td>${fmt(b, d(b))}</td><td>${Number.isFinite(x) ? sign(x) + fmt(Math.abs(x), d(x)) + (u ? " " + (u === "°C" ? "K" : u) : "") : "–"}</td></tr>`; }).join("") +
    `</tbody></table>`;
}
function renderFigs(c) {
  const f = c.f, e = c.est;
  const info = figInfo(c);
  // the ΔT chips show the measured difference; their colour comes from the speed-scaled value the model uses
  const m = coreInput(), raw = (a, b) => (m[a] && m[b] ? m[a].v - m[b].v : NaN);
  const fig = (k, v, unit, d = 1, est = e[k], judged = v) => {
    if (!Number.isFinite(v)) return "";
    const x = info[k], inner = `<b>${fmt(v, d)}${unit ? " " + unit : ""}</b><span>${esc(t("fig." + k))}</span>`;
    return x ? `<button type="button" class="fig ${stat(k, judged, f)} ${est ? "est" : ""} ${copOpen === k ? "open" : ""}" data-cop="${k}" aria-expanded="${copOpen === k}" title="${esc(x.msg + "\n" + x.calc)}">${inner}</button>`
      : `<div class="fig ${stat(k, judged, f)} ${est ? "est" : ""}">${inner}</div>`;
  };
  $("figs").innerHTML =
    // Te and Tc are not repeated here: the evaporation / condensation rows and the chart show them
    fig("sh", f.sh, "K") + fig("sc", f.sc, "K") + fig("dsh", f.dsh, "K", 0) + fig("dtw", raw("meno", "paluu"), "K", 1, e.dtw, f.dtw) + fig("dtb", raw("lin", "lout"), "K", 1, e.dtb, f.dtb) + fig("dti", raw("puhallus", "huone"), "K", 0, e.dti, f.dti) + fig("dta", raw("poisto", "jate"), "K", 1, e.dta, f.dta) +
    fig("dsEff", f.dsEff, "", 2) + fig("q", f.q, "kW") + fig("qDs", f.qDs, "kW") + fig("pEl", f.pEl, "kW", 2) + fig("iUnb", f.iUnb, "%", 0) + fig("pr", f.pr, "", 1);
  renderCop(c);
}

/* Explanation of a figure chip: what it is, its normal range and the calculation with the values used, so a
 * yellow or red chip says why (and a wrong input shows in the numbers). */
function figInfo(c) {
  const f = c.f, out = {}, n = (v, d = 1) => fmt(v, d), m = coreInput(), v = (k) => m[k]?.v;
  const range = (k, u) => {
    const l = k === "dsh" ? dshLim(f) : LIM[k];
    return k === "dsh" ? t("figx.rangeDsh", { a: n(l[0], 0), b: n(l[1], 0), u })
      : t(k === "iUnb" ? "figx.rangeMax" : "figx.range", { a: n(l[0], 0), b: n(l[1], 0), c: n(l[2], 1), d: n(l[3], 0), u });
  };
  const [p1, p2, p3] = c.pts;
  if (Number.isFinite(f.sh)) out.sh = { msg: t("figx.sh") + " " + range("sh", "K"), calc: `T1 − Te = ${n(p1.T)} − (${n(c.t0)}) = ${n(f.sh)} K` };
  if (Number.isFinite(f.sc)) out.sc = { msg: t("figx.sc") + " " + range("sc", "K"), calc: `Tc′ − T3 = ${n(c.tcB)} − ${n(p3.T)} = ${n(f.sc)} K` };
  if (Number.isFinite(f.dsh)) out.dsh = { msg: t("figx.dsh") + " " + range("dsh", "K"), calc: `T2 − Tc = ${n(p2.T)} − ${n(c.tc)} = ${n(f.dsh, 0)} K` };
  for (const [k, a, b] of [["dtw", "meno", "paluu"], ["dtb", "lin", "lout"], ["dti", "puhallus", "huone"], ["dta", "poisto", "jate"]]) {
    if (!Number.isFinite(f[k]) || !Number.isFinite(v(a)) || !Number.isFinite(v(b))) continue;
    const d = v(a) - v(b), hz = k === "dta" ? NaN : f.hz;
    out[k] = { msg: t("figx." + k) + " " + range(k, "K") + (Number.isFinite(hz) ? " " + t("figx.hzScaled") : ""),
      calc: `${fieldName(a)} − ${fieldName(b)} = ${n(v(a))} − ${n(v(b))} = ${n(d)} K` + (Number.isFinite(hz) ? ` · × 60 / ${n(hz, 0)} Hz = ${n(f[k])} K` : "") };
  }
  if (Number.isFinite(f.dsEff)) {
    const win = v("tvi"), floor = Number.isFinite(win) && win > c.tc ? `${fieldName("tvi")} ${n(win)}` : `Tc ${n(c.tc)}`;
    out.dsEff = { msg: t("figx.dsEff") + " " + range("dsEff", ""), calc: `(T2 − ${fieldName("tdj")}) / (T2 − max(Tc, ${fieldName("tvi")})) = (${n(v("td"))} − ${n(v("tdj"))}) / (${n(v("td"))} − ${floor}) = ${n(f.dsEff, 2)}` };
  }
  if (Number.isFinite(f.qDs)) out.qDs = { msg: t("figx.qDs"), calc: `${n(f.q)} kW / (1 − ${n(c.dsShare, 2)}) − ${n(f.q)} kW = ${n(f.qDs)} kW` };
  if (Number.isFinite(f.pr)) out.pr = { msg: t("figx.pr"), calc: `p2 / p1 = ${n(c.p2, 2)} / ${n(c.p1, 2)} = ${n(f.pr)}` };
  if (Number.isFinite(f.iUnb)) {
    const I = ["virta1", "virta2", "virta3"].map(v), mean = I.reduce((a, b) => a + b, 0) / 3;
    out.iUnb = { msg: t("figx.iUnb") + " " + range("iUnb", "%"), calc: `(${n(Math.max(...I), 2)} − ${n(Math.min(...I), 2)}) / ${n(mean, 2)} = ${n(f.iUnb, 0)} %` };
  }
  return out;
}

/* COP chips: Carnot, expected, cycle and measured COP. A tap shows what the value is and its calculation
 * (also as a tooltip), the same explanations as the HA card. */
let copOpen = null;
function copInfo(c) {
  const f = c.f, b = c.copBasis || {}, out = {};
  const n = (v, d = 1) => fmt(v, d);
  if (Number.isFinite(f.carnot)) {
    const names = b.fluid ? `${fieldName(st.type === "ILP" ? "puhallus" : "meno")} ${n(b.hi)} °C, ${st.type === "PILP" && !Number.isFinite(coreInput().jate?.v) ? fieldName("poisto") + " − 22 K" : fieldName(st.type === "MLP" ? "lin" : st.type === "PILP" ? "jate" : "ulko")} ${n(b.lo)} °C`
      : `Tc ${n(b.hi)} °C, Te ${n(b.lo)} °C`;
    out.carnot = { v: f.carnot, msg: t(b.fluid ? "figx.carnot" : "figx.carnotRef"), calc: `(${n(b.hi)} + ${n(273.15, 2)}) / (${n(b.hi)} − ${n(b.lo)}) = ${n(f.carnot)} · ${names}` };
    out.copExp = { v: f.copExp, msg: t(b.fluid ? "figx.copExp" : "figx.copExpRef"), calc: `${n(f.carnot)} × ${n(b.fac)} = ${n(f.copExp)}` };
  }
  if (Number.isFinite(f.copCycle)) {
    const [h1, h2, h3] = [c.pts[0].h, c.pts[1].h, c.pts[2].h];
    out.copCycle = { v: f.copCycle, msg: t("figx.copCycle") + " " + t("figx.note"), calc: `(h2 − h3) / (h2 − h1) = (${n(h2, 0)} − ${n(h3, 0)}) / (${n(h2, 0)} − ${n(h1, 0)}) = ${n(f.copCycle)}` };
  }
  if (Number.isFinite(f.cop)) out.cop = { v: f.cop, msg: t("figx.cop"), calc: `${n(f.q)} kW / ${n(f.q / f.cop, 2)} kW = ${n(f.cop)}` };
  if (Number.isFinite(f.eta)) out.eta = { v: f.eta, msg: t("figx.eta"), calc: `${n(f.cop)} / ${n(f.copExp)} × ${n(0.5)} = ${n(f.eta, 2)}` };
  if (Number.isFinite(f.pr)) out.pr = { v: f.pr, msg: t("figx.pr"), calc: `${n(c.p2, 1)} bar / ${n(c.p1, 2)} bar = ${n(f.pr, 2)}` };
  return out;
}
function renderCop(c) {
  const info = copInfo(c), e = c.est, f = c.f;
  const keys = ["carnot", "copExp", "copCycle", "cop", "eta"].filter((k) => info[k]);
  if (!keys.length && !(copOpen && figInfo(c)[copOpen])) { $("cops").innerHTML = ""; return; }
  if (copOpen && !info[copOpen] && !figInfo(c)[copOpen]) copOpen = null;
  const chip = (k) => {
    const x = info[k], d = k === "eta" ? 2 : 1;
    return `<button type="button" class="fig cop ${stat(k, x.v, f)} ${e[k] ? "est" : ""} ${copOpen === k ? "open" : ""}" data-cop="${k}" aria-expanded="${copOpen === k}" title="${esc(x.msg + "\n" + x.calc)}"><b>${fmt(x.v, d)}</b><span>${esc(t("fig." + k))}</span></button>`;
  };
  const o = copOpen && (info[copOpen] || figInfo(c)[copOpen]);
  $("cops").innerHTML = `<div class="figs">${keys.map(chip).join("")}</div>` +
    (o ? `<p class="copinfo"><b>${esc(t("fig." + copOpen))}:</b> ${esc(o.msg)}<br><code>${esc(o.calc)}</code></p>` : "");
}

const fieldName = (id) => (tr("field." + id) || [id])[0];
function renderDiag() {
  let h = "";
  if (!R.cyc0 && !R.causes.length) h = `<p>${esc(t("diag.noData"))}</p>`;
  else if (R.healthy) h = `<h2>${esc(t("diag.healthy"))}</h2><p>${esc(t("diag.healthyText"))}</p>`;
  else {
    const top = R.causes[0], ct = tr("cause." + top.id);
    const rules = top.because.filter((b) => b.id);
    h = `<h2>${esc(t("diag." + R.confidence))}: <em>${esc(causeName(top))}</em></h2>` +
      (rules.length ? `<ul class="why">${rules.map((b) => `<li>${esc(t("rule." + b.id, { x: fmt(b.x, b.f === "eta" || b.f === "dsEff" ? 2 : Math.abs(b.x) >= 20 ? 0 : 1), lim: fmt(b.lim, b.f === "eta" || b.f === "dsEff" ? 2 : 0) }))}${b.est ? ` <small>(${esc(t("diag.estNote"))})</small>` : ""}</li>`).join("")}</ul>` : "") +
      (top.id === "sensor" ? sensorHtml(top) : "") +
      `<p class="fit">${esc(t("diag.fit", { n: top.fit, of: top.of }))}${top.against.length ? ". " + esc(t("diag.against", { list: top.against.map((k) => t("fig." + k)).join(", ") })) : ""}</p>` +
      (top.of <= 2 ? `<p class="note">${esc(t("diag.few"))}</p>` : "") +
      `<p class="lead">${esc(ct[1])}</p><p><b>${esc(t("sym.next"))}:</b> ${esc(nextStep(ct))}</p>` +
      `<h3>${esc(t("diag.candidates"))}</h3>` + candidates(R.causes.map((c) => ({ id: c.id, p: c.share, name: causeName(c) }))) + `<p class="note">${esc(t("diag.shareNote"))}</p>`;
  }
  // a measurement that would tell the leading candidates apart (diagnose.js res.asks)
  for (const a of R.asks || []) {
    const tx = tr("ask." + a.id);
    h += `<div class="alert info"><div><b>${esc(tx[0])}</b><br>${esc(tx[1])} ${a.fields.filter((f) => tr("howto." + f)).map((f) => `<button type="button" class="lnk" data-how="${f}">${esc(fieldName(f))}: ${esc(t("measure"))}</button>`).join(" ")}</div></div>`;
  }
  h += `<h3>${esc(t("diag.quality"))}</h3>`;
  const shown = R.checks.filter((c) => c.level !== "info" || c.id.endsWith("estimated") || c.id === "ds_heat_unknown");
  h += shown.length
    ? shown.map((q) => {
      const tx = tr("plaus." + q.id), p = { ...q.params, field: q.fields[0] ? fieldName(q.fields[0]) : "", run: q.fields[1] ? fieldName(q.fields[1]) : "" };
      const how = q.fields.find((f) => tr("howto." + f));
      return `<div class="alert ${q.level}"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Z M12 10v5 M12 18v.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>${esc(fill(tx[0], p))}</b><br>${esc(fill(tx[1], p))}${how ? ` <button type="button" class="lnk" data-how="${how}">${esc(t("measure"))}</button>` : ""}</div></div>`;
    }).join("")
    : `<span class="badge ok" data-tip="${esc(t("tip.sensorsOk"))}">${esc(t("diag.sensorsOk"))}</span>`;
  if (R.suspects.size) h += `<p class="note">${esc(t("diag.excluded", { fields: [...R.suspects].map(fieldName).join(", ") }))}</p>`;
  h += `<div class="actions"><button type="button" class="btn" data-tosym>${esc(t("diag.toSymptom"))}</button></div>`;
  $("diag").innerHTML = h;
  // one line above the chart: the result at a glance, a tap scrolls to the diagnosis
  const sl = $("sumLine"), top = R.causes[0];
  sl.hidden = !(R.healthy || (top && (R.cyc0 || R.causes.length)));
  sl.className = "sumline " + (R.healthy ? "ok" : "bad");
  sl.innerHTML = R.healthy ? `<b>${esc(t("sum.healthy"))}</b>` : top ? `${esc(t("diag." + R.confidence))}: <b>${esc(causeName(top))}</b> <span>${Math.round(top.share * 100)} %</span>` : "";
  sl.setAttribute("aria-label", sl.textContent + " · " + t("sum.go"));
}
/** "Check next" of a cause for the chosen unit type: a text, or one per type (MLP, VILP, ILP, PILP), per
 * heat source ("air" = VILP and ILP) or per heating side ("water" = all but ILP). */
function nextStep(ct) {
  const n = ct[2];
  if (!n || typeof n === "string") return n || "";
  const air = st.type === "VILP" || st.type === "ILP";
  return n[st.type] ?? (air ? n.air : undefined) ?? (st.type !== "ILP" ? n.water : undefined) ?? "";
}
/** Cause name; a sensor fault names the reading. */
function causeName(c) {
  const n = tr("cause." + c.id)[0];
  if (c.id !== "sensor" || !c.field) return n;
  // equally likely readings (swapped pair) are named together
  const fs = (c.fields || [{ field: c.field, p: 1 }]).filter((x) => x.p >= 0.25).map((x) => fieldName(x.field));
  return t("diag.sensorNamed", { cause: n, field: fs.join(", ") });
}
function sensorHtml(c) {
  const f = FIELDS.find((x) => x.id === c.field), unit = f?.unit === "bar" ? " bar" : f?.unit ? " " + f.unit : " °C";
  const x = st.m[c.field]?.v;
  const many = (c.fields || []).filter((x) => x.p >= 0.25).length > 1;
  let h = `<p><b>${esc(t("diag.sensorField", { field: many ? causeName(c).split(": ").pop() : fieldName(c.field) }))}</b>`;
  if (!many && Number.isFinite(c.pred) && Number.isFinite(x)) h += ` ${esc(t("diag.sensorPred", { x: fmt(x, 1) + unit, pred: fmt(c.pred, 0) + unit, err: (c.err > 0 ? "+" : "") + fmt(c.err, 0) + (unit === " °C" ? " K" : unit) }))}`;
  if (!c.because.length) h += ` ${esc(t("diag.sensorWhy"))}`;
  return h + `</p><p class="note">${esc(t("diag.sensorCheck"))}</p>`;
}
function fill(s, p) {
  return String(s).replace(/\{(\w+)\}/g, (_, k) => {
    const v = p[k];
    return typeof v === "number" ? fmt(v, Math.abs(v) >= 20 ? 0 : Math.abs(v) < 1 ? 2 : 1) : v ?? "";
  });
}
function candidates(list) {
  return list.slice(0, 5).map((x, i) => `<div class="cause ${i ? "dim" : ""}" data-tip="${esc((tr("cause." + x.id) || [])[1] || "")}"><b>${esc(x.name || tr("cause." + x.id)[0])}</b><span>${Math.round(x.p * 100)} %</span><div class="bar"><i style="width:${Math.round(x.p * 100)}%"></i></div></div>`).join("");
}

function srcLabel(s) { return t("src." + s); }
/* The source button shows what the reading is: an empty field is always "Puuttuu" (or "Arvio" when the row has an
 * estimate), so the label never claims a source for nothing. A tap on an empty field's button puts the cursor in
 * the field; with a value it cycles sensor → own reading → not used. */
const hasVal = (v) => v && Number.isFinite(v.v);
function srcBtn(id, v, est = false) {
  const s = hasVal(v) ? (v.src === "none" ? "off" : v.src) : est ? "est" : "none";
  return `<button type="button" class="src ${s}" data-src="${id}" aria-label="${esc(t("src.change", { src: srcLabel(s) }))}" data-tip="${esc(t("tip.src." + s))}">${esc(srcLabel(s))}</button>`;
}
/* Readings taken with one's own meter by default (clamp meter, multimeter, pipe surface); the rest are the
 * unit's sensors. */
const OWN_DEFAULT = new Set(["virta", "virta1", "virta2", "virta3", "jannite", "imu", "neste", "hoyr", "lauh", "puhallus", "lin", "lout"]);
function rowHtml(f) {
  const v = st.m[f.id] || { v: NaN, src: "none" }, miss = v.src === "none" || !Number.isFinite(v.v) && v.src === "none";
  const [full, loc, short] = tr("field." + f.id), name = short || full;
  const unit = f.unit === "bar" ? ({ g: "bar(g)", t: "°C" }[pUnitOf(f.id)] || "bar(a)") : f.unit || "°C";
  const val = !Number.isFinite(v.v) ? "" : String(v.v).replace(".", getLang() === "fi" ? "," : ".");
  return `<div class="row" id="row-${f.id}"><label class="nm" for="in-${f.id}"><span class="tipd" data-tip="${esc(loc)}">${f.pt ? f.pt + " · " : ""}${esc(name)}</span></label>` +
    `<span class="inp" style="--uw:${(unit.length * 0.62 + 0.4).toFixed(1)}em"><input id="in-${f.id}" inputmode="decimal" autocomplete="off" data-f="${f.id}" value="${val}" aria-describedby="u-${f.id}"><span class="u" id="u-${f.id}">${esc(unit)}</span></span>` +
    srcBtn(f.id, v) +
    `<button type="button" class="qh" data-how="${f.id}" title="${esc(t("measure"))}" aria-label="${esc(t("measure") + " " + name)}">?</button>` +
    `</div>`;
}
/** The combined evaporation / condensation row: a kind selector and, under the name, the conversion or the estimate. */
function sideRow(side) {
  const k = sideField(side), f = FIELDS.find((x) => x.id === k), kind = kindOf(side);
  const v = st.m[k] || { v: NaN, src: "none" }, has = v.src !== "none" && Number.isFinite(v.v);
  const unit = kind === "a" || kind === "g" ? "bar" : "°C"; // a or g is in the menu beside
  const val = has ? String(v.v).replace(".", getLang() === "fi" ? "," : ".") : "";
  const name = (SIDE[side].pt ? SIDE[side].pt + " · " : "") + t(side === "lo" ? "derived.te" : "derived.tc");
  const opts = kindsFor(side).map((x) => `<option value="${x}" ${x === kind ? "selected" : ""}>${esc(t("kind." + (x === "pipe" ? (side === "lo" ? (outdoorUnit() ? "coil" : "pipeLo") : "pipeHi") : x)))}</option>`).join("");
  return `<div class="row side" id="row-${k}" data-side="${side}"><label class="nm" for="in-${k}"><span class="tipd" data-tip="${esc(tr("field." + k)[1] || "")}">${esc(name)}</span></label>` +
    `<span class="inp" style="--uw:${(unit.length * 0.62 + 0.4).toFixed(1)}em"><input id="in-${k}" inputmode="decimal" autocomplete="off" data-f="${k}" value="${val}" placeholder="${esc(sideEst(side))}" aria-describedby="u-${k}"><span class="u" id="u-${k}">${esc(unit)}</span></span>` +
    srcBtn(k, v, !!sideEst(side)) +
    `<button type="button" class="qh" data-how="${k}" title="${esc(t("measure"))}" aria-label="${esc(t("measure") + " " + name)}">?</button>` +
    `<div class="sub"><select class="kind" data-kind="${side}" aria-label="${esc(t("kind.label"))}" data-tip="${esc(t("tip.kind"))}">${opts}</select><span class="conv" id="conv-${side}" data-tip="${esc(sideNote(side))}">${esc(sideNote(side)) || "&nbsp;"}</span></div></div>`;
}
/** Under the name: the entered value converted (pressure ↔ temperature), or where the estimate comes from. */
function sideNote(side) {
  const k = sideField(side), x = st.m[k], c = R?.cyc;
  if (x && x.src !== "none" && Number.isFinite(x.v)) return kindOf(side) === "pipe" ? "" : pConv(k);
  const s = c?.[side];
  return s ? `≈ ${fmt(side === "lo" ? c.t0 : c.tcM)} °C · ${t("derived." + s.how, { u: s.u, a: Number.isFinite(s.a) ? fmt(s.a, 0) : "" })}` : "";
}
/** Placeholder of an empty side row: the estimate in the row's own unit. */
function sideEst(side) {
  const c = R?.cyc, kind = kindOf(side);
  if (!c?.[side]) return "";
  const T = side === "lo" ? c.t0 : c.tcM, p = c[side].p;
  if (kind === "a" || kind === "g") return Number.isFinite(p) ? fmt(kind === "g" ? p - ATM : p, 1) : "";
  return fmt(T, 1); // the dashed "Arvio" button beside says it is an estimate
}
/* Re-rendering the field rows replaces the focused element: keep the focus on the same control (by its place
 * among the controls), so that Tab from a value goes on to the next control and not back to the top of the page. */
function keepFocus(fn) {
  const g = $("fieldGrid"), ctl = () => [...g.querySelectorAll("input,select,button")];
  const i = ctl().indexOf(document.activeElement);
  fn();
  if (i >= 0) ctl()[i]?.focus({ preventScroll: true });
}
function renderFields() {
  const fs = shownFields();
  let h = "";
  for (const g of GROUPS) {
    const list = fs.filter((f) => f.g === g);
    if (!list.length) continue;
    const combined = new Set(["hoyr", "lauh", "hp", "lp"]);
    let inner = list.filter((f) => !combined.has(f.id)).map(rowHtml).join("");
    if (g === "R") inner = unitChoices() + inner + sideRow("lo") + sideRow("hi");
    if (g === "E") inner = `<div class="lbl phsel"><span>${esc(t("elec.phases"))}</span><div class="seg" role="group">${[1, 3].map((n) => `<button type="button" data-phases="${n}" aria-pressed="${phases() === n}" class="${phases() === n ? "on" : ""}">${esc(t("elec.ph" + n))}</button>`).join("")}</div></div>` + inner;
    h += `<div class="grp"><h3>${esc(t("grp." + g))}</h3>${inner}</div>`;
  }
  $("fieldGrid").innerHTML = h;
}
/** Unit choices above the refrigerant circuit: desuperheater (water units), expansion valve and compressor type. */
function unitChoices() {
  const seg = (key, opts, cur) => `<div class="lbl phsel"><span class="tipd" data-tip="${esc(t("unit." + key + "Tip"))}">${esc(t("unit." + key))}</span><div class="seg" role="group">${opts.map((o) => `<button type="button" data-${key}="${o || "none"}" aria-pressed="${cur === o}" class="${cur === o ? "on" : ""}" data-tip="${esc(t("unit." + key + "_" + (o || "none") + "Tip"))}">${esc(t("unit." + key + "_" + (o || "none")))}</button>`).join("")}</div></div>`;
  return (DS_TYPES.includes(st.type) ? seg("ds", ["", "ds", "hot"], st.ds) : "") + seg("valve", ["", "txv", "eev"], st.valve) + seg("comp", ["", "inv", "onoff"], st.comp);
}
function renderDerived() {
  for (const side of ["lo", "hi"]) {
    const cv = $("conv-" + side), inp = $("in-" + sideField(side));
    if (cv) { cv.innerHTML = esc(sideNote(side)) || "&nbsp;"; cv.dataset.tip = sideNote(side); }
    if (inp) inp.placeholder = sideEst(side);
    const btn = $("row-" + sideField(side))?.querySelector("button.src");
    if (btn && !hasVal(st.m[sideField(side)])) btn.outerHTML = srcBtn(sideField(side), st.m[sideField(side)], !!sideEst(side));
  }
}

function openPop(n, focus = true) {
  const c = R?.cyc;
  if (!c || !XY) return;
  const q = c.pts.find((p) => p.n === n), f = FIELDS.find((x) => x.id === (n === 4 ? sideField("lo") : FIELDS.find((y) => y.pt === n).id)), pop = $("pop"), v = st.m[f.id] || { v: NaN, src: "none" };
  if (!q || !Number.isFinite(q.h) || !Number.isFinite(q.p)) return;
  const svg = $("mainChart"), sc = svg.clientWidth / svg.viewBox.baseVal.width, wrapW = $("chartWrap").clientWidth;
  const px = XY.X(q.h) * sc, py = XY.Y(q.p) * sc;
  let x = px + 16, y = py - 20;
  if (x + 260 > wrapW) x = Math.max(0, px - 276);
  pop.style.left = x + "px";
  pop.style.top = Math.max(0, y) + "px";
  const extra = n === 1 ? `Te ${fmt(c.t0)} °C → SH ${fmt(c.f.sh)} K` : n === 2 ? `Tc ${fmt(c.tc)} °C → Td−Tc ${fmt(c.f.dsh, 0)} K` : n === 3 ? `Tc ${fmt(c.tcB)} °C → SC ${fmt(c.f.sc)} K` : `T4 ${fmt(c.T4)} °C · Te ${fmt(c.t0)} °C`;
  const name = tr("field." + f.id)[0], none = v.src === "none";
  pop.innerHTML = `<h3>${n} · ${esc(name)}<button type="button" class="x" id="popX" aria-label="${esc(t("chart.close"))}">×</button></h3>` +
    `<div class="poprow"><input id="popIn" inputmode="decimal" autocomplete="off" aria-label="${esc(name)}" data-f="${f.id}" value="${!Number.isFinite(v.v) ? "" : String(v.v).replace(".", getLang() === "fi" ? "," : ".")}" placeholder="${f.unit === "bar" ? ({ g: "bar(g)", t: "°C" }[pUnitOf(f.id)] || "bar(a)") : "°C"}">` +
    srcBtn(f.id, v) + `</div>` +
    `<div class="note">${extra}</div><div class="how"><button type="button" class="lnk" data-how="${f.id}">${esc(t("measure"))} →</button></div>`;
  pop.hidden = false;
  if (focus) $("popIn").focus({ preventScroll: true });
  document.querySelectorAll(".row.hl").forEach((e) => e.classList.remove("hl"));
  $("row-" + f.id)?.classList.add("hl");
}

/* ---------- how-to dialog ---------- */
/* Safety notes only where they apply: the hot discharge line, and the outdoor unit's fan (air-source units). */
function safetyFor(id) {
  const out = [];
  if (id === "td" || id === "tdj") out.push("safetyHot");
  if (outdoorUnit() && ["imu", "neste", "hoyr", "ulko", "td"].includes(id)) out.push("safetyFan");
  return out;
}
/** Which general note on tools goes with a reading: clamp meter, multimeter, the unit's display or a thermometer. */
function genFor(id) {
  if (/^virta\d?$/.test(id)) return "genClamp";
  if (id === "jannite") return "genVolt";
  if (["taaj", "hp", "lp", "virtaus", "lvirtaus", "teho"].includes(id)) return "genDisplay";
  return "general";
}
function showHow(id) {
  let h;
  if (id === "twoPhase") {
    const [title, ...ps] = tr("howto.twoPhase");
    h = `<h2 class="dlgh">${esc(title)}<button type="button" class="x" data-close aria-label="${esc(t("chart.close"))}">×</button></h2>${ps.map((p) => `<p>${esc(p)}</p>`).join("")}`;
  } else {
    const [where, use] = tr("howto." + id), name = tr("field." + id)[0];
    h = `<h2 class="dlgh">${esc(t("howto.title", { name }))}<button type="button" class="x" data-close aria-label="${esc(t("chart.close"))}">×</button></h2>` +
      `<p><b>${esc(t("howto.where"))}:</b> ${esc(where)}</p><p><b>${esc(t("howto.use"))}:</b> ${esc(use)}</p><p class="small">${esc(t("howto." + genFor(id)))}</p>` +
      safetyFor(id).map((k) => `<div class="safety">${esc(t("howto." + k))}</div>`).join("");
  }
  $("howBody").innerHTML = h + `<div class="actions"><button type="button" class="btn" data-close>${esc(t("howto.ok"))}</button></div>`;
  $("howDlg").showModal();
}

/* ---------- symptom view ---------- */
/* seed: the analysis candidates when the walk was opened from the analysis; they are added to the symptom's prior. */
const sy = { sym: null, node: null, trail: [], hist: [], sc: {}, seed: null };
const SEED_W = 3;
/** What the analysis already knows about a question's measurement: the reading and the figure it feeds. */
const HOW_FIG = { lout: ["dtb", "lin", "lout"], lin: ["dtb", "lin", "lout"], meno: ["dtw", "meno", "paluu"], paluu: ["dtw", "meno", "paluu"], neste: ["sc"], td: ["dsh"], lauh: ["tc"], taaj: [] };
function fromAnalysis(id) {
  if (!id || !R) return "";
  const out = [], x = st.m[id], f = FIELDS.find((y) => y.id === id), c = R.cyc;
  if (hasVal(x) && x.src !== "none") out.push(`${fieldName(id)} ${fmt(x.v, 1)} ${f?.unit === "bar" ? "bar" : f?.unit || "°C"}`);
  const g = HOW_FIG[id];
  if (g && c) {
    const m = coreInput(), v = g.length === 3 ? (m[g[1]] && m[g[2]] ? m[g[1]].v - m[g[2]].v : NaN) : g[0] === "tc" ? c.tcM : c.f[g[0]];
    if (Number.isFinite(v)) out.push(`${t(g[0] === "tc" ? "fig.tc" : "fig." + g[0])} ${fmt(v, 1)} ${g[0] === "tc" ? "°C" : "K"}`);
  }
  return out.length ? t("sym.fromAnalysis", { list: out.join(" · ") }) : "";
}
function symShares() {
  const a = Object.entries(sy.sc).map(([k, v]) => [k, Math.max(v, 0.05)]), tot = a.reduce((s, x) => s + x[1], 0);
  return a.map(([id, v]) => ({ id, p: v / tot })).sort((x, y) => y.p - x.p);
}
function renderSymptom() {
  const main = $("symMain"), side = $("symSide");
  side.hidden = !sy.sym && !sy.seed;
  if (!sy.sym) {
    main.innerHTML = `<h2>${esc(t("sym.title"))}</h2><p class="qhint">${esc(t("sym.intro"))}</p><div class="sym">${symptomsFor(st.type).map((s) => { const [a, b] = tr("sym." + s.id); return `<button type="button" data-sym="${s.id}"><b>${esc(a)}</b><span>${esc(b)}</span></button>`; }).join("")}</div>`;
    side.innerHTML = sy.seed ? `<h2>${esc(t("sym.seedTitle"))}</h2>${candidates(sy.seed)}<p class="note">${esc(t("sym.seedNote"))}</p><button type="button" class="lnk" data-unseed>${esc(t("sym.unseed"))}</button>` : "";
    return;
  }
  const trailText = ([node, i]) => (i === "skip" ? t("sym.trailNo", { q: tr("q." + node)[0].replace(/\?$/, "") }) : tr("q." + node)[2 + i][0]);
  const cs = symShares(), trail = `<ol class="trail"><li><b>${esc(tr("sym." + sy.sym)[0])}</b></li>${sy.trail.map((x) => `<li>${esc(trailText(x))}</li>`).join("")}</ol>`;
  side.innerHTML = `<h2>${esc(t(sy.node === "end" ? "sym.final" : "sym.now"))}</h2>${candidates(cs)}<p class="note">${esc(t("diag.shareNote"))}</p>`;
  if (sy.node !== "end") {
    const n = NODES[sy.node], q = tr("q." + sy.node), answers = q.slice(2);
    main.innerHTML = `<div class="steps">${[0, 1, 2, 3, 4].map((i) => `<i class="${i <= sy.trail.length ? "on" : ""}"></i>`).join("")}</div>${trail}<p class="q">${esc(q[0])}</p>${q[1] ? `<p class="qhint">${esc(q[1])}</p>` : ""}${fromAnalysis(n.how) ? `<p class="known">${esc(fromAnalysis(n.how))}</p>` : ""}` +
      `<div class="ans">${answers.map((a, i) => `<button type="button" data-ans="${i}">${esc(a[0])}${a[1] ? `<small>${esc(a[1])}</small>` : ""}</button>`).join("")}` +
      `<button type="button" data-ans="skip">${esc(t("sym.noMeas"))}<small>${esc(t(n.how ? "sym.noMeasHow" : "sym.noMeasSkip"))}</small></button></div>` +
      `<div class="actions"><button type="button" class="btn sec" data-back>${esc(t("sym.back"))}</button><button type="button" class="btn sec" data-reset>${esc(t("sym.restart"))}</button></div>`;
    return;
  }
  const top = cs[0], ct = tr("cause." + top.id);
  main.innerHTML = `${trail}<div class="card res"><p class="note">${esc(t("sym.top", { p: String(Math.round(top.p * 100)) }))}</p><h2 class="big">${esc(ct[0])}</h2><p>${esc(ct[1])}</p><p><b>${esc(t("sym.next"))}:</b> ${esc(nextStep(ct))}</p></div>` +
    `<div class="actions"><a class="btn" href="#analysis">${esc(t("sym.toAnalysis"))}</a><button type="button" class="btn sec" data-back>${esc(t("sym.back"))}</button><button type="button" class="btn sec" data-reset>${esc(t("sym.restart"))}</button></div>`;
}
function answer(i) {
  const n = NODES[sy.node];
  if (i === "skip") {
    if (n.how) showHow(n.how);
    sy.hist.push([sy.node, {}]);
    sy.trail.push([sy.node, "skip"]);
    // without a reading the neutral (middle) answer's path is followed
    sy.node = nextNode(n.skip ?? (n.a[1] || n.a[0]).next, st.type);
  } else {
    const a = n.a[i];
    for (const [k, w] of Object.entries(a.w)) sy.sc[k] = (sy.sc[k] || 0) + w;
    sy.hist.push([sy.node, a.w]);
    sy.trail.push([sy.node, i]);
    sy.node = nextNode(a.next, st.type);
  }
  renderSymptom();
}
function back() {
  if (!sy.hist.length) { sy.sym = null; renderSymptom(); return; }
  const [node, w] = sy.hist.pop();
  for (const [k, v] of Object.entries(w)) sy.sc[k] -= v;
  sy.trail.pop();
  sy.node = node;
  renderSymptom();
}

/* ---------- about ---------- */
function renderAbout() {
  $("aboutBody").innerHTML = `<h2>${esc(t("about.title"))}</h2>${["p1", "p2", "p2b", "p3", "p4", "data"].map((k) => `<p>${esc(t("about." + k))}</p>`).join("")}` +
    `<p class="note">${esc(t("about.version", { v: VERSION }))} · <a href="https://github.com/fraatti/thermasense">${esc(t("about.source"))}</a></p>`;
}

/* ---------- routing and events ---------- */
const VIEWS = ["analysis", "troubleshoot", "about"];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "analysis";
  document.querySelectorAll("[data-view]").forEach((s) => { s.hidden = s.id !== "v-" + v; });
  document.querySelectorAll("a[data-v]").forEach((a) => (a.dataset.v === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (v === "analysis") { sy.seed = null; renderSetup(); renderFields(); renderAnalysis(); }
  if (v === "troubleshoot") renderSymptom();
  if (v === "about") renderAbout();
}
const parse = (s) => parseFloat(String(s).trim().replace(",", ".").replace("−", "-"));

/* Tooltips like the HA card's: an element with data-tip shows a styled tip above it (below near the top) after a
 * short hover; on a touch screen a tap on the row name shows it for a few seconds. */
function tips() {
  let tip = null, cur = null, timer = null, hideT = null, touch = false;
  const hide = () => { clearTimeout(timer); clearTimeout(hideT); cur = null; touch = false; tip?.classList.remove("show"); };
  const show = (el) => {
    if (!tip) { tip = document.createElement("div"); tip.className = "tstip"; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); }
    tip.textContent = el.dataset.tip;
    tip.style.left = "0px"; tip.style.top = "0px"; tip.classList.add("show");
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let y = r.top - h - 6;
    if (y < 56) y = r.bottom + 6;
    tip.style.left = `${x + scrollX}px`; tip.style.top = `${y + scrollY}px`;
  };
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const tl = e.target.closest?.("[title]");
    if (tl && !tl.closest("svg")) { tl.dataset.tip = tl.title; tl.removeAttribute("title"); }
    const el = e.target.closest?.("[data-tip]");
    if (el === cur) return;
    hide();
    if (!el || !el.dataset.tip.trim()) return;
    cur = el;
    timer = setTimeout(() => cur && show(cur), 300);
  });
  // a touch ends with pointerout too: a tip opened by a tap stays until its timer, another tap or a mouse
  document.addEventListener("pointerout", (e) => { if (e.pointerType === "mouse" && cur && !cur.contains(e.relatedTarget)) hide(); });
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.(".tipd[data-tip]");
    hide();
    if (e.pointerType !== "mouse" && el && el.dataset.tip.trim()) { cur = el; touch = true; show(el); hideT = setTimeout(hide, 3500); }
  });
  // the tip sits in page coordinates, so a tapped tip may stay while the page scrolls (the keyboard opening scrolls it)
  addEventListener("scroll", () => { if (!touch) hide(); }, { passive: true });
}

function bind() {
  tips();
  // the share and export menu closes on a click elsewhere or Esc
  document.addEventListener("pointerdown", (e) => { if ($("ioMenu").open && !e.target.closest("#ioMenu")) $("ioMenu").open = false; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("ioMenu").open) { $("ioMenu").open = false; $("ioMenu").querySelector("summary").focus(); } });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button,[data-pt]");
    if (!b) return;
    const d = b.dataset;
    if (d.ph === "clear") { phSel = null; phLock = false; phShow(); return; }
    if (b.id === "bigBtn") { setBig(!big); return; }
    if (d.fam) { st.fam = { ...famOf(), [d.fam]: !famOf()[d.fam] }; save(); renderAnalysis(); return; }
    if (d.ds || d.valve || d.comp) { const k = d.ds ? "ds" : d.valve ? "valve" : "comp"; st[k] = d[k] === "none" ? "" : d[k]; st.ex = ""; save(); renderSetup(); renderFields(); renderAnalysis(); return; }
    if (d.phases) { st.m.vaiheet = { v: +d.phases, src: "own" }; save(); renderFields(); renderAnalysis(); return; }
    if (d.cop) { copOpen = copOpen === d.cop ? null : d.cop; if (R?.cyc) renderFigs(R.cyc); return; }
    if (d.type) {
      st.type = d.type;
      // an example is swapped for the same example of the new type; own values are kept (coreInput
      // uses only the fields of the type) and so is the chosen refrigerant
      if (st.ex && EXAMPLES.some((e) => e.type === st.type && e.id === st.ex)) loadExample(st.ex);
      else st.ex = "";
      st.sel = null; $("pop").hidden = true; save(); route();
    }
    else if (d.pt) { st.sel = +d.pt; renderAnalysis(); openPop(st.sel); }
    else if (d.src) {
      const v = (st.m[d.src] = st.m[d.src] || { v: NaN, src: "none" });
      if (!hasVal(v)) { document.getElementById(b.closest(".pop") ? "popIn" : "in-" + d.src)?.focus({ preventScroll: true }); return; }
      v.src = { sensor: "own", own: "none", none: "sensor" }[v.src] || "sensor";
      st.ex = ""; save(); renderSetup(); renderFields(); renderAnalysis();
      if (v.src !== "none") document.getElementById(b.closest(".pop") ? "popIn" : "in-" + d.src)?.focus({ preventScroll: true });
    }
    else if (d.how) showHow(d.how);
    else if ("close" in d) $("howDlg").close();
    else if (b.id === "popX") { st.sel = null; $("pop").hidden = true; renderAnalysis(); }
    else if (b.id === "themeBtn") { st.theme = THEMES[(THEMES.indexOf(st.theme) + 1) % THEMES.length]; save(); applyTheme(); }
    else if (b.id === "langBtn") { st.lang = getLang() === "fi" ? "en" : "fi"; setLang(st.lang); save(); applyTexts(); route(); }
    else if (b.id === "clearBtn") {
      const was = { m: st.m, ex: st.ex };
      st.m = {}; st.ex = ""; st.sel = null; $("pop").hidden = true; save(); route();
      toast(t("io.cleared"), () => { st.m = was.m; st.ex = was.ex; save(); route(); });
    }
    else if (d.sym) { const s = SYMPTOMS.find((x) => x.id === d.sym); const sc = { ...s.prior };
      for (const x of sy.seed || []) sc[x.id] = (sc[x.id] || 0) + SEED_W * x.p;
      Object.assign(sy, { sym: s.id, node: s.start, trail: [], hist: [], sc }); renderSymptom(); scrollTo({ top: 0 }); }
    else if (d.ans !== undefined) answer(d.ans === "skip" ? "skip" : +d.ans);
    else if ("back" in d) back();
    else if ("reset" in d) { sy.sym = null; renderSymptom(); }
    else if ("unseed" in d) { sy.seed = null; renderSymptom(); }
    else if ("tosym" in d) {
      sy.seed = R?.causes?.length && !R.healthy ? R.causes.slice(0, 5).map((c) => ({ id: c.id, p: c.share })) : null;
      sy.sym = null; location.hash = "#troubleshoot";
    }
    else if (b.id === "sumLine") $("diag").scrollIntoView({ behavior: "smooth", block: "start" });
    else if (b.id === "saveBtn") saveDialog();
    else if (d.io) {
      $("ioMenu").open = false;
      if (d.io === "link") copyLink();
      else if (d.io === "export") exportFile();
      else if (d.io === "import") $("importFile").click();
      else if (d.io === "print") window.print();
      else if (d.io === "del") {
        const i = st.saved.findIndex((s) => "s:" + s.id === st.ex);
        if (i < 0) return;
        const [gone] = st.saved.splice(i, 1);
        st.ex = ""; if (st.cmp === gone.id) st.cmp = ""; save(); route();
        toast(t("io.deleted"), () => { st.saved.splice(i, 0, gone); st.ex = "s:" + gone.id; save(); route(); });
      }
    }
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "selRef") { st.ref = el.value; save(); renderFields(); renderAnalysis(); }
    else if (el.id === "selEx") {
      const s = el.value.startsWith("s:") && st.saved.find((x) => "s:" + x.id === el.value);
      if (s) { applyCase(s, el.value); save(); route(); }
      else if (el.value) { loadExample(el.value); save(); route(); }
    }
    else if (el.id === "selCmp") { st.cmp = el.value; save(); renderAnalysis(); }
    else if (el.id === "importFile") { if (el.files[0]) importFile(el.files[0]); el.value = ""; }
    else if (el.dataset.kind) { st[el.dataset.kind] = el.value; st.ex = ""; save(); keepFocus(renderFields); renderAnalysis(); }
    else if (el.dataset.f) {
      const x = parse(el.value), k = el.dataset.f;
      st.m[k] = st.m[k] || { v: NaN, src: "none" };
      const was = st.m[k].src, old = st.m[k].v;
      st.m[k].v = x;
      if (!Number.isFinite(x)) st.m[k].src = "none";
      else if (was === "none" || !Number.isFinite(old)) st.m[k].src = OWN_DEFAULT.has(k) ? "own" : "sensor";
      st.ex = ""; save();
      if (el.id === "popIn") { const r = $("in-" + k); if (r) r.value = el.value; }
      renderSetup();
      // a change event comes before Tab moves the focus: re-render once the focus has moved, and keep it there
      if (st.m[k].src !== was || Number.isFinite(old) !== Number.isFinite(x)) setTimeout(() => { keepFocus(renderFields); renderAnalysis(); });
      else renderAnalysis();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (phSel || big)) {
      if (phSel) { phSel = null; phLock = false; phShow(); } else setBig(false);
      return;
    }
    const g = e.target.closest?.("[data-pt]");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); g.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
  });
  // picking a spot on the chart: hover (mouse) previews, a click or tap locks the pick
  const svg = $("mainChart");
  const at = (e) => { const r = svg.getBoundingClientRect(), sc = r.width / (svg.viewBox.baseVal.width || r.width); return { x: (e.clientX - r.left) / sc, y: (e.clientY - r.top) / sc, fresh: true }; };
  svg.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !phLock && XY) { phSel = at(e); phShow(); } });
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !phLock && phSel) { phSel = null; phShow(); } });
  svg.addEventListener("click", (e) => { if (XY) { phSel = at(e); phLock = true; phShow(); } });
  $("howDlg").addEventListener("click", (e) => { if (e.target === $("howDlg")) $("howDlg").close(); });
  window.addEventListener("hashchange", route);
  let tm;
  new ResizeObserver(() => { clearTimeout(tm); tm = setTimeout(() => { if (!$("v-analysis").hidden && R) renderAnalysis(); }, 120); }).observe($("app"));
}

function phShow() { if (R?.cyc && XY) explain(XY, R.cyc, P2S, phSel, $("mainChart"), $("phinfo")); }
/* Enlarged chart: the chart card fills the window until × , the button or Esc. */
function setBig(on) {
  big = on;
  $("chartCard").classList.toggle("big", big);
  document.body.classList.toggle("noscroll", big);
  $("bigBtn").textContent = t(big ? "ph.small" : "ph.big");
  $("bigBtn").setAttribute("aria-pressed", String(big));
  renderAnalysis();
  if (big) $("chartCard").scrollTop = 0;
}

export async function start() {
  const had = load();
  st.lang = detectLang(had ? st.lang : null);
  setLang(st.lang);
  applyTexts();
  REF = await loadRefrigerants();
  if (!REF[st.ref]) st.ref = DEFAULT_REF[st.type] || "R407C";
  if (!had) loadExample("undercharge");
  const shared = readLink();
  let undoShared = null;
  if (shared) { const was = applyCase(shared); undoShared = () => { applyCase(was, was.ex); save(); route(); }; save(); }
  bind();
  route();
  if (undoShared) toast(t("io.loaded"), undoShared);
  // printing: a header line with the date, unit type, refrigerant and the save's name
  addEventListener("beforeprint", () => {
    const cur = st.ex.startsWith("s:") ? st.saved.find((x) => "s:" + x.id === st.ex) : null;
    $("printHead").textContent = `ThermaSense ${VERSION} · ` + t("io.printHead", { date: new Date().toLocaleString(getLang() === "fi" ? "fi-FI" : "en-GB"), type: t("types." + st.type), ref: st.ref }) + (cur ? " · " + cur.name : "");
  });
  document.body.classList.remove("loading");
}
