/* Refrigerant cycle from whatever measurements are available.
 *
 * Pressures are optional. When they are missing the evaporating and condensing temperatures are taken
 * from a two-phase tube temperature (accurate to about 1 K) or estimated from the water, brine or air
 * side with a typical approach (about 3 K uncertainty), as in research notes section 3.1
 * (Li & Braun virtual sensors; manufacturers' approach values).
 *
 * Inputs: m = { field: { v: number, src: "sensor" | "own" } } with temperatures in °C, pressures in bar
 * absolute, power in kW, flow in l/min. ctx = { type: "MLP" | "VILP" | "ILP" | "PILP", mode: "heat" | "dhw",
 * ds: "" | "ds" | "hot", comp: "" | "inv" | "onoff" } (ds: a desuperheater heats hot water from the hot gas before the condenser; "hot" is a
 * superheat pump such as Lämpöässä or Oilon, built for a hot discharge).
 * Every derived value carries an uncertainty u in K and the flag est when it rests on an estimate.
 */

/** Uncertainty of one temperature reading, K: a fixed sensor vs. an own surface measurement. */
export const READ_U = { sensor: 0.7, own: 1.0 };
/** Typical approaches, K, and their uncertainty (research notes 3.1). */
export const APPROACH = {
  // levylauhdutin: Tc (keskilämpötila) ≈ menovesi + 1…5 K. Käyntidata: Vitocal 300-G 2,3 K, Thermian
  // säätöpöytäkirja 2,7 K; valmistajien ja oppikirjojen "Grädigkeit" 2…5 K. Lähteet: tests/forum/approach-hx.md
  condSupply: 3, condSupplyU: 2,
  // liuoshöyrystin: Te (kastepiste) ≈ liuos ulos − 1…7 K. Käyntidata: Vitocal 300-G (EEV, R410A) 2,2 K, Thermia
  // (TXV, R407C) 7,6 K. Hajonta on suuri, joten ±3 K säilyy (approach-hx.md)
  evapBrine: 4, evapBrineU: 3,
  // ilmahöyrystin: Te ≈ ulkoilma − 10 K suunnittelunopeudella (60 Hz), kasvaa kierrosten mukana (airApproach).
  // Ilman taajuutta 5…15 K, taajuuden kanssa ±3 K. Lähteet: tests/forum/approach-air.md
  evapAir: 10, evapAirU: 5, evapAirHzU: 3,
  // on/off-kone käy aina täydellä teholla, jolle kennot ja virtaukset on mitoitettu: huoltoalan arvo 11…14 K
  // (ACHR News, HVAC School; M08 13,9 K). Lähteet: tests/forum/invertteri.md
  evapAirOnOff: 12, evapAirOnOffU: 3,
  // ILP sisäyksikkö lämmityksellä: Tc ≈ huoneilma + 20 K täydellä teholla (HVAC School 30–40 °F eli 17–22 K,
  // suomalaiset huoltoarvot sisäkenno 40–43 °C 20 °C:n huoneessa). Pienellä taajuudella ero pienenee samoin kuin
  // ulkokennolla (roomApproach). Puhallusilmasta arvio on tarkempi: Tc ≈ puhallus + 3…10 K (ilmalauhduttimen
  // "Grädigkeit" 5…10 K). Lähteet: tests/forum/approach-hx.md
  condRoom: 20, condRoomU: 5, condAir: 6, condAirU: 4,
  // poistoilmahöyrystin (PILP): lähde on huoneilma noin +20 °C. Kenttämittauksessa (Shirani ym. 2021) poistoilma
  // 18,5 °C ja jäteilma käynnin aikana −3,4 °C, eli ilma jäähtyy noin 22 K. Höyrystyminen jäteilmasta oletuksena
  // kuten lamellihöyrystimissä yleensä (3…9 K), poistoilmasta jäähtyminen + sama ero.
  evapExh: 6, evapExhU: 3, // Te ≈ jäteilma − 3…9 K
  evapExhIn: 27, evapExhInU: 5, // Te ≈ poistoilma − 22…32 K
  sh: 5, sc: 3, etaIs: 0.65,
};
/** Power factor assumed when the electric power comes from current and voltage (inverter compressors with an input
 *  filter 0.9–0.98, fixed speed motors 0.8–0.9), and the nominal voltages used when no voltage was measured. */
