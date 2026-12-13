/* log p-h chart as SVG, with the readability rules of the HA card 1.17.0:
 *  - axes fitted to the cycle (just left of the liquid line, just below the evaporating pressure) and reaching
 *    past the hot gas point and the critical point
 *  - pressure ticks by priority (1-2-5 first), a saturation (dew point) temperature scale in °C on the right,
 *    axis titles "p bar", "°C" and "h kJ/kg" at the ends of the axes; text grows with the chart
 *  - faint phase tints: subcooled liquid bluish, superheated vapour reddish, the two-phase dome shaded and named,
 *    nothing above the critical pressure
 *  - isotherms coloured from cold blue through grey to hot red, dotted inside the dome, labelled on both sides
 *  - colour-blind friendlier: compression and condensing red, expansion orange and dashed, evaporation blue,
 *    arrows in the middle of the lines; estimated lines dotted; isentropes long dashes, density lines short dashes
 *  - source and sink temperatures as saturation pressure levels (their gaps to the cycle are the approaches)
 *  - all labels drawn last, clear of the dome, the cycle and each other
 * The measured cycle sits on top of the expected healthy cycle, with uncertainty bands for estimated pressures and
 * annotations next to the points. Drawn at the element's width. */
import { t, getLang } from "../i18n/i18n.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** A number for the chart with the decimal separator of the language. */
const num = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d).replace("-", "−").replace(".", getLang() === "fi" ? "," : ".") : "");

/** o: { th, cycle: [{n,h,p,est}], ghost: [{h,p}], bands: [[pLo,pHi]], ann: [{i,txt,s,dx,dy,anchor}],
 *       levels: [{T, cls: "src"|"snk", name}], interactive, sel, compact, id } -> { X, Y } coordinate functions. */
