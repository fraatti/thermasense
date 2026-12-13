/* Symptom-first troubleshooting: a small decision tree per symptom. Each answer adds weight to causes
 * (keys of CAUSES in core/diagnose.js) and leads to the next question or to the result ("end").
 * Texts: i18n "sym.<symptom>.*" and "q.<node>.q / .hint / .a<i> / .s<i>". how: field whose measuring
 * instructions are offered when the user has no reading. Without an answer the walk follows skip, or else the
 * neutral (second) answer's next node. types: the pump types a question applies to; others pass by its pass node
 * (pass, else skip).
 * Water and brine side first: most HP and LP alarms come from there (Weigert 2022, Danfoss DHP, forum S12). */

export const SYMPTOMS = [
  { id: "lp", start: "lp0", prior: { brine_flow: 1, undercharge: 1, txv_starved: 0.5, pressure_switch: 0.3, sensor: 0.2 } },
  { id: "hp", start: "hp0", prior: { heat_flow: 1.5, condenser_fouling: 0.5, overcharge: 0.4, pressure_switch: 0.3, noncondensable: 0.2 } },
  { id: "cop", start: "cop1", prior: { settings: 1, undercharge: 0.8, compressor: 0.6, condenser_fouling: 0.3 } },
  { id: "heat", start: "ht1", prior: { controls: 0.5, heat_flow: 0.7, undercharge: 0.7, settings: 0.7 } },
  { id: "hot", start: "hot1", prior: { undercharge: 1, sensor: 0.8, heat_flow: 0.6, liquid_restriction: 0.3 } },
  // exhaust air units: the evaporator freezes or the exhaust air leaving it gets very cold (lampopumput.info L04, L08,
  // L29, L30; NIBE F750 manual: filter alarm every three months)
  // hot water stays cool: settings, a leaking diverter valve, or in units with a desuperheater a fouled or blocked
  // desuperheater (forum C28: top of the tank only follows the bottom; S13: diverter valve)
  { id: "dhw", start: "dh1", types: ["MLP", "VILP"], prior: { settings: 0.8, diverter_valve: 0.8, desuperheater_fouling: 0.6, condenser_fouling: 0.3 } },
  // air units: the outdoor coil stays iced or the unit blows cool in frost (research notes 3.2–3.3: frequent defrosts in
  // mild weather point to a low charge or a dirty coil, long or unfinished ones to the defrost sensor or control,
  // Wang et al. 2026; yrittajat.fi: ice building up at the bottom)
  { id: "frost", start: "df1", types: ["VILP", "ILP"], prior: { defrost: 1, evaporator_fouling: 0.8, undercharge: 0.6, brine_flow: 0.5 } },
  { id: "ice", start: "pf1", types: ["PILP"], prior: { brine_flow: 1.5, evaporator_fouling: 1, settings: 0.4, sensor: 0.3 } },
];
/** Symptoms offered for this pump type. */
export const symptomsFor = (type) => SYMPTOMS.filter((s) => !s.types || s.types.includes(type));