export const POWER_FACTOR = 0.9, NOMINAL_V = { 1: 230, 3: 400 };
/** Expected COP = factor × Carnot COP: supply–source temperatures 0.5, refrigerant temperatures 0.6 (as the HA card). */
export const COP_FACTOR = { fluid: 0.5, ref: 0.6 };
export const CP_WATER = 4.18; // kJ/(kg K), density taken as 1 kg/l
/** Brine (ethanol or glycol about 28 %): kJ/(kg K) and kg/l, within about 5 %. */
export const CP_BRINE = 3.9, RHO_BRINE = 0.97;

const fin = Number.isFinite;

/** Air evaporator approach (outdoor air − evaporating dew point), K, and its uncertainty. The fan's air flow
 *  barely follows the load, so the approach grows with the compressor speed: about 10 K at the design speed
 *  (60 Hz), 7 K at 30 Hz and 12 K at 90 Hz, ∝ √(hz/60) (Xu et al. 2026 tests at 30–90 Hz; Arotherm 5 K at low
 *  speed; US on/off units 11–14 K at full load). Without the speed: 10 ± 5 K. See tests/forum/approach-air.md. */
export function airApproach(hz, onoff = false) {
  if (onoff) return { a: APPROACH.evapAirOnOff, u: APPROACH.evapAirOnOffU };
  if (!fin(hz)) return { a: APPROACH.evapAir, u: APPROACH.evapAirU };
  return { a: APPROACH.evapAir * Math.sqrt(Math.min(120, Math.max(20, hz)) / 60), u: APPROACH.evapAirHzU };
}
/** ILP indoor coil when heating (condensing − room air), K: about 20 K at the design speed, scaled with the
 *  compressor speed like the outdoor coil (the indoor fan does not follow the load either). See approach-hx.md. */
export function roomApproach(hz) {
  if (!fin(hz)) return { a: APPROACH.condRoom, u: APPROACH.condRoomU };
  return { a: APPROACH.condRoom * Math.sqrt(Math.min(120, Math.max(20, hz)) / 60), u: APPROACH.condRoomU };
}
/** Compressor speed used for the expectations, Hz, or NaN. An on/off compressor has no speed to scale with: it
 *  always runs at the full load its coils and flows were sized for, so a frequency entered for it (50 Hz grid)
 *  is ignored. See tests/forum/invertteri.md. */
export const speedOf = (r, ctx = {}) => (ctx.comp === "onoff" || !r.has("taaj") ? NaN : r.v("taaj"));
const hyp = (...a) => Math.sqrt(a.reduce((s, x) => s + x * x, 0));

export function reader(m) {
  const has = (k) => !!m[k] && fin(m[k].v);
  const v = (k) => (has(k) ? m[k].v : NaN);
  const u = (k) => (has(k) ? READ_U[m[k].src] ?? 1 : NaN);
  return { has, v, u };
}

/** High side: condensing pressure p2 and how it was found. */
function highSide(th, r, ctx) {
  if (r.has("hp")) return { p: r.v("hp"), how: "hp", u: 0.5, est: false };
  if (r.has("lauh")) return { p: th.pMid(r.v("lauh")), how: "lauh", u: r.u("lauh"), est: false };
  if (r.has("meno")) return { p: th.pMid(r.v("meno") + APPROACH.condSupply), how: "meno", u: APPROACH.condSupplyU, est: true };
  if (ctx.type === "ILP") {
    // the air leaving the coil is closer to the condensing temperature than the room air entering it
    if (r.has("puhallus")) return { p: th.pMid(r.v("puhallus") + APPROACH.condAir), how: "puhallus", u: APPROACH.condAirU, a: APPROACH.condAir, est: true };
    if (r.has("huone")) { const ap = roomApproach(speedOf(r, ctx)); return { p: th.pMid(r.v("huone") + ap.a), how: "huone", u: ap.u, a: ap.a, est: true }; }
  }
  return null;
}

