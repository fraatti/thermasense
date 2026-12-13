/* Measurement fields. g: group (W heating side, S heat source, R refrigerant circuit,
 * E power and flow; hp and lp are shown in the combined evaporation and condensation rows). types: unit types where the field applies (all when missing). pt: cycle point.
 * unit: shown as placeholder. Names and locations: i18n "field.<id>". */
export const FIELDS = [
  { id: "meno", g: "W", types: ["MLP", "VILP", "PILP"] },
  { id: "paluu", g: "W", types: ["MLP", "VILP", "PILP"] },
  { id: "huone", g: "W", types: ["ILP"] },
  { id: "puhallus", g: "W", types: ["ILP"] },
  { id: "lin", g: "S", types: ["MLP"] },
  { id: "lout", g: "S", types: ["MLP"] },
  { id: "ulko", g: "S", types: ["VILP", "ILP"] },
  // exhaust air heat pump: room air entering the evaporator (Nibe BT20) and the air leaving it (Nibe BT21)
  { id: "poisto", g: "S", types: ["PILP"] },
  { id: "jate", g: "S", types: ["PILP"] },
  { id: "td", g: "R", pt: 2 },
  // desuperheater (ds: shown only when the unit has one): refrigerant after it, before the condenser, and the
  // water entering it (e.g. the lower part of the tank or the hot water circuit's return)
  { id: "tdj", g: "R", ds: true },
  { id: "tvi", g: "W", ds: true },
  { id: "neste", g: "R", pt: 3 },
  { id: "imu", g: "R", pt: 1 },
  { id: "hoyr", g: "R", pt: 4 },
  { id: "lauh", g: "R", types: ["ILP"] },
  // electric input from a clamp meter and a multimeter: one phase (current, phase–neutral voltage) or three
  // (currents L1–L3, line voltage). ph: shown only with that number of phases (st.m.vaiheet)
  { id: "virta", g: "E", unit: "A", ph: 1 },
  { id: "virta1", g: "E", unit: "A", ph: 3 },
  { id: "virta2", g: "E", unit: "A", ph: 3 },
  { id: "virta3", g: "E", unit: "A", ph: 3 },
  { id: "jannite", g: "E", unit: "V" },
  { id: "virtaus", g: "E", unit: "l/min", types: ["MLP", "VILP", "PILP"] },
  { id: "lvirtaus", g: "E", unit: "l/min", types: ["MLP"] },
  { id: "taaj", g: "E", unit: "Hz", types: ["VILP", "ILP", "PILP"] },
  { id: "hp", g: "R", unit: "bar" },
  { id: "lp", g: "R", unit: "bar" },
];
export const GROUPS = ["W", "S", "R", "E"];
export const TYPES = ["MLP", "VILP", "ILP", "PILP"];
export const DEFAULT_REF = { MLP: "R407C", VILP: "R410A", ILP: "R32", PILP: "R407C" };
/** Unit types that can have a desuperheater (tulistuksenpoisto) heating hot water from the hot gas. */
export const DS_TYPES = ["MLP", "VILP"];
export const fieldsFor = (type, ds = false) => FIELDS.filter((f) => (!f.types || f.types.includes(type)) && (!f.ds || (ds && DS_TYPES.includes(type))));
