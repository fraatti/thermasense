/* Real fault cases with a known root cause, for validating the diagnosis (see tests/forum/README.md).
 *
 * Sources: maalampofoorumi.fi cases C/V/A from the project's case collection (12.12.2026), two fresh
 * threads H01–H02 collected afterwards as a held-out set, and two lampopumput.info examples L1–L2.
 * The rules in src/core/diagnose.js were partly written from the C/V/A cases (forum rules S1–S21), so
 * results on set "dev" overstate accuracy. Set "holdout" was not used for any rule.
 *
 * Fields
 *   conf    V = fixed and confirmed, T = probable (expert judgement or partly confirmed), A = open
 *   set     dev | holdout | semi (lampopumput.info, read while the research notes were written) | ext (cases-ext.js)
 *   expect  CAUSES ids that count as a correct diagnosis. [] with scope "out": the cause has no class
 *   scope   in | partial (closest class only) | out (no class for it) | none (nothing to test with)
 *   facts   readings reported in the thread, before the fix, compressor running:
 *             absolute: meno paluu lin lout td imu neste hoyr (°C); lpg hpg (bar gauge)
 *             relative: dtw (meno − paluu), dtb (lin − lout), tdOverSupply (td − meno), sh, sc (K)
 *   qual    facts that were given in words only and turned into a representative number
 *   fill    anchors used by the "completed" mode instead of the defaults (with a reason in notes)
 *   sym     symptom-first walk: symptom id and the answer index per question node. A node that is not
 *           listed is answered "no measurement" (the UI's skip). Only observations reported before the
 *           fix are used, never the root cause itself.
 */
import { EXT_CASES, EXT_SENSOR_CASES, EXT_OPEN_CASES, PILP_CASES, PILP_OPEN_CASES } from "./cases-ext.js";
export { HEALTHY_CASES, EXT_EXCLUDED } from "./cases-ext.js";