/** Low side: evaporating pressure p1. h3 is needed to turn an evaporator inlet temperature into a pressure. */
function lowSide(th, r, ctx, h3) {
  if (r.has("lp")) return { p: r.v("lp"), how: "lp", u: 0.5, est: false };
  if (r.has("hoyr")) return { p: th.pFromEvapIn(r.v("hoyr"), h3), how: "hoyr", u: r.u("hoyr"), est: false };
  if (ctx.type === "MLP" && r.has("lout")) return { p: th.pDew(r.v("lout") - APPROACH.evapBrine), how: "lout", u: APPROACH.evapBrineU, est: true };
  if (ctx.type === "PILP") {
    if (r.has("jate")) return { p: th.pDew(r.v("jate") - APPROACH.evapExh), how: "jate", u: APPROACH.evapExhU, est: true };
    if (r.has("poisto")) return { p: th.pDew(r.v("poisto") - APPROACH.evapExhIn), how: "poisto", u: APPROACH.evapExhInU, est: true };
    return null;
  }
  if (ctx.type !== "MLP" && r.has("ulko")) {
    const ap = airApproach(speedOf(r, ctx), ctx.comp === "onoff");
    return { p: th.pDew(r.v("ulko") - ap.a), how: "ulko", u: ap.u, a: ap.a, est: true };
  }
  return null;
}

/** Discharge enthalpy after compression with APPROACH.etaIs from (p1, T1) to p2. When the isentropic end
 *  lies beyond the superheat table (very high pressure ratio) it is extrapolated from the last two columns. */
export function predictH2(th, p1, p2, T1) {
  const h1 = th.hVap(p1, T1), s1 = th.sVap(p1, T1);
  if (!fin(h1) || !fin(s1)) return NaN;
  const iso = th.isentropicTo(p2, s1);
  let h2s = iso ? iso.h : NaN;
  if (!fin(h2s)) {
    const sh = th.d.sh, n = sh.length, td = th.tDew(p2);
    const sa = th.sVap(p2, td + sh[n - 2]), sb = th.sVap(p2, td + sh[n - 1]);
    const ha = th.hVap(p2, td + sh[n - 2]), hb = th.hVap(p2, td + sh[n - 1]);
    if (sb > sa) h2s = hb + ((hb - ha) * (s1 - sb)) / (sb - sa);
  }
  return fin(h2s) ? h1 + (h2s - h1) / APPROACH.etaIs : NaN;
}

/** Electric input, kW: a measured power (teho, e.g. from the HA card) as such, else from a clamp meter's current and
 *  the voltage: one phase P = U·I·cosφ, three phases P = √3·U·I·cosφ with the mean of the phase currents and the line
 *  voltage. cosφ is assumed, so this power is an estimate. Also the current unbalance of three phases,
 *  (max − min) / mean: a healthy three-phase compressor draws nearly equal currents. */
export function electricPower(m) {
  const r = reader(m);
  if (r.has("teho")) return { P: r.v("teho"), est: false, unb: NaN };
  const three = r.v("vaiheet") === 3 || ["virta2", "virta3"].some((k) => r.has(k));
  const I = three ? ["virta1", "virta2", "virta3"].filter((k) => r.has(k)).map((k) => r.v(k)) : r.has("virta") ? [r.v("virta")] : [];
  if (!I.length) return { P: NaN, est: true, unb: NaN };
  const mean = I.reduce((a, b) => a + b, 0) / I.length;
  const U = r.has("jannite") ? r.v("jannite") : NOMINAL_V[three ? 3 : 1];
  const P = ((three ? Math.sqrt(3) : 1) * U * mean * POWER_FACTOR) / 1000;
  const unb = three && I.length === 3 && mean > 0.5 ? (Math.max(...I) - Math.min(...I)) / mean : NaN;
  return { P, est: true, unb };
}

/** Temperature differences that need no refrigerant state: heating, brine and indoor air ΔT.
 *  Used by the cycle and on their own when the cycle cannot be placed. */
