/* Steady-state heat pump model for testing the diagnosis with simulated faults.
 *
 * A deliberately simple lumped model, built on the same property tables as the app (src/core/thermo.js):
 *   compressor   m = ηvol·V·ρ1, ηvol = 1 − c·(p2/p1 − 1), h2 = h1 + (h2s − h1)/ηis
 *   evaporator   Q = ε·C·(Tsource,in − Te,mean), ε = 1 − exp(−UA_tp/C); superheating uses part of the area
 *   condenser    Q = ε·C·(Tc,mean − Tsink,in); subcooled liquid and non-condensable gas take part of the area
 *   expansion    a TXV holds the superheat set point while its largest opening passes enough liquid,
 *                m_valve = K·√(Δp) · (flash gas penalty); past that the evaporator starves and SH rises
 *   charge       subcooling follows the charge (−: flash gas at the valve, +: liquid backs up in the condenser)
 * Te and Tc are solved from the two heat balances by nested bisection. The unit is sized at a design point
 * (dtw 6 K, brine ΔT 3 K, SH 5 K, SC 4 K, ηis 0.65), so a healthy unit looks like the textbook one there.
 *
 * The model reproduces the direction and rough size of each fault's signature, not any make's numbers.
 * It is a test tool: it must not be used to tune the rules to itself.
 */
import { ATM } from "../../src/core/thermo.js";
import { predictH2, APPROACH } from "../../src/core/cycle.js";

const fin = Number.isFinite;
const CP_W = 4.18, CP_BRINE = 3.8, CP_AIR = 1.006;
const RHO_LIQ = 1000; // only enters through the valve constant, which is sized at the design point

/** Unit types: design heat output (kW), source and sink, design temperature differences. */
export const TYPES = {
  MLP: { q: 8, src: "brine", sink: "water", dtSrc: 3, apprEvap: 4, dtSink: 6, apprCond: 3 },
  VILP: { q: 8, src: "air", sink: "water", dtSrc: 4, apprEvap: 5, dtSink: 6, apprCond: 3 },
  ILP: { q: 3.5, src: "air", sink: "air", dtSrc: 4, apprEvap: 5, dtSink: 18, apprCond: 6 },
  // exhaust air: room air at about 20 °C cools some 22 K in the evaporator (Shirani et al. 2021); the small air flow
  // (about 250 m³/h) limits the output to a couple of kilowatts. Moisture condensing on the coil is not modelled.
  PILP: { q: 2.5, src: "exhaust", sink: "water", dtSrc: 22, apprEvap: 5, dtSink: 6, apprCond: 3 },
};
/** Design point: source in and sink in, °C. */
export const DESIGN = { MLP: { src: 2, sink: 30 }, VILP: { src: 2, sink: 30 }, ILP: { src: 2, sink: 21 }, PILP: { src: 21, sink: 30 } };

/** Root of f on [lo, hi] by the Illinois (modified regula falsi) method. Without a sign change the end
 *  with the smaller residual is returned, so that a saturated limit (valve fully open etc.) still resolves. */
const solve = (f, lo, hi, tol = 1e-4, n = 60) => {
  let a = lo, b = hi, fa = f(a), fb = f(b), side = 0;
  if (!fin(fa) || !fin(fb)) return NaN;
  if (fa * fb > 0) return Math.abs(fa) < Math.abs(fb) ? a : b;
  for (let k = 0; k < n; k++) {
    const c = (a * fb - b * fa) / (fb - fa), fc = f(c);
    if (!fin(fc)) return NaN;
    if (Math.abs(b - a) < tol || fc === 0) return c;
    if (fc * fb > 0) { b = c; fb = fc; if (side === -1) fa /= 2; side = -1; }
    else { a = c; fa = fc; if (side === 1) fb /= 2; side = 1; }
  }
  return (a + b) / 2;
};

/** Default unit parameters; unit-to-unit variation is added by the scenario generator. */
export function unitParams(over = {}) {
  return { etaIs: 0.65, volC: 0.04, shSet: 5, sc0: 4, scPerCharge: 0.6, motorEff: 0.9, valveMargin: 1.5, ...over };
}

