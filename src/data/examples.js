/* Sample measurements for trying the app and for the tests. Values follow the patterns of research notes
 * chapter 2 and the forum cases; they are illustrations, not readings from a real unit.
 * src: "sensor" (the unit's own sensor) or "own" (own surface measurement). */
const S = (v) => ({ v, src: "sensor" }), O = (v) => ({ v, src: "own" });

export const EXAMPLES = [
  { id: "healthy", type: "MLP", ref: "R407C", expect: "healthy",
    m: { meno: S(35), paluu: S(28.5), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(4), vaiheet: O(3), virta1: O(3.00), virta2: O(3.10), virta3: O(3.05) } },
  { id: "undercharge", type: "MLP", ref: "R407C", expect: "undercharge",
    m: { meno: S(31), paluu: S(27.5), lin: S(3), lout: S(1.6), td: S(99), neste: S(30.5), imu: S(9), hoyr: O(-10.5), vaiheet: O(3), virta1: O(2.68), virta2: O(2.78), virta3: O(2.73) } },
  { id: "heat_flow", type: "MLP", ref: "R407C", expect: "heat_flow",
    m: { meno: S(54), paluu: S(40), lin: S(3), lout: S(0), td: S(114), neste: S(50), imu: S(4), vaiheet: O(3), virta1: O(4.12), virta2: O(4.22), virta3: O(4.17) } },
  { id: "brine_flow", type: "MLP", ref: "R407C", expect: "brine_flow",
    m: { meno: S(35), paluu: S(29), lin: S(4), lout: S(-3.5), td: S(90), neste: S(31), imu: S(2), vaiheet: O(3), virta1: O(2.84), virta2: O(2.94), virta3: O(2.89) } },
  { id: "sensor", type: "MLP", ref: "R407C", expect: "sensor",
    m: { meno: S(28.5), paluu: S(35), lin: S(3), lout: S(0), td: S(76), neste: S(31), imu: S(4), vaiheet: O(3), virta1: O(3.00), virta2: O(3.10), virta3: O(3.05) } },
  // superheat pump (Lämpöässä style, ds "hot"): healthy hot discharge, and a desuperheater that no longer cools the gas
  { id: "ds_healthy", type: "MLP", ref: "R407C", ds: "hot", expect: "healthy",
    m: { meno: S(45), paluu: S(38), lin: S(3), lout: S(0), td: S(100), tdj: O(60), tvi: O(48), neste: S(41), imu: S(2), virtaus: S(20), vaiheet: O(3), virta1: O(4.5), virta2: O(4.6), virta3: O(4.5) } },
  { id: "ds_fouling", type: "MLP", ref: "R407C", ds: "hot", expect: "desuperheater_fouling",
    m: { meno: S(46), paluu: S(39), lin: S(3), lout: S(0), td: S(103), tdj: O(95), tvi: O(48), neste: S(42), imu: S(2), virtaus: S(20), vaiheet: O(3), virta1: O(4.6), virta2: O(4.7), virta3: O(4.6) } },
  { id: "healthy", type: "VILP", ref: "R410A", expect: "healthy",
    m: { meno: S(38), paluu: S(33), ulko: S(2), td: S(74), imu: S(-1), hoyr: S(-6), vaiheet: O(3), virta1: O(2.84), virta2: O(2.94), virta3: O(2.89), taaj: S(52) } },
  { id: "undercharge", type: "VILP", ref: "R410A", expect: "undercharge",
    m: { meno: S(34), paluu: S(31), ulko: S(2), td: S(98), neste: O(35), imu: S(6), hoyr: S(-12), vaiheet: O(3), virta1: O(3.32), virta2: O(3.42), virta3: O(3.37), taaj: S(78) } },
  { id: "healthy", type: "ILP", ref: "R32", expect: "healthy",
    m: { huone: S(21), puhallus: O(42), ulko: S(0), td: S(76), lauh: S(44), hoyr: S(-7), vaiheet: O(1), virta: O(4.3), taaj: S(50) } },
  { id: "undercharge", type: "ILP", ref: "R32", expect: "undercharge",
    m: { huone: S(21), puhallus: O(31), ulko: S(0), td: S(122), lauh: S(36), hoyr: S(-13), vaiheet: O(1), virta: O(4.8), taaj: S(90) } },
  // exhaust air heat pump (NIBE F750 style: BT20 exhaust air, BT21 air after the evaporator)
  { id: "healthy", type: "PILP", ref: "R407C", expect: "healthy",
    m: { meno: S(35), paluu: S(30), poisto: S(21), jate: S(-1), td: S(80), imu: S(-1.5), hoyr: O(-11), vaiheet: O(1), virta: O(5.2), taaj: S(60) } },
  { id: "air_flow", type: "PILP", ref: "R407C", expect: "brine_flow",
    m: { meno: S(33), paluu: S(29.5), poisto: S(21), jate: S(-9), td: S(90), imu: S(-5), hoyr: O(-15), vaiheet: O(1), virta: O(4.9), taaj: S(60) } },
];
