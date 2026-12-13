/* External held-out cases (set "ext"), collected 12.12.2026 by other threads of the project after the
 * rules were written. None of them was read while writing src/core/diagnose.js or src/data/symptoms.js.
 *
 * Sources (copies in the project files, vikatapaukset/):
 *   L..  lampopumput-info-vikatapaukset.json  (lampopumput.info, Finnish)
 *   M..  muut-vikatapaukset.json              (English, Swedish, Norwegian and German forums)
 * Only cases with a confirmed (V) or probable (T) cause are scored. Open (A) cases are run for comparison
 * only (EXT_OPEN_CASES). Gauge pressures in the sources are bar(g).
 *
 * Field conventions are those of cases.js, plus:
 *   refAssumed  the thread does not name the refrigerant; a typical one for the model and age is used
 *   facts.te / facts.tc  evaporating / condensing temperature read from a gauge scale (°C); the harness
 *               turns them into lp / hp with the dew / bubble curve
 *   facts.teho  electric power in kW, facts.taaj compressor frequency in Hz, facts.virtaus l/min
 *
 * Mapping choices that are judgement, not data, are written in notes. Exclusions with reasons: EXT_EXCLUDED.
 */
export const EXT_CASES = [
  // ---------- lampopumput.info ----------
  { id: "L06", set: "ext", conf: "T", ref: "R407C", refAssumed: true, type: "MLP", expect: ["heat_flow"], scope: "in",
    cause: "lämmönjaon virtaus pieni (patteripumppu 90 %), HP-vahti laukesi",
    facts: { td: 110, meno: 63.9, paluu: 57.0, lin: 4.5, lout: 2.7 },
    sym: { id: "hp", a: { hp0: 1, hp1: 1 } }, notes: "IVT Greenline HE E9; HP kuittautui, ΔT 6,9 K",
    url: "lampopumput-info-vikatapaukset.json L06" },
  { id: "L15", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "ILP", expect: ["undercharge"], scope: "in",
    cause: "kylmäainevajaus (820 g / 930 g)", facts: { ulko: 0, puhallus: 41, huone: 25, teho: 0.865 },
    sym: null, notes: "Panasonic NE7; huone = puhallus − ilmoitettu lämmönnousu 16 K; oire (jääpanta kennon alaosassa) ei ole oirepuussa",
    url: "lampopumput-info-vikatapaukset.json L15" },
  { id: "L24", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "VILP", expect: ["settings"], scope: "partial",
    cause: "DIP-kytkimet väärin (sulatus) ja puutteellinen pakkassuojaus", facts: { meno: 25, ulko: 6 },
    sym: { id: "heat", a: { ht1: 1, ht3: 1 } }, notes: "Mitsubishi PUHZ-RP60; meno 25 vs. asetus 34",
    url: "lampopumput-info-vikatapaukset.json L24" },
  { id: "L26", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "VILP", expect: ["undercharge"], scope: "in",
    cause: "kylmäaine vuotanut ulkoyksiköstä", facts: { ulko: -8, meno: 29, td: 99, virtaus: 21, taaj: 110 }, qual: ["td", "taaj"],
    sym: { id: "heat", a: { ht1: 1, ht3: 1, cop2: 0 } },
    notes: "Mitsubishi PUHZ-SW75; kuumakaasu 65–99 ja taajuus 65–110 Hz: suuremmat arvot oletettu samaan hetkeen; meno ei nouse yli 29 (asetus 45)",
    url: "lampopumput-info-vikatapaukset.json L26" },
  { id: "L36", set: "ext", conf: "V", ref: "R290", type: "PILP", expect: ["compressor"], scope: "in",
    cause: "kompressori kulunut (kuumakaasu 126 °C, ylipainepressostaatti laukesi)", facts: { td: 126 },
    sym: { id: "hot", a: { hot1: 0 } }, notes: "Nibe Fighter 410P (PILP, R290); ennen PILP-tyyppiä käsiteltiin ilma-vesipumppuna",
    url: "lampopumput-info-vikatapaukset.json L36" },
  { id: "L45", set: "ext", conf: "V", ref: "R290", type: "MLP", expect: ["overcharge"], scope: "in",
    cause: "kylmäaineen ylitäyttö (lisäksi TEV jumissa)", facts: { meno: 37, paluu: 30, imu: 7, lin: 7 },
    sym: { id: "hp", a: { hp0: 1, hp1: 1 } },
    notes: "R22 → R290 konvertoitu; paluu 30 = kosketusmittari (IR näytti 22, ks. anturitapaus LA08); imu ja liuos sisään molemmat 7",
    url: "lampopumput-info-vikatapaukset.json L45" },
  { id: "L48", set: "ext", conf: "V", ref: "R32", type: "VILP", expect: ["condenser_fouling", "heat_flow"], scope: "partial",
    cause: "25 % etanoli kierukoissa heikensi lämmönsiirtoa, HP käyttövettä tehtäessä", facts: { meno: 60, dtw: 3.5, taaj: 50 },
    sym: { id: "hp", a: { hp0: 1, hp1: 2 } }, notes: "Ultimate 6 kW; lauhdutinpuolen lämmönsiirto, lähin luokka condenser_fouling",
    url: "lampopumput-info-vikatapaukset.json L48" },
  { id: "L63", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "ILP", expect: ["undercharge"], scope: "in",
    cause: "kylmäainevajaus, vuoto kaasuputken liitoksessa", facts: { ulko: -4, puhallus: 40, teho: 1.2 },
    sym: null, notes: "puhallus korjauksen jälkeen 52; huonelämpöä ei kerrottu", url: "lampopumput-info-vikatapaukset.json L63" },

  // ---------- other languages ----------
  { id: "M06", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "ILP", expect: ["txv_flood"], scope: "partial",
    cause: "takaiskuventtiili jumissa auki: neste ohittaa kuristimen, nestettä kompressorille", facts: {},
    sym: { id: "heat", a: { ht1: 1, ht3: 1, cop2: 2 } }, notes: "vanha R22-kone; kuumakaasuputki viileä → cop2 'alle 20 K'",
    url: "muut-vikatapaukset.json M06" },
  // M07 is not held-out any more: its manufacturer table value is one of the sources of the air evaporator approach
  // (approach-air.md) and the four-way valve note of the compressor fingerprint (set "seen", 13.12.2026)
  { id: "M07", set: "seen", conf: "V", ref: "R410A", type: "ILP", expect: ["compressor"], scope: "partial",
    cause: "nelitieventtiili vuotaa läpi (kuumaa kaasua imulinjaan)", facts: { ulko: -2.2, lpg: 4.27, hpg: 18.96, imu: 10 },
    sym: { id: "heat", a: { ht1: 1, ht3: 1, cop2: 0 } },
    notes: "nelitieventtiilille ei ole luokkaa; sisävuodon kuvio (LP korkea, HP matala) on kompressorin; imu = kompressorin imu (venttiilin jälkeen)",
    url: "muut-vikatapaukset.json M07" },
  { id: "M12", set: "ext", conf: "V", ref: "R32", type: "VILP", expect: ["undercharge"], scope: "in",
    cause: "vajaus 30 % (punnittu)", facts: {}, sym: { id: "lp", a: { lp0: 2 } },
    notes: "Nibe F2050-6; LP-häly sulatuksessa, sulattaa 35 min välein", url: "muut-vikatapaukset.json M12" },
  { id: "M14", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "VILP", expect: ["undercharge"], scope: "in",
    cause: "vajaus 67 %", facts: { meno: 40, paluu: 35 }, sym: { id: "cop", a: { cop1: 1 } },
    notes: "Daikin 9 kW; COP 2,6 → 3,5 täytön jälkeen, ei vikakoodeja", url: "muut-vikatapaukset.json M14" },
  { id: "M15", set: "ext", conf: "V", ref: "R410A", type: "ILP", expect: ["undercharge"], scope: "in",
    cause: "vajaus (alle 1,8 / 3,4 kg)", facts: { ulko: 4.4, te: -28.9, tc: 26.7 },
    sym: { id: "heat", a: { ht1: 1, ht3: 1 } }, notes: "Daikin SkyAir; tc = sisäkennon lämpötila (normaali 40–43)",
    url: "muut-vikatapaukset.json M15" },
  { id: "M16", set: "ext", conf: "V", ref: "R410A", refAssumed: true, type: "VILP", expect: ["undercharge"], scope: "in",
    cause: "vajaus 85 %", facts: {}, sym: { id: "heat", a: { ht1: 1, ht3: 1 } },
    notes: "Elco Aerotop T10; käyttövesi ei lämpene", url: "muut-vikatapaukset.json M16" },
  { id: "M19", set: "ext", conf: "V", ref: "R407C", refAssumed: true, type: "MLP", expect: ["txv_starved", "liquid_restriction"], scope: "in",
    cause: "tukos kylmäpiirissä, paisuntaventtiili jumissa", facts: {}, sym: { id: "lp", a: { lp0: 2 } },
    notes: "Nibe Fighter 1110; LP kun lämmöntarve pieni; keruupuoli tarkistettu kunnossa, mutta ΔT:tä ei kerrottu",
    url: "muut-vikatapaukset.json M19" },
  { id: "M20", set: "ext", conf: "T", ref: "R407C", refAssumed: true, type: "MLP", expect: ["pressure_switch"], scope: "in",
    cause: "LP-pressostaatti tarttui", facts: { dtb: 3.5 }, sym: { id: "lp", a: { lp0: 2, lp1: 1 } },
    notes: "IVT Greenline C7; keruu-ΔT 3–4", url: "muut-vikatapaukset.json M20" },
  { id: "M21", set: "ext", conf: "T", ref: "R410A", refAssumed: true, type: "VILP", expect: ["heat_flow"], scope: "in",
    cause: "sisä- ja ulkoyksikön välisen piirin sihti tukossa", facts: { meno: 28.1, paluu: 32.1 },
    sym: { id: "hp", a: { hp0: 1 } }, notes: "IVT AW 290; meno < paluu (ks. anturitapaus MA02), ΔT-kysymykseen ei vastattu",
    url: "muut-vikatapaukset.json M21" },
  { id: "M25", set: "ext", conf: "T", ref: "R410A", refAssumed: true, type: "MLP", expect: ["controls", "txv_starved"], scope: "partial",
    cause: "EEV reagoi liian hitaasti kompressorin kiihdytykseen", facts: { sh: 5 }, sym: { id: "lp", a: { lp0: 2, lp1: 1 } },
    notes: "Hoval UltraSource; LP vain käynnistyksessä, käynnissä SH 5", url: "muut-vikatapaukset.json M25" },
  { id: "M26", set: "ext", conf: "T", ref: "R134a", type: "MLP", expect: ["liquid_restriction"], scope: "in",
    cause: "nesteputken magneettiventtiilin kela rikki", facts: {}, sym: { id: "lp", a: {} },
    notes: "Aerosmart XLS; näkölasi tyhjä käynnissä; liuoslämmöt 12–17 ilman tietoa kumpi on kumpi", url: "muut-vikatapaukset.json M26" },
  { id: "M27", set: "ext", conf: "T", ref: "R407C", type: "MLP", expect: ["liquid_restriction", "brine_flow"], scope: "in",
    cause: "jumittava magneettiventtiili + likainen venttiili keruupiirissä", facts: { te: -4.7 },
    sym: { id: "heat", a: { ht1: 1, ht3: 1 } }, notes: "Hoval (2006); menovesi alempi, keruuputket jäässä",
    url: "muut-vikatapaukset.json M27" },
  { id: "M28", set: "ext", conf: "T", ref: "R410A", refAssumed: true, type: "VILP", expect: ["sensor"], scope: "in",
    cause: "höyrystimen kylmäaineanturi T11 viallinen", facts: { hoyr: 30.4, ulko: 3.3 }, sym: null,
    notes: "IVT Optima 600 (ks. anturitapaus MA01)", url: "muut-vikatapaukset.json M28" },
];