/**
 * Healthy reference of a unit, sized at its design point: displacement V, valve constant K, UA values and
 * flow capacities C. th: Thermo. type: "MLP" | "VILP" | "ILP".
 */
export function sizeUnit(th, type, params = unitParams()) {
  const T = TYPES[type], D = DESIGN[type];
  const Qc = T.q;
  const tcM = D.sink + T.dtSink + T.apprCond; // condensing (mean) temperature at design
  const p2 = th.pMid(tcM);
  // evaporating: mean two-phase temperature dtSrc + apprEvap below the source inlet
  // (for blends also low enough that the dew point plus the set superheat stays below the source inlet,
  //  as a counterflow evaporator needs: suction gas about at the brine inlet, forum S19 Thermia reference)
  const teM = D.src - T.dtSrc - T.apprEvap;
  const p1 = Math.min(th.pMid(teM), th.pDew(D.src - params.shSet - 1.5));
  const st = cycleAt(th, p1, p2, params.shSet, params.sc0, params);
  const m = Qc / (st.h2 - st.h3);
  const V = m / (st.etaVol * st.rho1);
  const Qe = m * (st.h1 - st.h4);
  const Csink = Qc / T.dtSink, Csrc = Qe / T.dtSrc;
  const ua = (Q, C, dT) => { const e = Q / (C * dT); return -C * Math.log(1 - Math.min(e, 0.98)); };
  const UAc = ua(Qc, Csink, tcM - D.sink) / (1 - areaSc(params.sc0));
  const UAe = ua(Qe, Csrc, D.src - st.t0M) / (1 - areaSh(params.shSet, D.src - st.t0M));
  const K = (params.valveMargin * m) / Math.sqrt(RHO_LIQ * (p2 - p1));
  return { th, type, params, V, K, UAc, UAe, Csink, Csrc, design: { p1, p2, m, Qc, Qe } };
}

const areaSc = (sc) => Math.min(0.6, Math.max(0, sc) * 0.012); // subcooling zone share of the condenser
const areaSh = (sh, dT) => Math.min(0.9, (0.6 * Math.max(0, sh)) / Math.max(dT, 1)); // superheat zone share

/** Vapour temperature at p and h, extrapolated linearly past the hottest table column. */
function tempAt(th, p, h) {
  const st = th.stateAt(p, h);
  if (st.ph === "vap" && fin(st.T)) return st.T;
  if (st.ph !== "vap") return th.tDew(p);
  const sh = th.d.sh, n = sh.length, td = th.tDew(p);
  const ha = th.hVap(p, td + sh[n - 2]), hb = th.hVap(p, td + sh[n - 1]);
  return td + sh[n - 1] + ((h - hb) * (sh[n - 1] - sh[n - 2])) / (hb - ha);
}

/** Refrigerant states for given pressures, superheat (or suction quality when sh < 0 = wet) and subcooling. */
function cycleAt(th, p1, p2, sh, sc, prm, x1 = 1) {
  const t0 = th.tDew(p1), tcB = th.tBub(p2);
  let h1, T1, rho1;
  if (x1 < 1) {
    const hl = th.hLiqP(p1), hv = th.hVapP(p1);
    h1 = hl + x1 * (hv - hl); T1 = th.stateAt(p1, h1).T; rho1 = th.dVap(p1, t0) / Math.max(x1, 0.5);
  } else {
    T1 = t0 + sh; h1 = th.hVap(p1, T1); rho1 = th.dVap(p1, T1);
  }
  // liquid: subcooled below the bubble point; negative subcooling = flash gas at the valve inlet
  const T3 = tcB - Math.max(sc, 0);
  const h3 = sc >= 0 ? th.hLiq(T3) : th.hLiq(tcB) + (-sc) * 1.5; // ~1.5 kJ/(kg K) of "missing" subcooling
  // compression from the dry part of the suction state
  const hStart = x1 < 1 ? th.hVap(p1, t0) : h1;
  // isentropic end (extrapolated past the table at high pressure ratios, as cycle.js predictH2 does)
  const h2s = hStart + (predictH2(th, p1, p2, x1 < 1 ? t0 : T1) - hStart) * APPROACH.etaIs;
  let h2 = hStart + (h2s - hStart) / prm.etaIs;
  if (x1 < 1) h2 -= th.hVap(p1, t0) - h1; // liquid in the suction gas evaporates in the compressor and cools it
  const pr = p2 / p1;
  const etaVol = Math.max(0.05, (1 - prm.volC * (pr - 1)) * (prm.volMult ?? 1));
  const T4 = th.tEvapIn(p1, h3);
  const t0M = (T4 + t0) / 2;
  return { p1, p2, t0, t0M, T1, h1, rho1, h2, T2: tempAt(th, p2, h2), T3, h3, h4: h3, T4, tcB, tcM: th.tMid(p2), etaVol, sc, sh };
}

