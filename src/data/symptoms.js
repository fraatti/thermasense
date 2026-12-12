/* Symptom-first troubleshooting: a small decision tree per symptom. Each answer adds weight to causes
 * (keys of CAUSES in core/diagnose.js) and leads to the next question or to the result ("end").
 * Texts: i18n "sym.<symptom>.*" and "q.<node>.q / .hint / .a<i> / .s<i>". how: field whose measuring
 * instructions are offered when the user has no reading. Without an answer the walk follows skip, or else the
 * neutral (second) answer's next node.
 * Water and brine side first: most HP and LP alarms come from there (Weigert 2022, Danfoss DHP, forum S12). */

export const SYMPTOMS = [
  { id: "lp", start: "lp0", prior: { brine_flow: 1, undercharge: 1, txv_starved: 0.5, pressure_switch: 0.3, sensor: 0.2 } },
  { id: "hp", start: "hp0", prior: { heat_flow: 1.5, condenser_fouling: 0.5, overcharge: 0.4, pressure_switch: 0.3 } },
  { id: "cop", start: "cop1", prior: { settings: 1, undercharge: 0.8, compressor: 0.6, condenser_fouling: 0.3 } },
  { id: "heat", start: "ht1", prior: { controls: 0.5, heat_flow: 0.7, undercharge: 0.7, settings: 0.7 } },
  { id: "hot", start: "hot1", prior: { undercharge: 1, sensor: 0.8, heat_flow: 0.6, liquid_restriction: 0.3 } },
];

export const NODES = {
  // LP alarm: does it reset, and when does it come back (forum S7, S8, S9)
  lp0: { a: [
    { w: { pressure_switch: 3 }, next: "end" }, // does not reset with the power off
    { w: { brine_flow: 1.5, txv_starved: 1 }, next: "lp1" }, // comes back within minutes of running
    { w: {}, next: "lp1" }, // now and then
  ] },
  lp1: { how: "lout", a: [
    { w: { brine_flow: 3 }, next: "lp2" }, // brine ΔT > 5 K
    { w: { pressure_switch: 1 }, next: "lp3" }, // 2–5 K (S8: switch or its wiring if the brine side is fine)
    { w: { undercharge: 1.5, txv_starved: 1 }, next: "lp3" }, // < 2 K
  ] },
  lp2: { a: [
    { w: { brine_flow: 2 }, next: "end" },
    { w: { brine_flow: -1.5, evaporator_fouling: 1 }, next: "lp3" },
  ] },
  lp3: { how: "td", a: [
    { w: { undercharge: 2, txv_starved: 1.5 }, next: "lp4" }, // Td − supply > 50 K
    { w: { txv_flood: -0.5 }, next: "lp4" }, // 25–50 K
    { w: { txv_flood: 2, sensor: 1 }, next: "end" }, // < 20 K
  ] },
  lp4: { how: "neste", a: [
    { w: { undercharge: 2.5 }, next: "end" }, // liquid about as warm as supply: small subcooling
    { w: { undercharge: -1, txv_starved: 1 }, next: "end" }, // 2–8 K colder
    { w: { liquid_restriction: 2.5, overcharge: 0.5 }, next: "lp5" }, // > 8 K colder
  ] },
  lp5: { a: [
    { w: { liquid_restriction: 3 }, next: "end" },
    { w: { liquid_restriction: -1, overcharge: 1.5 }, next: "end" },
  ] },
  // HP alarm (forum S11, S12)
  hp0: { a: [
    { w: { pressure_switch: 3 }, next: "end" }, // does not reset
    { w: {}, next: "hp1" },
  ] },
  hp1: { how: "meno", a: [
    { w: { heat_flow: 3 }, next: "hp2" }, // ΔT > 10 K
    { w: { heat_flow: -1, pressure_switch: 1 }, next: "hp3" }, // 5–10 K: flow fine, the switch is next (S12)
    { w: { heat_flow: -1, condenser_fouling: 0.5 }, next: "hp3" }, // < 4 K
  ] },
  hp2: { a: [
    { w: { heat_flow: 2 }, next: "end" },
    { w: { heat_flow: -1, condenser_fouling: 1 }, next: "hp3" },
  ] },
  hp3: { how: "lauh", a: [
    { w: { condenser_fouling: 2, overcharge: 0.5 }, next: "hp4" }, // Tc − supply > 6 K
    { w: { condenser_fouling: -1 }, next: "hp4" }, // 2–5 K
    { w: {}, next: "hp4" }, // unknown
  ] },
  hp4: { how: "neste", a: [
    { w: { overcharge: 2.5 }, next: "end" },
    { w: { overcharge: -1 }, next: "end" },
  ] },
  // poor COP
  cop1: { a: [
    { w: { settings: 3 }, next: "end" },
    { w: { settings: -1 }, next: "cop2" },
  ] },
  cop2: { how: "td", a: [
    { w: { undercharge: 2 }, next: "lp4" },
    { w: { undercharge: -0.5, compressor: 0.5, condenser_fouling: 0.5 }, next: "cop3" },
    { w: { txv_flood: 2 }, next: "end" },
  ] },
  cop3: { how: "taaj", a: [
    { w: { compressor: 2.5 }, next: "end" },
    { w: { compressor: -1, condenser_fouling: 1 }, next: "end" },
  ] },
  // not heating enough
  ht1: { a: [
    { w: { controls: 4 }, next: "end" },
    { w: { controls: -1 }, next: "ht2" },
  ] },
  ht2: { how: "meno", a: [
    { w: { heat_flow: 2.5 }, next: "hp2" },
    { w: {}, next: "ht3" },
    { w: { undercharge: 1, compressor: 1 }, next: "cop2" },
  ] },
  ht3: { a: [
    { w: { settings: 3 }, next: "end" },
    { w: { undercharge: 1, compressor: 0.5 }, next: "cop2" },
  ] },
  // compressor hot / hot gas alarm (forum S6, A01–A04)
  // a steady reading above 125 °C is a real fault more often than a sensor (forum C10: 132 °C, worn compressor);
  // a jumping reading is the sensor (A02, A03)
  hot1: { how: "td", a: [
    { w: { undercharge: 1, compressor: 1 }, next: "hot2" }, // > 125 °C, steady
    { w: {}, next: "hot3" }, // 90–125 °C
    { w: { sensor: 0.5, undercharge: -0.5 }, next: "hot2" }, // below 90 °C, 15 K or more above supply: normal reading
    { w: { sensor: 2, txv_flood: 1 }, next: "end" }, // < 15 K above supply
    { w: { sensor: 3 }, next: "hot2" }, // jumping or impossible
  ] },
  // without an own reading the walk goes on to the heating side instead of ending at the sensor
  hot2: { how: "td", skip: "hot3", a: [
    { w: { sensor: -3, undercharge: 1 }, next: "hot3" },
    { w: { sensor: 4 }, next: "end" },
  ] },
  hot3: { how: "meno", a: [
    { w: { heat_flow: 2.5 }, next: "end" },
    { w: { heat_flow: -1 }, next: "lp4" },
  ] },
};