/** Healthy units: the diagnosis should not name a fault (false-alarm check). */
export const HEALTHY_CASES = [
  { id: "L66", ref: "R410A", type: "ILP", facts: { ulko: 2.4, huone: 24.3, puhallus: 49.8, teho: 1.4 }, note: "kennon yläreuna sula, muuten normaali" },
  { id: "L67", ref: "R410A", type: "ILP", facts: { ulko: -8, huone: 14, teho: 0.75 }, note: "kapasiteettiraja, ei vikaa" },
];

/** Sensor and reading faults from the same sources. */
export const EXT_SENSOR_CASES = [
  { id: "LA01", ref: "R407C", type: "MLP", facts: { ulko: 23 }, fault: true, note: "ulkoanturi 23 kun todellinen 2 (hapettunut liitos); yksittäisestä lukemasta ei pääteltävissä ilman kontekstia" },
  { id: "LA03", ref: "R410A", type: "VILP", facts: { ulko: 45 }, fault: true, note: "ulkoilma-anturi 45 (vettä jakorasiassa)" },
  { id: "LA05", ref: "R410A", type: "VILP", facts: { td: 8889 }, fault: true, note: "kuumakaasu 8889 (jatkettu johto)" },
  { id: "LA06", ref: "R410A", type: "VILP", facts: { imu: -63, hoyr: -63, ulko: -53 }, fault: true, note: "ulkoyksikkö virrattomana" },
  { id: "LA08", ref: "R290", type: "MLP", facts: { meno: 37, paluu: 22 }, fault: true, note: "IR-mittari kuparin pinnalta 22, kosketus 30 (sama kone kuin L45)" },
  { id: "MA01", ref: "R410A", type: "VILP", facts: { hoyr: 30.4, ulko: 3.3 }, fault: true, note: "höyrystimen kylmäaine 27 K ilmaa lämpimämpi" },
  { id: "MA02", ref: "R410A", type: "VILP", facts: { meno: 28.1, paluu: 32.1 }, fault: true, note: "meno < paluu lämmityksellä" },
];

