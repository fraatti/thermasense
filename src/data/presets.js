/* Optional brand and unit presets. They only set traits that change what is normal for the unit; brand and model
 * stay free text. Values come from the collected material (forum rules S1, S6, S18, S19, maalampofoorumi notes,
 * research notes 2 and 3.2); a preset never decides the diagnosis on its own.
 *
 * traits:
 *   txv     thermostatic expansion valve: superheat tells the charge
 *   eev     electronic expansion valve: superheat stays at its setpoint, so it says little about the charge
 *           (research notes 2: subcooling and the valve position are the signs then)
 *   tdHot   built for a hot discharge (superheat-type pumps, 95–105 °C normal): discharge superheat limit +20 K
 *   evi     vapour or flash injection cools the discharge: the low discharge superheat limit drops to 8 K
 *   tdTrip  the unit's own hot gas cut-out, °C: the discharge limit sits 5 K below it
 *   lpCut, hpCut  pressure switch settings, bar(g)
 */
export const PRESETS = [
  { id: "thermia", name: "Thermia (on/off, R407C)", type: "MLP", ref: "R407C", traits: { txv: true, lpCut: 0.8, hpCut: 31 }, src: "S1, S10, S18, S19" },
  { id: "lampoassa", name: "Lämpöässä (tulistuspumppu)", type: "MLP", traits: { tdHot: true, tdTrip: 120 }, src: "S6; foorumi: tulistuspumput 95–105 °C" },
  { id: "oilon", name: "Oilon (tulistuspumppu)", type: "MLP", traits: { tdHot: true }, src: "foorumi: tulistuspumput 95–105 °C" },
  { id: "ivt", name: "IVT", type: "MLP", traits: { tdTrip: 125 }, src: "S6" },
  { id: "viessmann", name: "Viessmann Vitocal", traits: { eev: true }, src: "V02, V07, V08" },
  { id: "bosch", name: "Bosch Compress", traits: { eev: true }, src: "V04" },
  { id: "zubadan", name: "Mitsubishi Zubadan (flash injection)", type: "VILP", traits: { eev: true, evi: true }, src: "Vapor injection guideline" },
  { id: "air_eev", name: "Invertteri-ILP/VILP (EEV)", traits: { eev: true }, src: "lampopumput.info 1" },
];
export const presetTraits = (id) => PRESETS.find((p) => p.id === id)?.traits || {};
