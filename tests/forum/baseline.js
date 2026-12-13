/* 13.12.2026 (0.7.0): the compressor fingerprint of ground source units weighs a hot gas far above the supply more
 * (forum S1, S14). C10, C26 and C27 (completed) gained top-1; C23 (completed) and L1 (reported and completed: only
 * pressures and the hot gas, no water temperatures) fell from top-1 to top-3, where a worn compressor and a stuck
 * valve read alike.
 * Cases the current rules get right (measured 12.12.2026 after the fixes of tests/forum/README.md; the ext set
 * of cases-ext.js measured the same day without any rule change). The test
 * fails if a rule change loses one of them; add ids here when a change gains one. Not a target to tune towards. */
export const BASELINE = {
  reported: { top1: ["C05", "C12", "C23", "H01", "L26", "M28", "L04"], top3: ["C05", "C10", "C12", "C23", "C26", "H01", "L1", "L26", "L36", "M15", "M28", "L04"] },
  completed: { top1: ["C02", "C05", "C09", "C10", "C12", "C13", "C26", "C27", "V07", "H01", "L2", "L26", "M28", "L04"],
    top3: ["C02", "C05", "C09", "C10", "C12", "C13", "C23", "C26", "C27", "V07", "H01", "H02", "L1", "L2", "L26", "L36", "M15", "M28", "L04"] },
  sym: { top1: ["C01", "C04", "C05", "C07", "C13", "C14", "C15", "C19", "C20", "C23", "V07", "V08", "H01", "L2",
      "L26", "L48", "M06", "M14", "M15", "M16", "M20", "M21", "L04", "L29", "L30"],
    top3: ["C01", "C02", "C04", "C05", "C07", "C10", "C12", "C13", "C14", "C15", "C17", "C18", "C19", "C20", "C23", "C24", "V07", "V08", "H01", "L2",
      "L06", "L24", "L26", "L36", "L48", "M06", "M12", "M14", "M15", "M16", "M19", "M20", "M21", "L04", "L29", "L30"] },
  sensorFlagged: ["A02", "A03", "A05", "A06", "A07", "A08", "A09", "A10", "A12", "A15", "H02", "LA03", "LA05", "LA06", "MA01", "MA02"],
};