/** Open cases (no confirmed cause): compared only, never scored. */
export const EXT_OPEN_CASES = [
  { id: "L03", ref: "R410A", type: "VILP", facts: { ulko: 2, td: 46, meno: 32, paluu: 25 }, cause: "avoin: kompressorin suoja tai EEV" },
  { id: "L07", ref: "R410A", type: "VILP", facts: { ulko: -3, td: 114 }, cause: "avoin: sulatus / vajaus" },
  { id: "L12", ref: "R410A", type: "ILP", facts: { huone: 33, puhallus: 44, teho: 1.3 }, cause: "avoin: vajaus tai EEV" },
  { id: "L14", ref: "R410A", type: "VILP", facts: { ulko: -30, meno: 23, paluu: 20, virtaus: 15 }, cause: "avoin: jäätymissuoja kovalla pakkasella" },
  { id: "L25", ref: "R410A", type: "VILP", facts: { ulko: -20, td: 115, taaj: 118 }, cause: "avoin: kuumakaasu täysillä pakkasella" },
  { id: "L40", ref: "R32", type: "VILP", facts: { ulko: -1, td: 99, meno: 35, dtw: 4 }, cause: "avoin: täyttö tarkistettu oikeaksi, epäily ohjelmisto" },
  { id: "L47", ref: "R407C", type: "MLP", facts: { td: 38, lin: 0, lout: -3, meno: 29, paluu: 25 }, cause: "avoin: paisari / nestettä kompressorille" },
  { id: "L53", ref: "R410A", type: "VILP", facts: { virtaus: 5, taaj: 40 }, cause: "avoin: virtausrajoitus" },
  { id: "L58", ref: "R410A", type: "ILP", facts: { ulko: 0, huone: 19, puhallus: 39, teho: 1.75 }, cause: "avoin: vajaus (ei lisätäyttöä pitkille putkille)" },
  { id: "L65", ref: "R410A", type: "ILP", facts: { ulko: 9, puhallus: 50, teho: 0.95 }, cause: "avoin: kompressorin kuluminen tai vajaus" },
  { id: "M17", ref: "R32", type: "VILP", facts: { ulko: 19.5, meno: 47, td: 98, hpg: 21, virtaus: 10.9, teho: 0.9 }, cause: "avoin: epäilty vajaus (ristiriitainen kuvio)" },
  { id: "M18", ref: "R410A", type: "MLP", facts: { hpg: 20.7, td: 118, sh: 16 }, cause: "avoin: suorahöyrystys, epäilty vajaus" },
  { id: "M22", ref: "R410A", type: "VILP", facts: { meno: 43, paluu: 30 }, cause: "avoin: epäilty pieni virtaus" },
  { id: "M23", ref: "R407C", type: "MLP", facts: { meno: 48, paluu: 31 }, cause: "avoin: käyrän lasku poisti HP-hälyt" },
  { id: "M24", ref: "R407C", type: "MLP", facts: { dtb: 4 }, cause: "avoin: epäilty lämmityspuolen virtaus" },
];