export function directFeatures(m, ctx = {}) {
  const r = reader(m), f = {}, u = {};
  // An inverter unit's output follows the compressor speed while the water, brine and air flows stay, so the
  // ΔTs are scaled to the design speed (60 Hz): a small ΔT at low speed is modulation, not a fault, and a
  // normal-looking ΔT at high speed is too little output. hz is kept for the explanation. Some units also
  // modulate their pumps (NIBE auto, iDM, Daikin target ΔT) and keep the ΔT near its setpoint instead, so half
  // of the correction is added to the uncertainty (tests/forum/invertteri.md). An on/off unit is not scaled.
  const hz0 = speedOf(r, ctx), hz = fin(hz0) ? Math.min(120, Math.max(20, hz0)) : NaN, scale = fin(hz) ? 60 / hz : 1;
  if (fin(hz)) f.hz = hz;
  for (const [k, a, b] of [["dtw", "meno", "paluu"], ["dtb", "lin", "lout"], ["dti", "puhallus", "huone"]]) {
    if (r.has(a) && r.has(b)) {
      const d = r.v(a) - r.v(b);
      f[k] = d * scale; u[k] = hyp(hyp(r.u(a), r.u(b)) * scale, 0.5 * Math.abs(d * scale - d));
    }
  }
  // the exhaust air evaporator cools its small air flow close to the evaporating temperature at any speed
  // (effectiveness about 0.8), so its ΔT barely follows the compressor speed and is not scaled
  if (r.has("poisto") && r.has("jate")) { f.dta = r.v("poisto") - r.v("jate"); u.dta = hyp(r.u("poisto"), r.u("jate")); }
  const e = electricPower(m);
  if (fin(e.unb)) { f.iUnb = e.unb * 100; u.iUnb = 3; } // per cent
  return { f, u };
}

