/* Minimal i18n: nested dictionaries per language, Finnish first and the fallback for missing keys.
 * t("a.b", { x: 1.23 }) looks up the key and fills {x}; numbers are formatted for the language. */
import fi from "./fi.js";
import en from "./en.js";

export const DICTS = { fi, en };
export const LANGS = Object.keys(DICTS);
let lang = "fi";

export function setLang(l) { lang = DICTS[l] ? l : "fi"; document.documentElement.lang = lang; }
export function getLang() { return lang; }
export function detectLang(saved) {
  if (saved && DICTS[saved]) return saved;
  const nav = (globalThis.navigator?.languages || [globalThis.navigator?.language || "fi"]).map((x) => String(x).slice(0, 2));
  return nav.find((x) => DICTS[x]) || "fi";
}

const get = (d, key) => key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), d);
/** Raw entry (string, array or object). */
export function tr(key) {
  const v = get(DICTS[lang], key);
  return v === undefined ? get(DICTS.fi, key) : v;
}

export function fmt(x, d = 1) {
  if (!Number.isFinite(x)) return "–";
  return x.toLocaleString(lang === "fi" ? "fi-FI" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function t(key, params) {
  let s = tr(key);
  if (s === undefined) return key;
  if (typeof s !== "string") return s;
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => {
    const v = params[k];
    if (typeof v === "number") return fmt(v, Math.abs(v) >= 20 || Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : 1);
    return v == null ? "" : String(v);
  });
  return s;
}