/* Exhaust air heat pumps (set "pilp"). These lampopumput.info cases were read while the exhaust air type was written
 * (12.12.2026), so they are not held out: they show that the type works, not how well it generalises. */
export const PILP_CASES = [
  { id: "L04", set: "pilp", conf: "V", ref: "R134a", refAssumed: true, type: "PILP", expect: ["brine_flow"], scope: "in",
    cause: "poistoilmapuhaltimen laakeri rikki, ilmavirta höyrystimen läpi puuttui", facts: { meno: 28.7, poisto: 18.2, hoyr: -21.7 },
    sym: { id: "ice", a: { pf2: 0, pf3: 1 } }, notes: "Nilan EC9; T10 poistoilma, T6 höyrystin = höyrystimen putki",
    url: "lampopumput-info-vikatapaukset.json L04" },
  { id: "L29", set: "pilp", conf: "T", ref: "R407C", refAssumed: true, type: "PILP", expect: ["brine_flow"], scope: "in",
    cause: "ilmamäärä väärin säädetty ja suodattimet tukossa", facts: {},
    sym: { id: "heat", a: { ht1: 1, ht3: 1, pa1: 0, pf2: 0 } }, notes: "Nibe F470; käyttövesi jäähtyy, hälytys 182",
    url: "lampopumput-info-vikatapaukset.json L29" },
  { id: "L30", set: "pilp", conf: "V", ref: "R134a", refAssumed: true, type: "PILP", expect: ["brine_flow"], scope: "in",
    cause: "poistoilmapuhallin rikki", facts: {},
    sym: { id: "ice", a: { pf2: 0, pf3: 1 } }, notes: "Nilan Compact P; M47 sulatus epäonnistui, M80 höyrystin kylmä, jääpuikkoja kennossa",
    url: "lampopumput-info-vikatapaukset.json L30" },
];
export const PILP_OPEN_CASES = [
  { id: "L08", ref: "R407C", type: "PILP", facts: { poisto: 21.5, jate: -0.3 }, cause: "avoin: höyrystin jäätyy umpeen, ilmavirta 47 / 280" },
];