export function drawPH(svg, o) {
  const W = svg.clientWidth || 600, compact = o.compact || W < 520;
  const H = o.H ? Math.round(o.H) : Math.round(Math.min(o.maxH || Infinity, W < 600 ? Math.max(300, W * 0.95) : Math.max(260, Math.min(W * 0.66, 540))));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("height", H);
  const th = o.th, d = th.d, cyc = o.cycle, gh = [...(o.ghost || [])], cm = [...(o.cmp || [])];
  const ok = (q) => Number.isFinite(q.h) && Number.isFinite(q.p) && q.p > 0;
  if (!cyc.every(ok)) { svg.innerHTML = ""; return null; }
  if (!gh.every(ok)) gh.length = 0;
  if (!cm.every(ok)) cm.length = 0;
  const all = [...cyc, ...gh, ...cm];

  // text grows with the chart; k scales margins and label boxes with it
  const fs = compact ? 11 : Math.max(11.5, Math.min(14, W / 95)), k = fs / 11;
  const m = { l: Math.round((compact ? 34 : 42) * k), r: Math.round((compact ? 28 : 34) * k), t: Math.round(18 * k), b: Math.round(30 * k) };

  // axes: from just left of the cycle's liquid side to past the hot gas point and the dome, from just below the
  // evaporating pressure to the critical point (1.12 × the table's highest bubble pressure, as the line tables)
  const hv = d.sat.map((r) => r[4]);
  const hLo = Math.min(...all.map((q) => q.h));
  const hmin = Math.floor((hLo - 25) / 25) * 25;
  const hmax = Math.max(Math.ceil((Math.max(...hv) + (compact ? 45 : 70)) / 50) * 50, Math.ceil((Math.max(...all.map((q) => q.h)) + 15) / 50) * 50);
  const pNice = [0.5, 0.7, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20];
  const pLo = Math.min(...all.map((q) => q.p), ...(o.bands || []).map((b) => b[0]));
  const pmin = pNice.filter((v) => v <= pLo * 0.8).pop() || pLo * 0.6;
  const pmax = Math.max(Math.max(...d.sat.map((r) => r[1])) * 1.12, Math.max(...all.map((q) => q.p)) * 1.15);
  const X = (h) => m.l + ((h - hmin) / (hmax - hmin)) * (W - m.l - m.r);
  const Y = (p) => H - m.b - ((Math.log(p) - Math.log(pmin)) / (Math.log(pmax) - Math.log(pmin))) * (H - m.t - m.b);
  const P = (pts) => pts.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + "," + Y(q[1]).toFixed(1)).join("");
  const id = o.id || "c";
  const halo = 'paint-order="stroke" stroke="var(--panel)" stroke-width="4" stroke-linejoin="round"';

  // label boxes: everything placed so far, so that later labels keep clear
  const tw = (s, sc = 1) => String(s).length * fs * sc * 0.56;
  const lbox = (x, y, w, sc = 1) => [x - 1, y - 9.5 * k * sc, x + w + 1, y + 3 * k];
  const inChart = (b) => b[0] >= m.l && b[2] <= W - m.r && b[1] >= m.t && b[3] <= H - m.b;
  const boxes = [];
  const hit = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  const along = (pts, r = 2.5) => {
    for (let n = 1; n < pts.length; n++) {
      const [x0, y0] = pts[n - 1], [x1, y1] = pts[n], s = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5));
      for (let q = 0; q <= s; q++) { const x = x0 + ((x1 - x0) * q) / s, y = y0 + ((y1 - y0) * q) / s; boxes.push([x - r, y - r, x + r, y + r]); }
    }
  };
  const ptXY = cyc.map((q) => [X(q.h), Y(q.p)]);
  for (const [x, y] of ptXY) boxes.push([x - 16 * k, y - 16 * k, x + 16 * k, y + 16 * k]);
  along([...ptXY, ptXY[0]], 3);
  let lab = "";

  // grid and axes
  let g = `<defs><clipPath id="cp${id}"><rect x="${m.l}" y="${m.t - 2}" width="${W - m.l - m.r}" height="${H - m.t - m.b + 2}"/></clipPath>` +
    `<marker id="ah${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.6"/></marker></defs>`;
  const prio = (p) => { const s = p / 10 ** Math.floor(Math.log10(p) + 1e-9); return Math.abs(s - 1) < 1e-6 ? 0 : [2, 5].some((q) => Math.abs(s - q) < 1e-6) ? 1 : Math.abs(s - 3) < 1e-6 ? 2 : 3; };
  const yT = [];
  for (const p of [0.5, 0.7, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100].filter((p) => p >= pmin && p <= pmax).sort((a, b) => prio(a) - prio(b))) {
    const y = Y(p);
    if (y > H - m.b - 8 * k || y < m.t + 4 * k || yT.some((q) => Math.abs(q - y) < 14 * k)) continue;
    yT.push(y);
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--grid)"/><text x="${m.l - 5}" y="${(y + 4 * k).toFixed(1)}" text-anchor="end" font-size="${fs}" fill="var(--mut)">${num(p, p % 1 ? String(p).split(".")[1].length : 0)}</text>`;
  }
  const step = hmax - hmin > 300 ? 100 : 50;
  for (let h = Math.ceil(hmin / step) * step; h <= hmax; h += step) {
    if (X(h) > W - m.r - 30 * k) continue; // room for the axis title
    g += `<line y1="${m.t}" y2="${H - m.b}" x1="${X(h).toFixed(1)}" x2="${X(h).toFixed(1)}" stroke="var(--grid)"/><text x="${X(h).toFixed(1)}" y="${(H - m.b + 15 * k).toFixed(1)}" text-anchor="middle" font-size="${fs}" fill="var(--mut)">${h}</text>`;
  }
  g += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${H - m.b}" stroke="var(--grid)"/><line x1="${W - m.r}" x2="${W - m.r}" y1="${m.t}" y2="${H - m.b}" stroke="var(--grid)"/>`;
  // saturation (dew point) temperature on the right: evaporating and condensing temperatures read directly
  const tT = [];
  for (const s of [10, 5]) {
    for (let T = -40; T <= d.tc - 1; T += s) {
      if (tT.some((q) => q.T === T)) continue;
      const p = th.pDew(T);
      if (!Number.isFinite(p) || p < pmin || p > pmax) continue;
      const y = Y(p);
      if (y > H - m.b - 2 || y < m.t + 4 * k || tT.some((q) => Math.abs(q.y - y) < 14 * k)) continue;
      tT.push({ T, y });
    }
    if (tT.length >= 5) break;
  }
  for (const { T, y } of tT) g += `<line x1="${W - m.r}" x2="${W - m.r + 4}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--mut)"/><text x="${W - m.r + 6}" y="${(y + 4 * k).toFixed(1)}" font-size="${fs}" fill="var(--mut)">${num(T)}</text>`;
  g += `<text x="${m.l - 5}" y="${(m.t - 6 * k).toFixed(1)}" text-anchor="end" font-size="${fs}" font-weight="600" fill="var(--mut)">${esc(t("chart.axisP"))}</text>` +
    `<text x="${W - m.r + 6}" y="${(m.t - 6 * k).toFixed(1)}" font-size="${fs}" font-weight="600" fill="var(--mut)"><title>${esc(t("chart.axisT"))}</title>°C</text>` +
    `<text x="${W - m.r}" y="${H - 5}" text-anchor="end" font-size="${fs}" font-weight="600" fill="var(--mut)">${esc(t("chart.axisH"))}</text>`;

  // dome and phase tints (below the critical pressure only)
  const liq = d.sat.map((r) => [r[3], r[1]]), vap = d.sat.map((r) => [r[4], r[2]]).reverse();
  const [hc, pc] = d.crit;
  const domePts = [...liq, [hc, pc], ...vap];
  along(domePts.filter(([, p]) => p >= pmin * 0.9 && p <= pmax * 1.1).map(([h, p]) => [X(h), Y(p)]), 2.5);
  const lo = pmin / 2;
  const liqD = liq.filter(([, p]) => p < pc).reverse(), vapD = vap.filter(([, p]) => p < pc);
  let s = `<g clip-path="url(#cp${id})">` +
    `<path d="${P([[hmin - 100, lo], [hmin - 100, pc], [hc, pc], ...liqD, [liqD[liqD.length - 1][0], lo]])}Z" fill="var(--cold)" fill-opacity=".07"/>` +
    `<path d="${P([[hmax + 100, lo], [hmax + 100, pc], [hc, pc], ...vapD, [vapD[vapD.length - 1][0], lo]])}Z" fill="var(--hot)" fill-opacity=".06"/>` +
    `<path d="${P(domePts)}Z" fill="var(--tp)"/></g>`;
  s += g + `<g clip-path="url(#cp${id})">`;
  for (const b of o.bands || []) s += `<rect x="${m.l}" width="${W - m.l - m.r}" y="${Y(b[1])}" height="${Math.max(1, Y(b[0]) - Y(b[1]))}" fill="var(--acc)" opacity=".09"/>`;

  // source and sink levels: the saturation pressure at their temperature
  const lvls = [];
  for (const L of o.levels || []) {
    const p = th.pDew(L.T);
    if (!Number.isFinite(p) || p < pmin || p > pmax) continue;
    const y = Y(p), txt = `${L.name} ${num(L.T, 1)} °C`, w = tw(txt, 0.92);
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--${L.cls === "src" ? "cold" : "hot"})" stroke-width="1.2" stroke-dasharray="5 4" opacity=".8"/>`;
    const [pa, pb] = L.cls === "src" ? [ptXY[3], ptXY[0]] : [ptXY[2], ptXY[1]];
    const inner = L.cls === "src" ? -5 * k : 13 * k, outer = L.cls === "src" ? 13 * k : -5 * k;
    const xr = W - m.r - 2 - w, xl = m.l + 4, xm = Math.max(xl, Math.min(xr, (pa[0] + pb[0]) / 2 - w / 2));
    const cand = [[xm, y + inner], [xr, y + outer], [xl, y + outer], [xr, y + inner], [xl, y + inner], [xm, y + outer]];
    const pick = cand.find(([x, ty]) => !hit(lbox(x, ty, w, 0.92))) || cand[0];
    boxes.push(lbox(pick[0], pick[1], w, 0.92));
    lvls.push({ ...L, y, box: [pick[0] - 3, pick[1] - 12 * k, pick[0] + w + 3, pick[1] + 4 * k] });
    lab += `<text x="${pick[0].toFixed(1)}" y="${pick[1].toFixed(1)}" font-size="${(fs * 0.92).toFixed(1)}" font-weight="600" fill="var(--${L.cls === "src" ? "cold" : "hot"})" ${halo}>${esc(txt)}</text>`;
    boxes.push([m.l, y - 1.5, W - m.r, y + 1.5]);
  }

  // isotherms: tabulated every 10 K (CoolProp, liquid part included); a wide chart shows all, others every 20 K.
  // Coloured cold blue → grey (20 °C) → hot red, dotted inside the dome where they read as isobars. Lines are
  // drawn whole and cut by the chart's clip path; the tight part inside the chart is only for the labels.
  const fam = o.fam || { iso: true, ise: !compact, qual: !compact };
  const isoList = fam.iso ? d.iso.filter(([T]) => (!compact && W >= 720) || T % 20 === 0) : [];
  const pTop = d.sat[d.sat.length - 1][2], tTop = d.sat[d.sat.length - 1][0];
  const isoLab = [];
  for (const [T, pts] of isoList) {
    const vis = pts.filter(([h, p]) => p >= pmin && p <= pmax && h >= hmin && h <= hmax);
    if (pts.length < 2) continue;
    const mix = Math.round(Math.min(1, Math.abs(T - 20) / (T <= 20 ? 40 : 60)) * 55);
    const ic = `color-mix(in srgb, var(${T <= 20 ? "--cold" : "--hot"}) ${mix}%, var(--isoc))`;
    let run = [pts[0]], inside = null;
    const flush = () => { if (run.length > 1) s += `<path d="${P(run)}" fill="none" stroke="${ic}" stroke-width="${inside ? 0.9 : 1}" ${inside ? 'stroke-dasharray="2 3" opacity=".45"' : 'opacity=".8"'}/>`; };
    for (let n = 1; n < pts.length; n++) {
      const [ha, pa] = pts[n - 1], [hb, pb] = pts[n];
      const pm = Math.sqrt(pa * pb), hm = (ha + hb) / 2;
      const two = pm <= pTop && hm > th.hLiqP(pm) + 0.5 && hm < th.hVapP(pm) - 0.5;
      if (inside !== null && two !== inside) { flush(); run = [pts[n - 1]]; }
      inside = two;
      run.push(pts[n]);
    }
    flush();
    isoLab.push([T, vis, ic, pts]);
  }

  // isentropes (long dashes) and density lines (short dashes) in the vapour region, on wide charts
  const famL = [];
  {
    for (const [key, list, dash, col, f, unit] of [["ise", d.ise, "8 3", "var(--ise)", (v) => `s ${num(v, 2)}`, "kJ/(kg·K)"], ["isd", d.isd, "3 3", "var(--isd)", (v) => `ρ ${num(v)}`, "kg/m³"]]) {
      if (!fam[key]) continue;
      let first = true;
      for (const [v, raw] of list || []) {
        const pts = raw.filter(([h, p]) => p >= pmin && p <= pmax && h >= hmin && h <= hmax);
        if (pts.length < 2) continue;
        s += `<path d="${P(raw)}" fill="none" stroke="${col}" stroke-width=".8" stroke-dasharray="${dash}" opacity=".55"/>`;
        famL.push([key, pts, f(v) + (first ? ` ${unit}` : ""), col]);
        first = false;
      }
    }
  }
  // vapour quality inside the dome: h = h' + x (h'' − h'), pressure likewise between bubble and dew
  const qualL = [];
  for (const x of fam.qual ? [0.2, 0.4, 0.6, 0.8] : []) {
    const pts = d.sat.map((r) => [r[3] + x * (r[4] - r[3]), r[1] + x * (r[2] - r[1])]).filter(([, p]) => p >= pmin && p <= pmax);
    if (pts.length < 2) continue;
    s += `<path d="${P(pts)}" fill="none" stroke="var(--tpi)" stroke-width=".7" opacity=".45"/>`;
    qualL.push([x, pts]);
  }
  s += `<path d="${P(domePts)}" fill="none" stroke="var(--dome)" stroke-width="1.6"/>`;

  // expected healthy cycle, then the measured cycle: compression and condensing red, expansion orange dashed,
  // evaporation blue; arrows in the middle; estimated segments dotted
  if (gh.length) s += `<path d="${P([...gh, gh[0]].map((q) => [q.h, q.p]))}" fill="none" stroke="var(--ghost)" stroke-width="2" stroke-dasharray="6 5"/>`;
  // a saved measurement to compare with (o.cmp), in the accent colour
  if (cm.length) s += `<path d="${P([...cm, cm[0]].map((q) => [q.h, q.p]))}" fill="none" stroke="var(--acc)" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round" opacity=".85"/>`;
  // ideal (isentropic) compression 1 → 2s, dashed, with its end point
  const p2s = o.p2s && ok(o.p2s) ? [X(o.p2s.h), Y(o.p2s.p)] : null;
  if (p2s) s += `<line x1="${ptXY[0][0].toFixed(1)}" y1="${ptXY[0][1].toFixed(1)}" x2="${p2s[0].toFixed(1)}" y2="${p2s[1].toFixed(1)}" stroke="var(--ise)" stroke-width="1.4" stroke-dasharray="4 3"/>`;
  const sw = compact ? 2.2 : 2.8;
  for (const [a, b, col, dash] of [[0, 1, "hot", ""], [1, 2, "hot", ""], [2, 3, "warm", "7 4"], [3, 0, "cold", ""]]) {
    const A = cyc[a], B = cyc[b], e = A.est || B.est;
    const [x0, y0, x1, y1] = [X(A.h), Y(A.p), X(B.h), Y(B.p)];
    const da = e ? `stroke-dasharray="${dash ? "7 4 1.5 4" : "1.5 5"}"` : dash ? `stroke-dasharray="${dash}"` : "";
    s += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)}L${((x0 + x1) / 2).toFixed(1)},${((y0 + y1) / 2).toFixed(1)}L${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="var(--${col})" stroke-width="${sw}" ${da} stroke-linecap="round" marker-mid="url(#ah${id})"/>`;
  }
  s += "</g>";

  // critical point, its label inside the dome
  if (pc <= pmax) {
    const cx = X(hc), cy = Y(pc);
    s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.6" fill="var(--ink)"><title>${esc(t("chart.crit"))} ${num(pc, 1)} bar</title></circle>`;
    if (!compact) {
      const txt = t("chart.crit"), w = tw(txt, 0.9);
      const pick = [[cx - w / 2, cy + 16 * k], [cx - w / 2, cy + 28 * k], [cx + 7, cy - 5], [cx - w - 7, cy - 5]].find(([x, y]) => inChart(lbox(x, y, w, 0.9)) && !hit(lbox(x, y, w, 0.9)));
      if (pick) { boxes.push(lbox(pick[0], pick[1], w, 0.9)); lab += `<text x="${pick[0].toFixed(1)}" y="${pick[1].toFixed(1)}" font-size="${(fs * 0.9).toFixed(1)}" fill="var(--mut)" ${halo}>${esc(txt)}</text>`; }
    }
  }

  // region names: two-phase in the middle of the cycle, liquid and vapour beside the dome
  const pe = Math.min(...cyc.map((q) => q.p)), pcy = Math.max(...cyc.map((q) => q.p));
  const pm = Math.sqrt(pe * pcy), xc = (Math.max(X(th.hLiqP(pm)), m.l) + Math.min(X(th.hVapP(pm)), W - m.r)) / 2;
  const tpTxt = t("chart.twoPhase"), tpW = tw(tpTxt, 1.1);
  boxes.push(lbox(xc - tpW / 2, Y(pm) - (compact ? 0 : 8), tpW, 1.1));
  lab += `<text x="${xc}" y="${Y(pm) - (compact ? 0 : 8)}" text-anchor="middle" font-size="${(fs * 1.1).toFixed(1)}" font-weight="700" fill="var(--tpi)" ${halo}>${esc(tpTxt)}</text>`;
  if (!compact) {
    const sub = t("chart.twoPhaseSub"), sw2 = tw(sub, 0.92);
    boxes.push(lbox(xc - sw2 / 2, Y(pm) + 10 * k, sw2, 0.92));
    lab += `<text x="${xc}" y="${Y(pm) + 10 * k}" text-anchor="middle" font-size="${(fs * 0.92).toFixed(1)}" fill="var(--tpi)" ${halo}>${esc(sub)}</text>`;
  }
  const pq = Math.min(pcy * 1.6, pc * 0.75);
  const lq = t("chart.liquid"), lw = tw(lq), xq = X(th.hLiqP(pq)) - 8 - lw;
  if (xq > m.l + 2 && !hit(lbox(xq, Y(pq), lw))) { boxes.push(lbox(xq, Y(pq), lw)); lab += `<text x="${xq.toFixed(1)}" y="${Y(pq).toFixed(1)}" font-size="${fs}" font-weight="600" fill="var(--cold)" ${halo}>${esc(lq)}</text>`; }
  const vq = t(compact ? "chart.vapourShort" : "chart.vapour"), vw = tw(vq), xv = X(th.hVapP(pq)) + 10;
  if (xv + vw < W - m.r && !hit(lbox(xv, Y(pq), vw))) { boxes.push(lbox(xv, Y(pq), vw)); lab += `<text x="${xv.toFixed(1)}" y="${Y(pq).toFixed(1)}" font-size="${fs}" font-weight="600" fill="var(--hot)" ${halo}>${esc(vq)}</text>`; }

  // isotherm labels: right of the dew point, else on the line from its top down; then the liquid side
  if (!compact) {
    const placed = [];
    const free = (x, y, w) => inChart(lbox(x, y, w)) && !hit(lbox(x, y, w)) && !placed.some(([px, py]) => Math.abs(px - x) < 40 * k && Math.abs(py - y) < 12 * k);
    const put = (x, y, w, txt, ic) => { placed.push([x, y]); boxes.push(lbox(x, y, w)); lab += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${fs}" fill="${ic}" ${halo}>${txt}</text>`; };
    for (const [T, vis, ic] of isoLab) {
      const txt = `${num(T)} °C`, w = tw(txt), cand = [];
      let hFrom = -Infinity;
      if (T <= tTop) { hFrom = th.hSatVap(T); cand.push([X(hFrom) + 6 * k, Y(th.pDew(T)) - 4 * k]); }
      for (const [h, p] of vis) if (h > hFrom && p <= pmax && p >= pmin && h >= hmin && h <= hmax) cand.push([X(h) + 4 * k, Math.max(Y(p), m.t + 12 * k) - 4 * k]);
      const pick = cand.find(([x, y]) => free(x, y, w));
      if (pick) put(pick[0], pick[1], w, txt, ic);
    }
    for (const [T, , ic] of isoLab) {
      if (T > tTop) continue;
      const txt = `${num(T)} °C`, w = tw(txt), hl = th.hLiq(T), pb = th.pBub(T);
      if (!Number.isFinite(hl) || !Number.isFinite(pb)) continue;
      const pick = [[X(hl) - w - 6 * k, Y(pb) - 4 * k], [X(hl) + 4 * k, m.t + 12 * k], [X(hl) - w - 4 * k, m.t + 12 * k]].find(([x, y]) => free(x, y, w));
      if (pick) put(pick[0], pick[1], w, txt, ic);
    }
    for (const [x, pts] of qualL) {
      const txt = `x ${num(x, 1)}`, w = tw(txt, 0.88);
      const pick = pts.slice(0, 6).map(([h, p]) => [X(h) + 3, Y(p) - 3]).find(([lx, ly]) => inChart(lbox(lx, ly, w, 0.88)) && !hit(lbox(lx, ly, w, 0.88)));
      if (pick) { boxes.push(lbox(pick[0], pick[1], w, 0.88)); lab += `<text x="${pick[0].toFixed(1)}" y="${pick[1].toFixed(1)}" font-size="${(fs * 0.88).toFixed(1)}" fill="var(--tpi)" ${halo}><title>${esc(t("chart.qx"))}</title>${txt}</text>`; }
    }
    for (const [, pts, txt, col] of famL) {
      const w = tw(txt, 0.88);
      const pick = [...pts].reverse().slice(0, 8).map(([h, p]) => [Math.max(m.l + 2, Math.min(W - m.r - w - 2, X(h) - w - 3)), Y(p) + 11 * k])
        .find(([x, y]) => inChart(lbox(x, y, w, 0.88)) && !hit(lbox(x, y, w, 0.88)));
      if (pick) { boxes.push(lbox(pick[0], pick[1], w, 0.88)); lab += `<text x="${pick[0].toFixed(1)}" y="${pick[1].toFixed(1)}" font-size="${(fs * 0.88).toFixed(1)}" fill="${col}" ${halo}>${esc(txt)}</text>`; }
    }
  }

  // annotations next to the points
  for (const a of o.ann || []) {
    const q = cyc[a.i], x = X(q.h) + (a.dx || 0) * k, y = Y(q.p) + (a.dy || 0) * k;
    const c = a.s === "ok" ? "var(--ok)" : a.s === "warn" ? "var(--warn)" : a.s === "bad" ? "var(--bad)" : "var(--mut)";
    const w = tw(a.txt, 1.05) + 16, h = 22 * k, ax = Math.min(Math.max(x - (a.anchor === "end" ? w : 0), m.l + 2), W - m.r - w);
    lab += `<g><rect x="${ax.toFixed(1)}" y="${(y - 13 * k).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="var(--panel)" stroke="${c}" stroke-width="1.5"/><text x="${(ax + 8).toFixed(1)}" y="${(y + 2 * k).toFixed(1)}" font-size="${fs}" font-weight="600" fill="${c}">${esc(a.txt)}</text></g>`;
  }
  if (p2s) {
    s += `<circle cx="${p2s[0].toFixed(1)}" cy="${p2s[1].toFixed(1)}" r="3.2" fill="var(--ise)"><title>${esc(t("ph.p2sTitle"))}</title></circle>`;
    const w = tw("2s"), pick = [[p2s[0] - 5 - w, p2s[1] - 6 * k], [p2s[0] - 5 - w, p2s[1] + 14 * k], [p2s[0] + 5, p2s[1] + 14 * k]].find(([x, y]) => !hit(lbox(x, y, w)));
    if (pick) { boxes.push(lbox(pick[0], pick[1], w)); lab += `<text x="${pick[0].toFixed(1)}" y="${pick[1].toFixed(1)}" font-size="${fs}" font-weight="600" fill="var(--ise)" ${halo}>2s</text>`; }
  }
  s += `<g>${lab}</g><g class="phcur" pointer-events="none"></g>`;

  // points last, on top of everything
  for (const q of cyc) {
    const x = X(q.h), y = Y(q.p), sel = o.sel === q.n, name = t("chart.p" + q.n), r = (compact ? 9 : 12) * Math.min(k, 1.15);
    s += `<g class="pt" data-pt="${q.n}" ${o.interactive ? 'tabindex="0" role="button"' : ""} aria-label="${esc(t("chart.point", { n: String(q.n), name }))}"><circle cx="${x}" cy="${y}" r="22" fill="transparent"/>` +
      `<circle class="ring" cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="${q.est ? "var(--panel)" : "var(--cyc)"}" stroke="${sel ? "var(--acc)" : "var(--cyc)"}" stroke-width="${sel ? 3.5 : 2}" ${q.est ? 'stroke-dasharray="3 3"' : ""}/>` +
      `<text x="${x}" y="${y + 4.5 * Math.min(k, 1.15)}" text-anchor="middle" font-size="${((compact ? 11 : 13) * Math.min(k, 1.15)).toFixed(1)}" font-weight="700" fill="${q.est ? "var(--cyc)" : "var(--panel)"}" style="pointer-events:none">${q.n}</text></g>`;
  }
  svg.innerHTML = s;
  // geometry for picking a spot on the chart (phexplain.js), in screen coordinates
  const scr = (pts) => pts.map(([h, p]) => [X(h), Y(p)]);
  // a line cut exactly at the chart's edges, so a pick and its highlight reach the edge; runs inside are
  // separated by null
  const clip = (pts) => {
    const [x0, x1, y0, y1] = [m.l, W - m.r, m.t, H - m.b], out = [];
    for (let n = 1; n < pts.length; n++) {
      const [ax, ay] = pts[n - 1], [bx, by] = pts[n], dx = bx - ax, dy = by - ay;
      let t0 = 0, t1 = 1, ok = true;
      for (const [pp, qq] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
        if (pp === 0) { if (qq < 0) ok = false; continue; }
        const r = qq / pp;
        if (pp < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
      }
      if (!ok || t0 > t1) { if (out.length && out[out.length - 1]) out.push(null); continue; }
      const a = [ax + t0 * dx, ay + t0 * dy], b = [ax + t1 * dx, ay + t1 * dy], last = out[out.length - 1];
      if (!last || Math.hypot(last[0] - a[0], last[1] - a[1]) > 0.5) { if (last) out.push(null); out.push(a); }
      out.push(b);
    }
    while (out.length && !out[out.length - 1]) out.pop();
    return out;
  };
  const famPts = (list) => list.map(([v, pts]) => ({ v, pts: clip(scr(pts)) })).filter((f) => f.pts.length > 1);
  return {
    X, Y, W, H, m, th, cyc,
    Xi: (x) => hmin + ((x - m.l) / (W - m.l - m.r)) * (hmax - hmin),
    Yi: (y) => Math.exp(Math.log(pmin) + ((H - m.b - y) / (H - m.t - m.b)) * (Math.log(pmax) - Math.log(pmin))),
    pts: { p1: ptXY[0], p2: ptXY[1], p3: ptXY[2], p4: ptXY[3], ...(p2s ? { p2s } : {}) },
    lvls, crit: pc <= pmax ? [X(hc), Y(pc)] : null,
    liq: clip(scr([...liq, d.crit])), vap: clip(scr([d.crit, ...vap])),
    fams: { iso: famPts(isoList), ise: famPts((d.ise || []).filter(() => fam.ise)), isd: famPts((d.isd || []).filter(() => fam.isd)), qual: famPts(qualL) },
  };
}

