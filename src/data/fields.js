/* Measurement fields. g: group (W heating side, S heat source, R refrigerant circuit, P pressures,
 * E power and flow). types: unit types where the field applies (all when missing). pt: cycle point.
 * unit: shown as placeholder. Names and locations: i18n "field.<id>". */
export const FIELDS = [
  { id: "meno", g: "W", types: ["MLP", "VILP"] },
  { id: "paluu", g: "W", types: ["MLP", "VILP"] },
  { id: "huone", g: "W", types: ["ILP"] },
  { id: "puhallus", g: "W", types: ["ILP"] },
  { id: "lin", g: "S", types: ["MLP"] },
  { id: "lout", g: "S", types: ["MLP"] },
  { id: "ulko", g: "S", types: ["VILP", "ILP"] },
  { id: "ulkoout", g: "S", types: ["VILP", "ILP"] },
  { id: "td", g: "R", pt: 2 },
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
  { id: "virtaus", g: "E", unit: "l/min", types: ["MLP", "VILP"] },
  { id: "lvirtaus", g: "E", unit: "l/min", types: ["MLP"] },
  { id: "taaj", g: "E", unit: "Hz", types: ["VILP", "ILP"] },
  { id: "hp", g: "P", unit: "bar" },
  { id: "lp", g: "P", unit: "bar" },
];
export const GROUPS = ["W", "S", "R", "P", "E"];
export const DEFAULT_REF = { MLP: "R407C", VILP: "R410A", ILP: "R32" };
export const fieldsFor = (type) => FIELDS.filter((f) => !f.types || f.types.includes(type));