/**
 * Operating point of a unit with faults. cond: { src, sink } inlet temperatures, °C. fault: { id, sev }
 * where sev is 1 (mild) … 3 (severe). Returns the refrigerant states and the true readings of every field.
 */
export function simulate(unit, cond, fault = { id: "healthy", sev: 0 }) {
  const { th, type } = unit;
  const prm = { ...unit.params };
  // compressor speed: an inverter unit runs at cond.hz (60 = design); the electronic valve follows the flow
  const spd = (cond.hz ?? 60) / 60;
  let UAc = unit.UAc, UAe = unit.UAe, Csink = unit.Csink, Csrc = unit.Csrc, K = unit.K * spd;
  let charge = 1, flood = false, pNc = 0, scExtra = 0, dpLiq = 0;
  const s = fault.sev;
  switch (fault.id) {
    case "undercharge": charge = 1 - [0, 0.08, 0.15, 0.25][s]; break;
    case "overcharge": charge = 1 + [0, 0.1, 0.2, 0.3][s]; break;
    case "txv_starved": K *= [1, 0.55, 0.4, 0.28][s]; break;
    case "txv_flood": flood = true; break;
    case "liquid_restriction": dpLiq = [0, 1.5, 3, 5][s]; scExtra = [0, 3, 5, 8][s]; break;
    case "compressor": prm.volMult = [1, 0.85, 0.72, 0.6][s]; prm.etaIs *= [1, 0.88, 0.78, 0.68][s]; break;
    case "condenser_fouling": UAc *= [1, 0.6, 0.42, 0.28][s]; break;
    case "heat_flow": Csink *= [1, 0.55, 0.35, 0.22][s]; break;
    case "brine_flow": Csrc *= [1, 0.55, 0.35, 0.22][s]; break; // brine pump, air fan or exhaust air filter
    case "evaporator_fouling": UAe *= [1, 0.6, 0.42, 0.28][s]; break; // frost, dirt
    case "noncondensable": pNc = [0, 1.2, 2.5, 4][s]; UAc *= [1, 0.85, 0.72, 0.6][s]; break;
  }
  const scCharge = prm.sc0 + prm.scPerCharge * (charge - 1) * 100 + scExtra;
  const shFlood = flood ? [0, 0.98, 0.95, 0.9][s] : 1; // suction quality when the valve floods

  const tSrc = cond.src, tSink = cond.sink;
  const eps = (UA, C) => 1 - Math.exp(-UA / C);
  const tLo = th.tRange[0] + 1, tHi = Math.min(th.tRange[1] - 2, th.tCrit - 5);

  // valve capacity at p1, p2 (flash gas at the valve inlet cuts the liquid flow sharply)
  const valveCap = (st) => {
    const dp = Math.max(0.1, st.p2 - dpLiq - st.p1);
    let sc = st.sc;
    if (dpLiq > 0) sc -= st.tcB - th.tBub(st.p2 - dpLiq); // pressure drop before the valve eats subcooling
    const x = sc < 0 ? (-sc * 1.5) / (th.hVapP(st.p2) - th.hLiqP(st.p2)) : 0;
    return K * Math.sqrt(RHO_LIQ * dp) / (1 + 20 * x);
  };
  // condensing pressure with non-condensable gas: total = saturation + gas partial pressure
  const pOfTc = (tc) => th.pMid(tc) + pNc;

  // evaporator side for a given Tc: returns state with the evaporator balanced
  const solveLow = (tc) => {
    const p2 = pOfTc(tc);
    const tcSat = tc;
    const sc = scCharge;
    const state = (te, sh, x1) => {
      const st = cycleAt(th, th.pDew(te), p2, sh, sc, prm, x1);
      st.tcSat = tcSat;
      st.m = st.etaVol * unit.V * spd * st.rho1;
      return st;
    };
    const evapRes = (st, sh) => {
      const Qref = st.m * (st.h1 - st.h4);
      const dT = tSrc - st.t0M;
      const Qhx = eps(UAe * (1 - areaSh(sh, dT)), Csrc) * Csrc * dT;
      return Qref - Qhx;
    };
    // 1) the valve holds the set superheat (or floods)
    // the superheated vapour cannot get warmer than the source entering the evaporator (counterflow), so the
    // valve cannot reach a set point above that: it opens and holds what it can
    const shAt = (t) => (flood ? 0 : Math.max(0.5, Math.min(prm.shSet, tSrc - 0.5 - t)));
    const te = solve((t) => evapRes(state(t, shAt(t), shFlood), shAt(t)), Math.max(tLo, tSrc - 45), tSrc - 0.3);
    const sh0 = shAt(te);
    let st = state(te, sh0, shFlood);
    if (flood || st.m <= valveCap(st)) return st;
    // 2) the valve is at its largest opening: the valve sets the mass flow, the suction pressure drops until
    //    the compressor takes no more, and the part of the evaporator the two-phase flow does not need
    //    superheats the vapour towards the source temperature (fixed-point iteration on the superheat)
    let sh = sh0;
    for (let k = 0; k < 8; k++) {
      const t = solve((x) => { const s2 = state(x, sh, 1); return s2.m - valveCap(s2); }, Math.max(tLo, tSrc - 70), tSrc - 0.3);
      st = state(t, sh, 1);
      const Qtp = st.m * (th.hVapP(st.p1) - st.h4), dT = tSrc - st.t0M;
      const e = Math.min(0.999, Qtp / (Csrc * dT));
      const f = Math.min(1, (-Csrc * Math.log(1 - e)) / UAe);
      const shNew = sh0 + Math.max(0, tSrc - 0.5 - st.t0 - sh0) * (1 - Math.exp(-3 * (1 - f)));
      if (Math.abs(shNew - sh) < 0.02) { sh = shNew; break; }
      sh = 0.5 * (sh + shNew);
    }
    st = state(st.t0, sh, 1);
    return st;
  };
  const condRes = (tc) => {
    const st = solveLow(tc);
    if (!st || !fin(st.m)) return NaN;
    const Qref = st.m * (st.h2 - st.h3);
    const flooded = areaSc(st.sc);
    const Qhx = eps(UAc * (1 - flooded), Csink) * Csink * (tc - tSink);
    return Qref - Qhx;
  };
  const tc = solve(condRes, tSink + 0.5, tHi, 45);
  const st = solveLow(tc);
  const Qc = st.m * (st.h2 - st.h3), Qe = st.m * (st.h1 - st.h4);
  const W = (st.m * (st.h2 - st.h1)) / prm.motorEff;
  const T = TYPES[type];
  const sinkOut = tSink + Qc / Csink, srcOut = tSrc - Qe / Csrc;
  const truth = {
    td: st.T2, imu: st.T1, neste: st.T3, hoyr: st.T4, lauh: tc,
    hp: st.p2, lp: st.p1, teho: W,
  };
  if (T.sink === "water") Object.assign(truth, { paluu: tSink, meno: sinkOut, virtaus: (Csink / CP_W) * 60 });
  else Object.assign(truth, { huone: tSink, puhallus: sinkOut });
  if (T.src === "brine") Object.assign(truth, { lin: tSrc, lout: srcOut });
  else if (T.src === "exhaust") Object.assign(truth, { poisto: tSrc, jate: srcOut });
  else Object.assign(truth, { ulko: tSrc, ulkoout: srcOut });
  if (type !== "MLP") truth.taaj = cond.hz ?? 60;
  const ok = fin(tc) && fin(st.T2) && fin(st.t0) && Qe > 0 && Qc > 0 && st.p2 > st.p1;
  return { ok, tc, te: st.t0, sh: st.sh, sc: st.sc, m: st.m, Qc, Qe, W, cop: Qc / W, truth, gauge: { hp: st.p2 - ATM, lp: st.p1 - ATM } };
}
