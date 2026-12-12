/* Refrigerant properties from precomputed tables (src/data/refrigerants.json, generated with CoolProp,
 * IIR reference state: h = 200 kJ/kg and s = 1 kJ/(kg K) for saturated liquid at 0 °C).
 * Pressures in bar absolute, temperatures in °C, enthalpy in kJ/kg.
 * Ported from the ViCare Heat Pump Card (VhpThermo), MIT License.
 *
 * Table layout per refrigerant:
 *   sat  [[T, p_bubble, p_dew, h_liquid, h_vapour], ...]  saturation, 2 K steps up to Tc − 3 K, then rows to Tc − 1 K
 *   tg, sh, vap  superheated vapour enthalpy grid: rows = dew temperature tg, cols = superheat sh
 *   svap, dvap   entropy and density on the same grid
 *   iso, ise, isd  isotherms, isentropes and isochores for drawing [[value, [[h, p], ...]], ...]
 *   tc   critical temperature °C, crit [h_crit, p_crit]
 */

export const ATM = 1.01325;

export function interp(xs, ys, x) {
  const n = xs.length;
  if (!Number.isFinite(x) || n < 2 || !(xs[0] < xs[n - 1])) return NaN;
  if (x <= xs[0]) return ys[0] + ((ys[1] - ys[0]) * (x - xs[0])) / (xs[1] - xs[0]);
  if (x >= xs[n - 1]) return ys[n - 2] + ((ys[n - 1] - ys[n - 2]) * (x - xs[n - 2])) / (xs[n - 1] - xs[n - 2]);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (xs[m] <= x) lo = m; else hi = m;
  }
  return ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / (xs[hi] - xs[lo]);
}

export class Thermo {
  constructor(name, d) {
    this.name = name;
    this.d = d;
    this.sat = d.sat;
    this._cols = [0, 1, 2, 3, 4].map((i) => d.sat.map((r) => r[i]));
  }
  col(i) { return this._cols[i]; }
  get pCrit() { return this.d.crit[1]; }
  get tCrit() { return this.d.tc; }
  /** Temperature glide at 0 °C mean, K (0 for pure fluids and azeotropes). */
  get glide() { return this.tDew(this.pBub(0)) - 0; }
  /** Range of the saturation table, °C. Outside it values are extrapolated. */
  get tRange() { return [this.sat[0][0], this.sat[this.sat.length - 1][0]]; }

  tDew(p) { return interp(this._cols[2], this._cols[0], p); }
  tBub(p) { return interp(this._cols[1], this._cols[0], p); }
  /** Mean of bubble and dew temperature at p: the "mid-point" temperature for zeotropic blends. */
  tMid(p) { return (this.tDew(p) + this.tBub(p)) / 2; }
  pDew(T) { return interp(this._cols[0], this._cols[2], T); }
  pBub(T) { return interp(this._cols[0], this._cols[1], T); }
  hLiq(T) { return interp(this._cols[0], this._cols[3], T); }
  hSatVap(T) { return interp(this._cols[0], this._cols[4], T); }
  /** Superheated vapour enthalpy at p and T (T below the dew point is taken as saturated vapour). */
  hVap(p, T) { return this._grid(this.d.vap, p, T); }
  sVap(p, T) { return this.d.svap ? this._grid(this.d.svap, p, T) : NaN; }
  dVap(p, T) { return this.d.dvap ? this._grid(this.d.dvap, p, T) : NaN; }
  _grid(tab, p, T) {
    const ts = this.tDew(p);
    let sh = T - ts;
    if (!Number.isFinite(sh)) return NaN;
    if (sh < 0) sh = 0;
    const tg = this.d.tg, shg = this.d.sh;
    return interp(tg, tg.map((_, i) => interp(shg, tab[i], sh)), ts);
  }
  /** Saturated liquid and vapour enthalpy at pressure p. */
  hLiqP(p) { return interp(this._cols[1], this._cols[3], p); }
  hVapP(p) { return interp(this._cols[2], this._cols[4], p); }
  /** State at pressure p and enthalpy h: { ph: "liq" | "two" | "vap", T, x?, s?, rho? }. */
  stateAt(p, h) {
    const hl = this.hLiqP(p), hv = this.hVapP(p);
    const pTop = this.sat[this.sat.length - 1][2];
    if (p <= pTop && h < hl) return { ph: "liq", T: h < this.sat[0][3] ? NaN : interp(this._cols[3], this._cols[0], h) };
    if (p <= pTop && h <= hv) {
      const x = (h - hl) / (hv - hl);
      return { ph: "two", x, T: p < this.sat[0][2] ? NaN : this.tBub(p) + x * (this.tDew(p) - this.tBub(p)) };
    }
    const td = this.tDew(p);
    let lo = 0, hi = this.d.sh[this.d.sh.length - 1];
    if (this.hVap(p, td + hi) < h) return { ph: "vap", T: NaN };
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (this.hVap(p, td + m) < h) lo = m; else hi = m;
    }
    const T = td + (lo + hi) / 2;
    return { ph: "vap", T, s: this.sVap(p, T), rho: this.dVap(p, T) };
  }
  /** End of isentropic compression from entropy s to pressure p: { T, h } or null. */
  isentropicTo(p, s) {
    if (!this.d.svap || !Number.isFinite(s) || !Number.isFinite(p)) return null;
    const ts = this.tDew(p);
    const f = (x) => this.sVap(p, ts + x) - s;
    let lo = 0, hi = this.d.sh[this.d.sh.length - 1];
    if (f(lo) >= 0) return { T: ts, h: this.hVap(p, ts) };
    if (f(hi) < 0) return null;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (f(m) < 0) lo = m; else hi = m;
    }
    const T = ts + (lo + hi) / 2;
    return { T, h: this.hVap(p, T) };
  }
  /** Temperature of the two-phase refrigerant entering the evaporator after isenthalpic expansion
   *  to p from liquid enthalpy h3. For zeotropes this lies between bubble and dew temperature. */
  tEvapIn(p, h3) {
    const s = this.stateAt(p, h3);
    return s.ph === "two" ? s.T : this.tBub(p);
  }
  /** Pressure at which the mean of bubble and dew temperature equals T (inverse of tMid). */
  pMid(T) {
    let lo = this.pBub(T - 15) * 0.7, hi = this.pDew(T + 15) * 1.3;
    for (let k = 0; k < 50; k++) {
      const m = (lo + hi) / 2;
      if (this.tMid(m) < T) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  }
  /** Evaporating pressure from the measured temperature T4 of the evaporator inlet (two-phase, after the
   *  expansion from liquid enthalpy h3). For pure fluids this is the saturation pressure. */
  pFromEvapIn(T4, h3) {
    if (!Number.isFinite(h3) || this.glide < 0.2) return this.pDew(T4);
    let lo = this.pBub(T4 - 15) * 0.7, hi = this.pDew(T4 + 2) * 1.2;
    for (let k = 0; k < 50; k++) {
      const m = (lo + hi) / 2;
      if (this.tEvapIn(m, h3) < T4) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  }
}

export const REFRIGERANTS = ["R410A", "R32", "R290", "R134a", "R407C", "R452B", "R454B", "R454C"];

/** Load all refrigerant tables. `source` is a URL (browser) or an already parsed object (tests). */
export async function loadRefrigerants(source = new URL("../data/refrigerants.json", import.meta.url)) {
  const data = typeof source === "object" && !(source instanceof URL) ? source : await (await fetch(source)).json();
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, new Thermo(k, v)]));
}