/** Left out, with the reason (for the README). */
export const EXT_EXCLUDED = {
  "M01–M05, M10, M11": "jäähdytystilan AC- ja kylmälaitteet (R22, R134a-kylmälaite): moottori analysoi vain lämmitystä, R22 ei ole taulukoissa",
  "M08, M09": "R22-ilmalämpöpumput, joissa ei mittausarvoja; M09:n nelitieventtiilille ei ole luokkaa eikä oirepolkua",
  "M13": "punnittu vajaus 16 %, mutta oireet jatkuivat täytön jälkeen: syy on käytännössä auki",
  "L49": "sama tapaus kuin cases.js:n L1 (Vitocal 222, paisari jumissa)",
  "L01, L27, L28, L31–L35, L37, L43": "poistoilmapumppujen lämmönjako-, asetus- ja ohjausviat ilman kylmäpiirin luokkaa tai mittauksia (L04, L08, L29, L30 PILP-joukossa)",
  "L05": "PILP, puuttuva syöttövaihe: oirepuu ei vie vaihevirtakysymykseen lämmityspolulla, ja höyrystimen lukemat ovat epäselviä",
  "L09, L10, L16, L22, L28, L38, L50": "elektroniikka- ja sähköviat ilman mittauksia",
  "L13, L17, L33, L51, L52, L59": "vajaus/paisari ilman mittauksia tai oireita, joita oirepuu kysyy",
  "L23, L54": "arvot jäähdytystilasta tai nelitieventtiilin kaasuputkesta",
  "L02, L11, L18–L21, L42, L46": "anturiviat: mukana EXT_SENSOR_CASES-listassa, kun lukema on kerrottu",
  "LA02, LA04, LA07, LA09": "anturiviat, joita ei voi esittää yhtenä mittaushetkenä (offset ilman lukemaa, hyppivä käyttövesianturi, jumittunut tehomittari) tai avoin",
};