/** Full analysis of the cycle. Returns null when neither side can be placed. */
export function analyseCycle(th, m, ctx) {
  const r = reader(m);
  const hi = highSide(th, r, ctx);
  if (!hi) return null;
  const p2 = hi.p, tc = th.tDew(p2), tcB = th.tBub(p2), tcM = (tc + tcB) / 2;
  const liqEst = !r.has("neste");
  const T3 = liqEst ? tcB - APPROACH.sc : r.v("neste");
  const h3 = th.hLiq(T3);
  const lo = lowSide(th, r, ctx, h3);
  if (!lo) return null;
  const p1 = lo.p, t0 = th.tDew(p1);
  const T4 = th.tEvapIn(p1, h3);
  const t0M = (T4 + t0) / 2; // a blend boils from T4 up to the dew point
  const sucEst = !r.has("imu");
  const T1 = sucEst ? t0 + APPROACH.sh : r.v("imu");
  const h1 = th.hVap(p1, T1), s1 = th.sVap(p1, T1);
  const h2pred = predictH2(th, p1, p2, T1);
  const T2pred = fin(h2pred) ? th.stateAt(p2, h2pred).T : NaN;
  // reference discharge superheat of a healthy cycle in these conditions (SH 5 K): the limits for the
  // discharge rules depend on the refrigerant (R32 runs some 25 K hotter than R407C, R290 cooler)
  const h2ref = predictH2(th, p1, p2, t0 + APPROACH.sh);
  const dshRef = fin(h2ref) ? th.stateAt(p2, h2ref).T - tc : NaN;
  const tdEst = !r.has("td");
  const T2 = tdEst ? T2pred : r.v("td");
  // without a reading and beyond the tables the discharge point stays at the dew line (drawn dashed)
  const h2 = tdEst ? (fin(h2pred) ? h2pred : th.hVapP(p2)) : th.hVap(p2, T2);

  const f = {}, u = {}, est = {};
  const put = (k, val, unc, e) => { if (fin(val)) { f[k] = val; u[k] = unc; est[k] = !!e; } };
  put("te", t0, lo.u, lo.est);
  put("tc", tcM, hi.u, hi.est);
  if (!sucEst) put("sh", T1 - t0, hyp(lo.u, r.u("imu")), lo.est);
  if (!liqEst) put("sc", tcB - T3, hyp(hi.u, r.u("neste")), hi.est);
  if (!tdEst) put("dsh", T2 - tc, hyp(hi.u, r.u("td")), hi.est);
  if (!tdEst && !sucEst && fin(T2pred)) put("tdRes", T2 - T2pred, hyp(hi.u, lo.u, r.u("td"), 4), hi.est || lo.est);
  const d = directFeatures(m, ctx);
  for (const k of Object.keys(d.f)) put(k, d.f[k], d.u[k], false);
  // approaches are only meaningful when the refrigerant side was measured, not estimated from the water
  if (!hi.est && r.has("meno")) put("apprCond", tcM - r.v("meno"), hyp(hi.u, r.u("meno")), false);
  if (!lo.est && ctx.type === "MLP" && r.has("lout")) put("apprEvap", r.v("lout") - t0, hyp(lo.u, r.u("lout")), false);
  if (!lo.est && (ctx.type === "VILP" || ctx.type === "ILP") && r.has("ulko")) put("apprAir", r.v("ulko") - t0, hyp(lo.u, r.u("ulko")), false);
  // exhaust air: the air leaving the evaporator against evaporating, and the room air entering it
  if (!lo.est && ctx.type === "PILP" && r.has("jate")) put("apprExh", r.v("jate") - t0, hyp(lo.u, r.u("jate")), false);
  if (!lo.est && ctx.type === "PILP" && r.has("poisto")) put("apprExhIn", r.v("poisto") - t0, hyp(lo.u, r.u("poisto")), false);
  // Desuperheater (tulistuksenpoisto): the hot gas td is the compressor discharge, tdj the gas leaving the
  // desuperheater. The refrigerant cannot cool below the condensing dew point (it starts to condense there) nor
  // below the water entering the desuperheater, so the share of the possible cooling it gets is
  // dsEff = (td − tdj) / (td − max(Tc, water in)). A clean counterflow plate desuperheater with its water flowing
  // takes most of it (SWEP: 85 → 45 °C); scale, magnetite or sludge, or a stopped water flow, leave the gas hot
  // (forum C28: Lämpöässä desuperheater blocked, top of the tank only follows the bottom).
  let dsShare = NaN;
  if (ctx.ds && !tdEst && r.has("tdj")) {
    const Tj = r.v("tdj"), win = r.has("tvi") ? r.v("tvi") : -Infinity, floor = Math.max(tc, win), span = T2 - floor;
    if (span > 5) put("dsEff", (T2 - Tj) / span, hyp(r.u("td"), r.u("tdj"), win > tc ? r.u("tvi") : hi.u) / span, hi.est && !(win > tc));
    // heat given in the desuperheater as a share of all heat (gas below the dew point: counted down to it only)
    const hj = Tj > tc ? th.hVap(p2, Tj) : th.hVapP(p2);
    if (fin(h2) && fin(hj) && h2 > h3) dsShare = Math.min(0.5, Math.max(0, (h2 - hj) / (h2 - h3)));
  }
  if (r.has("lin") && !sucEst) put("sucMinusBrine", T1 - r.v("lin"), hyp(r.u("imu"), r.u("lin")), false);
  put("pr", p2 / p1, 0, lo.est || hi.est);
  put("dshRef", dshRef, 0, lo.est || hi.est);
  // Carnot COP and the expected COP of the whole unit (shared with the HA card): between the heat sink outlet
  // (supply water, ILP supply air) and the heat source (brine in, outdoor air) measured heat pumps reach about
  // 40–60 %, typically half (Preisinger et al. 2025; Dott et al. 2018; OpenEnergyMonitor), so expected = 0.5 ×.
  // Without those temperatures the refrigerant's mean condensing and evaporating temperatures, whose Carnot COP is
  // lower by the heat exchangers' temperature differences, with 0.6.
  const tSnk = r.v(ctx.type === "ILP" ? "puhallus" : "meno");
  // exhaust air gives its heat while cooling some 22 K, so its Carnot source is the air leaving the evaporator
  const tSrc = ctx.type === "PILP" ? (r.has("jate") ? r.v("jate") : r.v("poisto") - 22) : r.v(ctx.type === "MLP" ? "lin" : "ulko");
  const fluid = fin(tSnk) && fin(tSrc) && tSnk - tSrc > 5 && ctx.mode !== "defrost";
  const [cHi, cLo] = fluid ? [tSnk, tSrc] : [tcM, t0M];
  const carnot = (cHi + 273.15) / (cHi - cLo);
  const copFac = fluid ? COP_FACTOR.fluid : COP_FACTOR.ref;
  put("carnot", carnot, 0, !fluid && (lo.est || hi.est));
  put("copExp", carnot * copFac, 0, !fluid && (lo.est || hi.est));
  if (fin(h2) && h2 > h1) put("copCycle", (h2 - h3) / (h2 - h1), 0, lo.est || hi.est || tdEst);
  const el = electricPower(m);
  put("pEl", el.P, 0, el.est);
  // with a desuperheater the heating circuit gets only the condenser's heat: the rest goes to hot water. Its share
  // comes from the hot gas before and after the desuperheater; without it the COP and the energy balance are left
  // out rather than shown too low (a healthy unit would look like a weak compressor)
  let qTot = NaN;
  if (fin(f.dtw) && r.has("virtaus")) {
    const q = (r.v("virtaus") / 60) * CP_WATER * (r.v("meno") - r.v("paluu")); // measured ΔT, not the speed-scaled one
    put("q", q, 0, false);
    qTot = !ctx.ds ? q : fin(dsShare) ? q / (1 - dsShare) : NaN;
    if (ctx.ds && fin(qTot)) put("qDs", qTot - q, 0, true);
    if (el.P > 0 && fin(qTot)) {
      put("cop", qTot / el.P, 0, el.est || !!ctx.ds);
      // COP against the expected one, on the scale of the supply–source Carnot COP (healthy about 0.4–0.6)
      put("eta", (qTot / el.P / (carnot * copFac)) * COP_FACTOR.fluid, 0, el.est || !!ctx.ds || (!fluid && (lo.est || hi.est)));
    }
  }

  // heat taken from the brine, and the energy balance condenser ≈ evaporator + electric power × 0.9
  // (research notes 4.2: compressor losses 5–10 %)
  if (fin(f.dtb) && r.has("lvirtaus")) {
    const qe = (r.v("lvirtaus") / 60) * RHO_BRINE * CP_BRINE * (r.v("lin") - r.v("lout"));
    put("qEvap", qe, 0, false);
    if (fin(qTot) && el.P > 0) put("ebal", (qTot - qe - 0.9 * el.P) / qTot, 0, el.est);
  }

  const pts = [
    { n: 1, h: h1, p: p1, T: T1, field: "imu", est: sucEst || lo.est },
    { n: 2, h: h2, p: p2, T: T2, field: "td", est: tdEst || hi.est },
    { n: 3, h: h3, p: p2, T: T3, field: "neste", est: liqEst || hi.est },
    { n: 4, h: h3, p: p1, T: T4, field: "hoyr", est: lo.est },
  ];
  const copBasis = { fluid, hi: cHi, lo: cLo, fac: copFac };
  return { th, p1, p2, t0, t0M, T4, tc, tcB, tcM, lo, hi, pts, f, u, est, T2pred, copBasis, dsShare };
}