export const NODES = {
  // LP alarm: does it reset, and when does it come back (forum S7, S8, S9)
  lp0: { a: [
    { w: { pressure_switch: 3 }, next: "end" }, // does not reset with the power off
    { w: { brine_flow: 1.5, txv_starved: 1 }, next: "lp1" }, // comes back within minutes of running
    { w: {}, next: "lp1" }, // now and then
  ] },
  lp1: { types: ["MLP"], skip: "fan1", how: "lout", a: [
    { w: { brine_flow: 3 }, next: "lp2" }, // brine ΔT > 5 K
    { w: { pressure_switch: 1 }, next: "lp3" }, // 2–5 K (S8: switch or its wiring if the brine side is fine)
    { w: { undercharge: 1.5, txv_starved: 1 }, next: "lp3" }, // < 2 K
  ] },
  lp2: { a: [
    { w: { brine_flow: 2 }, next: "end" },
    { w: { brine_flow: -1.5, evaporator_fouling: 1 }, next: "lp9" },
  ] },
  // brine too weak freezes in the evaporator in hard frost (forum S17: 28 %, measured with an alcohol meter)
  lp9: { types: ["MLP"], skip: "lp3", a: [
    { w: { brine_flow: 2.5 }, next: "lp3" }, // below 25 %
    { w: { brine_flow: -0.5 }, next: "lp3" }, // 25–35 %
  ] },
  lp3: { how: "td", a: [
    { w: { undercharge: 2, txv_starved: 1.5 }, next: "lp4" }, // Td − supply > 50 K
    { w: { txv_flood: -0.5 }, next: "lp4" }, // 25–50 K
    { w: { txv_flood: 2, sensor: 1 }, next: "end" }, // < 20 K
  ] },
  lp4: { how: "neste", a: [
    { w: { undercharge: 2.5 }, next: "lp6" }, // liquid about as warm as supply: small subcooling
    { w: { undercharge: -1, txv_starved: 1 }, next: "lp8" }, // 2–8 K colder
    { w: { liquid_restriction: 2.5, overcharge: 0.5 }, next: "lp5" }, // > 8 K colder
  ] },
  // signs of a leak: sight glass, oil stains (forum S16, C23, C24; lampopumput.info 1)
  lp6: { skip: "lp7", a: [
    { w: { undercharge: 2.5 }, next: "lp7" }, // bubbles all the time, or oil stain
    { w: { undercharge: -0.5 }, next: "lp7" }, // clear after the first minute, no stains
  ] },
  // standstill pressure against the saturation pressure of the surroundings (lampopumput.info 1, Sporlan P-T,
  // research notes 4.2); needs gauges
  lp7: { skip: "end", a: [
    { w: { undercharge: 3 }, next: "end" }, // lower: no liquid left
    { w: { noncondensable: 2.5, overcharge: 0.5 }, next: "end" }, // higher: air or other gas in the circuit
    { w: { undercharge: -0.5 }, next: "end" }, // equal
  ] },
  // hunting superheat or suction pressure (Danfoss TEV table, forum V05); needs gauges or a logged suction line
  lp8: { skip: "end", a: [
    { w: { txv_flood: 1.5, txv_starved: 0.5 }, next: "end" }, // swings
    { w: { txv_starved: 0.5 }, next: "end" }, // steady
  ] },
  lp5: { a: [
    { w: { liquid_restriction: 3 }, next: "end" },
    { w: { liquid_restriction: -1, overcharge: 1.5 }, next: "end" },
  ] },
  // HP alarm (forum S11, S12)
  hp0: { a: [
    { w: { pressure_switch: 3 }, next: "end" }, // does not reset
    { w: {}, next: "hp5" },
  ] },
  // a leaking or half-open diverter valve heats the radiators while making hot water and causes HP alarms
  // in winter (forum S13)
  hp5: { types: ["MLP", "VILP"], skip: "hp1", a: [
    { w: { diverter_valve: 3 }, next: "hp1" }, // the supply pipe warms during hot water
    { w: { diverter_valve: -0.5 }, next: "hp1" }, // stays cool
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
    { w: { condenser_fouling: 2, overcharge: 0.5, noncondensable: 1 }, next: "hp4" }, // Tc − supply > 6 K (air in the circuit too)
    { w: { condenser_fouling: -1 }, next: "hp4" }, // 2–5 K
    { w: {}, next: "hp4" }, // unknown
  ] },
  // then the standstill pressure against the saturation pressure of the surroundings (lp7): higher means air or
  // nitrogen in the circuit (Sporlan P-T, research notes 2), which looks like condenser fouling in the temperatures
  hp4: { how: "neste", a: [
    { w: { overcharge: 2.5 }, next: "lp7" },
    { w: { overcharge: -1 }, next: "lp7" },
  ] },
  // poor COP
  cop1: { a: [
    { w: { settings: 3 }, next: "end" },
    { w: { settings: -1 }, next: "cop4" },
  ] },
  // heater test: a day on the electric heater alone; the compressor must give a larger heating ΔT than the heater
  // (forum S3)
  cop4: { skip: "cop2", a: [
    { w: { compressor: -1, undercharge: -0.5 }, next: "cop2" }, // larger with the compressor
    { w: { compressor: 2, undercharge: 1, heat_flow: -1 }, next: "cop2" }, // smaller or the same
    { w: { heat_flow: 2 }, next: "end" }, // the house stays cold on the heater too: heat distribution
  ] },
  cop2: { how: "td", a: [
    { w: { undercharge: 2 }, next: "lp4" },
    { w: { undercharge: -0.5, compressor: 0.5, condenser_fouling: 0.5 }, next: "cop3" },
    { w: { txv_flood: 2 }, next: "ph1" },
  ] },
  // a cold hot gas and hardly any heating right after electrical work: a three-phase scroll running backwards
  // (Danfoss DHP); it also sounds louder than usual. ILP compressors are single-phase
  ph1: { types: ["MLP", "VILP"], skip: "end", a: [
    { w: { phase_reversal: 3, txv_flood: -1 }, next: "end" }, // after electrical work, loud, water ΔT near zero
    { w: { phase_reversal: -2 }, next: "end" }, // no
  ] },
  cop3: { how: "taaj", a: [
    { w: { compressor: 2.5 }, next: "cop5" },
    { w: { compressor: -1, condenser_fouling: 1 }, next: "end" },
  ] },
  // sound and phase currents of the compressor (forum S14, S15)
  cop5: { skip: "end", a: [
    { w: { soft_starter: 4, compressor: -1 }, next: "end" }, // hums, half frosted, one phase current missing (S15)
    { w: { compressor: 1.5 }, next: "end" }, // rattles or vibrates, phase currents high but even
    { w: { soft_starter: -0.5 }, next: "end" }, // runs evenly
  ] },
  // not heating enough
  ht1: { a: [
    { w: { controls: 4 }, next: "ht4" },
    { w: { controls: -1 }, next: "ht2" },
  ] },
  ht2: { how: "meno", a: [
    { w: { heat_flow: 2.5 }, next: "hp2" },
    { w: {}, next: "ht3" },
    { w: { undercharge: 1, compressor: 1 }, next: "cop2" },
  ] },
  ht3: { a: [
    { w: { settings: 3 }, next: "end" },
    { w: { undercharge: 1, compressor: 0.5 }, next: "air1" },
  ] },
  // the compressor does not start: does it try (forum S15: soft starter, one phase missing)
  ht4: { skip: "end", a: [
    { w: { soft_starter: 3, controls: -1 }, next: "end" }, // hums or clicks, trips
    { w: {}, next: "end" }, // silent
  ] },
  // air units: the outdoor fan and coil, seen on site (no unit measures the air leaving the coil). fan1 in the
  // LP alarm walk, fan2 after the frosting question
  fan1: { types: ["VILP", "ILP"], skip: "pf1", a: [
    { w: { brine_flow: 3, evaporator_fouling: -0.5 }, next: "lp3" }, // fan stopped, slow or stopping and starting
    { w: { evaporator_fouling: 2.5 }, next: "lp3" }, // coil dirty, blocked or iced
    { w: { brine_flow: -1.5, evaporator_fouling: -1.5 }, next: "lp3" }, // runs normally, coil clean and clear
  ] },
  fan2: { types: ["VILP", "ILP"], skip: "cop2", a: [
    { w: { brine_flow: 3, evaporator_fouling: -0.5 }, next: "cop2" },
    { w: { evaporator_fouling: 2.5 }, next: "cop2" },
    { w: { brine_flow: -1.5, evaporator_fouling: -1.5 }, next: "cop2" },
  ] },
  // air units: how the outdoor coil frosts, and the supply air test at full power in frost
  // (lampopumput.info 1, "Hemmo test"); water-to-water units skip it
  air1: { types: ["VILP", "ILP"], skip: "pa1", a: [
    { w: { undercharge: 2.5 }, next: "fan2" }, // frosts only partly
    { w: { evaporator_fouling: 1.5, defrost: 1.5 }, next: "fan2" }, // frozen solid or defrost does not clear it
    { w: { undercharge: -1.5 }, next: "fan2" }, // evenly; ILP blows above +50 °C at full power in frost
  ] },
  // exhaust air units: the filter, the air flow and the evaporator coil, the most common faults of exhaust air heat
  // pumps (lampopumput.info L04, L29, L30; NIBE F750: filter every three months, air flow at least 75 m³/h).
  // pf1 in the LP alarm and freezing walks, pa1 (same question) in the heating walk; both go on to pf2 and pf3
  pf1: { types: ["PILP"], skip: "pf2", pass: "lp3", a: [
    { w: { brine_flow: 2.5 }, next: "pf2" }, // over 6 months ago, never, or the filter alarm is on
    { w: { brine_flow: -1 }, next: "pf2" }, // within the last 3 months
  ] },
  pa1: { types: ["PILP"], skip: "pf2", pass: "cop2", a: [
    { w: { brine_flow: 2.5 }, next: "pf2" },
    { w: { brine_flow: -1 }, next: "pf2" },
  ] },
  pf2: { types: ["PILP"], skip: "pf3", pass: "lp3", a: [
    { w: { brine_flow: 3, evaporator_fouling: -0.5 }, next: "pf3" }, // small: fan slow or noisy, valves closed, flow set down
    { w: { brine_flow: -1.5 }, next: "pf3" }, // as set, valves open
  ] },
  pf3: { types: ["PILP"], skip: "lp3", a: [
    { w: { evaporator_fouling: 2.5 }, next: "lp3" }, // dust or lint on the fins
    { w: { brine_flow: 1, evaporator_fouling: 1.5 }, next: "lp3" }, // iced over
    { w: { evaporator_fouling: -1.5 }, next: "lp3" }, // clean and clear
  ] },
  // hot water: a desuperheater first, as it is the usual cause in superheat pumps (C28)
  dh1: { a: [
    { w: { desuperheater_fouling: 1 }, next: "dh2" }, // has a desuperheater
    { w: { desuperheater_fouling: -5 }, next: "dh4" }, // no desuperheater
  ] },
  // a clean desuperheater with its water flowing cools the hot gas by tens of kelvins (cycle.js dsEff)
  dh2: { how: "tdj", skip: "dh3", a: [
    { w: { desuperheater_fouling: 3 }, next: "dh3" }, // cools less than 10 K
    { w: {}, next: "dh3" }, // 10–20 K
    { w: { desuperheater_fouling: -2 }, next: "dh4" }, // more than 20 K
  ] },
  dh3: { a: [
    { w: { desuperheater_fouling: 1.5, settings: 0.5 }, next: "dh4" }, // water does not circulate or not sure
    { w: { desuperheater_fouling: 2 }, next: "end" }, // circulates, but the top follows the bottom
    { w: { desuperheater_fouling: -2 }, next: "dh4" }, // the top warms clearly above the bottom
  ] },
  dh4: { a: [
    { w: { diverter_valve: 3 }, next: "end" }, // the heating supply warms during hot water
    { w: { diverter_valve: -1 }, next: "dh5" }, // stays cool
  ] },
  dh5: { a: [
    { w: { settings: 3 }, next: "end" },
    { w: { settings: -1, condenser_fouling: 1 }, next: "end" },
  ] },
  // outdoor coil iced (frost symptom): ice left after a defrost or growing at the bottom is the defrost (sensor,
  // control, heater of the drain pan); partial frosting is a low charge (lampopumput.info 1)
  df1: { a: [
    { w: { defrost: 3 }, next: "df2" }, // ice stays after defrosts or grows at the bottom
    { w: { undercharge: 2.5, defrost: -1 }, next: "df2" }, // only part of the coil frosts
    { w: { defrost: -1, undercharge: -0.5 }, next: "df2" }, // frosts evenly and the defrost clears it
  ] },
  df2: { skip: "df3", a: [
    { w: { undercharge: 1, evaporator_fouling: 1 }, next: "df3" }, // defrosts often in mild weather (under 40 min at 0…+5 °C)
    { w: {}, next: "df3" }, // every 40–90 min or more
    { w: { defrost: 1.5 }, next: "df3" }, // hardly ever, although the coil ices
  ] },
  df3: { skip: "fan2", a: [
    { w: { defrost: 2 }, next: "fan2" }, // over 15 min, or stops before the coil is clear
    { w: { defrost: -1 }, next: "fan2" }, // a few minutes and the coil is clear
  ] },
  // compressor hot / hot gas alarm (forum S6, A01–A04)
  // a steady reading above 125 °C is a real fault more often than a sensor (forum C10: 132 °C, worn compressor);
  // a jumping reading is the sensor (A02, A03)
  hot1: { how: "td", a: [
    { w: { undercharge: 1, compressor: 1 }, next: "hot2" }, // > 125 °C, steady
    { w: {}, next: "hot3" }, // 90–125 °C
    { w: { sensor: 0.5, undercharge: -0.5 }, next: "hot2" }, // below 90 °C, 15 K or more above supply: normal reading
    { w: { sensor: 2, txv_flood: 1 }, next: "ph1" }, // < 15 K above supply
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

/** Next node to ask for this pump type: questions that do not apply pass on by their pass node, or else their skip. */
export function nextNode(node, type) {
  for (let i = 0; node !== "end" && NODES[node]?.types && !NODES[node].types.includes(type) && i < 20; i++) node = NODES[node].pass ?? NODES[node].skip;
  return node;
}
