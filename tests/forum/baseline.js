/* Cases the current rules get right (ThermaSense 0.1.0, measured 12.12.2026). The test fails if a rule
 * change loses one of them; add ids here when a change gains one. Not a target to tune towards. */
export const BASELINE = {
  reported: { top1: ["C12"], top3: ["C12", "L1"] },
  completed: { top1: ["C05", "C12", "C13", "C23", "V07", "H01", "L2"], top3: ["C02", "C05", "C09", "C10", "C12", "C13", "C23", "C26", "V07", "H01", "L1", "L2"] },
  sym: { top1: ["C01", "C04", "C05", "C07", "C13", "C14", "C19", "C20", "C23", "V07", "V08", "H01", "L2"],
    top3: ["C01", "C02", "C04", "C05", "C07", "C12", "C13", "C14", "C15", "C17", "C18", "C19", "C20", "C23", "C24", "V07", "V08", "H01", "L2"] },
  sensorFlagged: ["A02", "A03", "A06", "A07", "A08", "A09", "A12", "A15"],
};