const FORUM_CASES = [
  // ---------- forum cases with a confirmed (V) or probable (T) cause ----------
  { id: "C01", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["brine_flow"], scope: "in",
    cause: "keruupiirin nestevaje (paisuntasäiliö tyhjä)", facts: { dtb: 3.5 },
    sym: { id: "lp", a: { lp0: 1, lp1: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=12331.0" },
  { id: "C02", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["txv_starved", "liquid_restriction"], scope: "in",
    cause: "paisuntaventtiili jumissa (juotetta)", facts: { lpg: 1.0, sh: 20, sc: 5 },
    sym: { id: "lp", a: { lp0: 1, lp4: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=8559.0" },
  { id: "C03", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: [], scope: "out",
    cause: "levylämmönsiirrin puhki, vettä kylmäainepuolelle", facts: { lin: 6, lout: 5.9, td: 100 },
    sym: { id: "lp", a: { lp1: 2 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=10932.0" },
  { id: "C04", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["heat_flow"], scope: "in",
    cause: "latausventtiili rikki, ei kiertoa", facts: { meno: 60 },
    sym: { id: "hp", a: {} }, url: "https://www.maalampofoorumi.fi/index.php?topic=12307.0" },
  { id: "C05", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["heat_flow", "sensor"], scope: "in",
    cause: "ilma + paisunta-astia + hapettunut liitoskortti", facts: { td: -2300 },
    sym: { id: "hp", a: {} }, url: "https://www.maalampofoorumi.fi/index.php?topic=6999.0" },
  { id: "C07", set: "dev", conf: "T", ref: "R410A", type: "MLP", expect: ["undercharge"], scope: "in",
    cause: "kylmäainetta ~30 % liian vähän + liian kuuma menovesi", facts: { meno: 49.1, paluu: 45.9, lin: 4.3, lout: 1.6 },
    sym: { id: "hot", a: { hot3: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=13150.0" },
  { id: "C09", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["txv_starved"], scope: "in",
    cause: "paisuntaventtiili (öljyä kertynyt)", facts: { td: 40, dtb: 0.8 },
    sym: null, url: "https://www.maalampofoorumi.fi/index.php?topic=11793.0" },
  { id: "C10", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["compressor"], scope: "in",
    cause: "väljä kompressori", facts: { td: 132 },
    sym: { id: "hot", a: { hot1: 0 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=12803.0" },
  { id: "C11", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["compressor"], scope: "in",
    cause: "kulunut kompressori", facts: {}, notes: "kuumakaasu 'liian korkea' ilman lukua, vaihevirrat korkeat",
    sym: { id: "hot", a: {} }, url: "https://www.maalampofoorumi.fi/index.php?topic=5107.0" },
  { id: "C12", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["heat_flow", "txv_starved", "sensor"], scope: "partial",
    cause: "vaihtoventtiili välissä + paisari + väärä paluuanturi", facts: { meno: 45, paluu: 43, lin: 4, lout: 7 },
    sym: { id: "hp", a: { hp1: 2 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=5107.0" },
  { id: "C13", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["heat_flow"], scope: "in",
    cause: "menon lisäsihti tukossa", facts: { tdOverSupply: 50, dtw: 12 }, qual: ["dtw"],
    sym: { id: "hot", a: { hot3: 0 } }, url: "sam68, ketju 6222" },
  { id: "C14", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["heat_flow"], scope: "in",
    cause: "punosletkut tukossa (magnetiitti)", facts: {},
    sym: { id: "hp", a: {} }, url: "https://www.maalampofoorumi.fi/index.php?topic=9807.0" },
  { id: "C15", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["pressure_switch"], scope: "in",
    cause: "käyttöpressostaatti viallinen", facts: { dtw: 7.5 },
    sym: { id: "hp", a: { hp1: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=9807.0" },
  { id: "C17", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["undercharge"], scope: "in",
    cause: "levarin kylmäainevuoto (sam68)", facts: { lout: -6, dtb: 4 },
    sym: { id: "lp", a: { lp0: 2, lp1: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=9791.0" },
  { id: "C18", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["undercharge"], scope: "in",
    cause: "vuoto huoltonipasta (1,0/1,2 kg)", facts: {},
    sym: { id: "lp", a: {} }, url: "sam68, ketju 10352" },
  { id: "C19", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["brine_flow"], scope: "in",
    cause: "keruupumpun nopeussäädin pätkii", facts: {},
    sym: { id: "lp", a: { lp0: 1 } }, url: "sam68, ketju 7768" },
  { id: "C20", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["pressure_switch"], scope: "in",
    cause: "LP-pressostaatti", facts: { dtb: 3 },
    sym: { id: "lp", a: { lp0: 2, lp1: 1 } }, url: "sam68, ketju 7768" },
  { id: "C21", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["compressor", "controls"], scope: "partial",
    cause: "pehmokäynnistin", facts: {},
    sym: { id: "lp", a: {} }, url: "sam68, ketju 7768" },
  { id: "C23", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["txv_starved", "undercharge"], scope: "in",
    cause: "paisuntaventtiili (+ vaje)", facts: { td: 120 },
    sym: { id: "hot", a: { hot1: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=9431.0" },
  { id: "C24", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["undercharge"], scope: "in",
    cause: "vuoto huoltonipan suojahatun alta", facts: { lpg: 0.9 },
    sym: { id: "lp", a: { lp0: 1 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=11851.0" },
  { id: "C26", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["compressor"], scope: "in",
    cause: "kompressori rikki", facts: { td: 120 }, qual: ["td"],
    sym: { id: "hot", a: { hot1: 1 } }, url: "sam68, ketju 5174" },
  { id: "C27", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["txv_starved"], scope: "in",
    cause: "paisuntaventtiili (kerrostumaa)", facts: { td: 47 },
    sym: null, url: "https://www.maalampofoorumi.fi/index.php?topic=11656.0" },
  { id: "C28", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["heat_flow"], scope: "none",
    cause: "tulistin tukossa", facts: {}, sym: null, url: "https://www.maalampofoorumi.fi/index.php?topic=4667.0" },
  { id: "C22", set: "dev", conf: "V", ref: "R407C", type: "MLP", expect: ["compressor"], scope: "none",
    cause: "vaihtoventtiili + moottori", facts: {}, sym: null, url: "sam68, ketju 6746" },
  { id: "C31", set: "dev", conf: "T", ref: "R407C", type: "MLP", expect: ["undercharge"], scope: "none",
    cause: "kylmäainevuoto juotoksesta", facts: {}, sym: null, url: "https://www.maalampofoorumi.fi/index.php?topic=8118.0" },
  { id: "V02", set: "dev", conf: "T", ref: "R410A", type: "MLP", expect: ["controls"], scope: "none",
    cause: "EEV-säätimen kondensaattorit", facts: {}, sym: null, url: "https://www.maalampofoorumi.fi/index.php?topic=13081.0" },
  { id: "V07", set: "dev", conf: "T", ref: "R410A", type: "MLP", expect: ["brine_flow"], scope: "in",
    cause: "liuossihti tukossa", facts: { dtb: 13 },
    sym: { id: "lp", a: { lp1: 0 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=5234.0" },
  { id: "V08", set: "dev", conf: "T", ref: "R410A", type: "MLP", expect: ["undercharge"], scope: "in",
    cause: "kylmäaine loppu", facts: {},
    sym: { id: "hot", a: {} }, url: "https://www.maalampofoorumi.fi/index.php?topic=6598.0" },

  // ---------- held-out: threads read after the engine was written ----------
  { id: "H01", set: "holdout", conf: "T", ref: "R407C", type: "MLP", expect: ["brine_flow"], scope: "in",
    cause: "keruun virtaus 800 l/h (vaatimus ~1900): kuristus putkistossa", facts: { lin: 3.2, lout: -7.2 },
    sym: { id: "lp", a: { lp1: 0, lp2: 0 } }, url: "https://www.maalampofoorumi.fi/index.php?topic=13342.0" },
  { id: "H02", set: "holdout", conf: "T", ref: "R407C", type: "MLP", expect: ["sensor"], scope: "in",
    cause: "keruuanturi näyttää väärin (IR-mittaus 2–4 K vs. näyttö 23,2 K)", facts: { dtb: 23.2 },
    sym: null, url: "https://www.maalampofoorumi.fi/index.php?topic=12970.0" },
  { id: "L1", set: "semi", conf: "V", ref: "R410A", type: "MLP", expect: ["txv_starved"], scope: "in",
    cause: "paisuntaventtiili jumissa (lampopumput.info)", facts: { lpg: 3.8, hpg: 21.4, td: 122 }, qual: ["td"],
    notes: "kone katkaisi yli 40 °C vedellä; menoveden arvoa mittaushetkellä ei kerrottu",
    sym: { id: "hot", a: { hot1: 1 } }, url: "lampopumput.info (vianmääritysmuistio, R410A Copeland)" },
  { id: "L2", set: "semi", conf: "T", ref: "R407C", type: "MLP", expect: ["txv_flood"], scope: "in",
    cause: "paisuntaventtiili liian auki, nestettä kompuralle (lampopumput.info)", facts: { td: 38, sh: 0 },
    fill: { meno: 30 }, notes: "meno ei tiedossa; kuumakaasu oli normaalisti 57, joten meno ≤ 30 oletettu",
    sym: { id: "cop", a: { cop2: 2 } }, url: "lampopumput.info (vianmääritysmuistio)" },
];
/** All scored cases: the forum cases above and the external held-out set of cases-ext.js (set "ext"). */
export const CASES = [...FORUM_CASES, ...EXT_CASES, ...PILP_CASES];

/** Sensor and reading faults: the plausibility check should flag them (A04 is a control: real reading). */
const FORUM_SENSOR_CASES = [
  { id: "A01", ref: "R407C", facts: { td: 41.6 }, fault: true, note: "kuumakaasuanturi rikki, kompura käy" },
  { id: "A02", ref: "R407C", facts: { td: -12 }, fault: true },
  { id: "A03", ref: "R407C", facts: { td: 39 }, fault: true, note: "lukema 39–84 hyppii; alin arvo" },
  { id: "A04", ref: "R407C", facts: { td: 47 }, fault: false, note: "referenssianturi vahvisti: lukema oikea (paisari)" },
  { id: "A05", ref: "R407C", facts: { lin: 19, lout: 5 }, fault: true, note: "ei reagoi käyntiin" },
  { id: "A06", ref: "R407C", facts: { lin: 79 }, fault: true },
  { id: "A07", ref: "R407C", facts: { lin: -60, lout: -60 }, fault: true, note: "useampi anturi, kortti" },
  { id: "A08", ref: "R407C", facts: { td: -2300 }, fault: true },
  { id: "A09", ref: "R407C", facts: { lin: 2.0, lout: 6.3 }, fault: true, note: "anturit ristissä" },
  { id: "A10", ref: "R407C", facts: { meno: 50, paluu: 15 }, fault: true, note: "paluuanturi, putki käsin lämmin" },
  { id: "A12", ref: "R410A", facts: { meno: 35, hpg: 11 }, fault: true, synthetic: true, note: "HP-anturi näyttää liian matalaa; lukema ei tiedossa, 11 bar oletettu" },
  { id: "A14", ref: "R410A", facts: { dtb: 2 }, fault: true, note: "laskennallinen keruu-ΔT aina tasan 2 (todellinen 7,2)" },
  { id: "A15", ref: "R410A", facts: { meno: 35, paluu: 37 }, fault: true, synthetic: true, note: "paluu > meno; luvut oletettu" },
  { id: "H02", ref: "R407C", facts: { dtb: 23.2 }, fault: true, note: "held-out: IR 2–4 K, näyttö 23,2 K" },
];
export const SENSOR_CASES = [...FORUM_SENSOR_CASES, ...EXT_SENSOR_CASES];

/** Open cases (no confirmed cause): run for information only, never scored. */
const FORUM_OPEN_CASES = [
  { id: "C08", ref: "R407C", type: "MLP", facts: { td: 108, dtb: 3 }, cause: "avoin: vaje / paisari / punosletkut" },
  { id: "C16", ref: "R407C", type: "MLP", facts: { meno: 70, td: 92, dtw: 23 }, cause: "avoin: tukos + ilma" },
  { id: "C25", ref: "R407C", type: "MLP", facts: { td: 120 }, cause: "avoin: kompura lopussa / vuoto" },
  { id: "C29", ref: "R410A", type: "MLP", facts: { lpg: 4.1 }, cause: "avoin: paisari?" },
  { id: "C32", ref: "R407C", type: "MLP", facts: { meno: 38, paluu: 35, lin: -1, lout: -3, td: 78 }, cause: "avoin: lyhyt kaivo vai kulunut kompura" },
  { id: "V03", ref: "R407C", type: "MLP", facts: { lin: 1.1, lout: -0.5, hoyr: -5, imu: 5, td: 90 }, cause: "avoin: syöttö pieni vai normaali kuura" },
  { id: "V04", ref: "R410A", type: "MLP", facts: { meno: 50, paluu: 41 }, cause: "avoin: EEV ääriasennossa?" },
  { id: "V05", ref: "R407C", type: "MLP", facts: { lin: 3.4, lout: -1.5, imu: 1.6 }, cause: "avoin: nollatulistus" },
];
export const OPEN_CASES = [...FORUM_OPEN_CASES, ...EXT_OPEN_CASES, ...PILP_OPEN_CASES];