/** Expected healthy cycle in the same conditions (approach values, SH 5 K, SC 3 K, compression 65 %).
 *  Drawn behind the measured cycle as a reference. */
export function expectedCycle(th, m, ctx) {
  const r = reader(m);
  let tcM;
  if (r.has("paluu")) tcM = r.v("paluu") + 7 + APPROACH.condSupply; // design heating ΔT about 7 K
  else if (r.has("meno")) tcM = r.v("meno") + APPROACH.condSupply;
  else if (r.has("huone")) tcM = r.v("huone") + roomApproach(speedOf(r, ctx)).a;
  let tE;
  if (ctx.type === "MLP" && r.has("lin")) tE = r.v("lin") - 3 - APPROACH.evapBrine;
  else if (ctx.type === "MLP" && r.has("lout")) tE = r.v("lout") - APPROACH.evapBrine;
  else if (ctx.type === "PILP" && r.has("jate")) tE = r.v("jate") - APPROACH.evapExh;
  else if (ctx.type === "PILP" && r.has("poisto")) tE = r.v("poisto") - APPROACH.evapExhIn;
  else if (ctx.type !== "PILP" && r.has("ulko")) tE = r.v("ulko") - airApproach(speedOf(r, ctx), ctx.comp === "onoff").a;
  if (!fin(tcM) || !fin(tE)) return null;
  const p2 = th.pMid(tcM), p1 = th.pDew(tE), t0 = th.tDew(p1);
  const T1 = t0 + APPROACH.sh, h1 = th.hVap(p1, T1), h2 = predictH2(th, p1, p2, T1);
  if (!fin(h2)) return null;
  const h3 = th.hLiq(th.tBub(p2) - APPROACH.sc);
  return [{ h: h1, p: p1 }, { h: h2, p: p2 }, { h: h3, p: p2 }, { h: h3, p: p1 }];
}
