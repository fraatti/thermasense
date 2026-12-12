/* log p-h chart as SVG: saturation dome with the two-phase region shaded and named, isotherms every
 * 20 K, the measured cycle (dashed where estimated), the expected healthy cycle behind it, uncertainty
 * bands for estimated pressures and annotations next to the points. Drawn at the element's width. */
import { t } from "../i18n/i18n.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** o: { th, cycle: [{n,h,p,est}], ghost: [{h,p}], bands: [[pLo,pHi]], ann: [{i,txt,s,dx,dy,anchor}],
 *       interactive, sel, compact, id } -> { X, Y } coordinate functions. */
export function drawPH(svg, o) {
  const W = svg.clientWidth || 600, compact = o.compact || W < 520;
  const H = Math.round(W < 600 ? Math.max(300, W * 0.95) : Math.max(260, Math.min(W * 0.66, 540)));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("height", H);
  const th = o.th, cyc = o.cycle, gh = [...(o.ghost || [])];
  const ok = (q) => Number.isFinite(q.h) && Number.isFinite(q.p) && q.p > 0;
  if (!cyc.every(ok)) { svg.innerHTML = ""; return { X: () => NaN, Y: () => NaN }; }
  if (!gh.every(ok)) gh.length = 0;
  const all = [...cyc, ...gh];
  const pmin = Math.min(...all.map((q) => q.p)) * 0.55, pmax = Math.max(Math.max(...all.map((q) => q.p)) * 1.9, th.d.crit[1] * 1.12);
  const hmin = Math.min(...all.map((q) => q.h)) - 25, hmax = Math.max(...all.map((q) => q.h)) + (compact ? 25 : 45);
  const m = { l: compact ? 36 : 46, r: 12, t: compact ? 12 : 24, b: compact ? 28 : 36 };
  const X = (h) => m.l + ((h - hmin) / (hmax - hmin)) * (W - m.l - m.r);
  const Y = (p) => H - m.b - ((Math.log(p) - Math.log(pmin)) / (Math.log(pmax) - Math.log(pmin))) * (H - m.t - m.b);
  const P = (pts) => pts.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + "," + Y(q[1]).toFixed(1)).join("");
  const id = o.id || "c";
  let s = `<defs><clipPath id="cp${id}"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>`;
  for (const p of [0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 70].filter((p) => p > pmin && p < pmax))
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${Y(p) + 4}" text-anchor="end" font-size="12" fill="var(--mut)">${p}</text>`;
  const step = hmax - hmin > 300 ? 100 : 50;
  for (let h = Math.ceil(hmin / step) * step; h < hmax; h += step)
    s += `<line y1="${m.t}" y2="${H - m.b}" x1="${X(h)}" x2="${X(h)}" stroke="var(--grid)"/><text x="${X(h)}" y="${H - m.b + 16}" text-anchor="middle" font-size="12" fill="var(--mut)">${h}</text>`;
  if (!compact) s += `<text x="${W - m.r}" y="${H - 4}" text-anchor="end" font-size="12" fill="var(--mut)">${esc(t("chart.axisH"))}</text><text x="4" y="12" font-size="12" fill="var(--mut)">${esc(t("chart.axisP"))}</text>`;
  s += `<g clip-path="url(#cp${id})">`;
  for (const b of o.bands || []) s += `<rect x="${m.l}" width="${W - m.l - m.r}" y="${Y(b[1])}" height="${Math.max(1, Y(b[0]) - Y(b[1]))}" fill="var(--acc)" opacity=".09"/>`;
  for (const [T, pts] of th.d.iso) {
    if (T % 20) continue;
    s += `<path d="${P(pts)}" fill="none" stroke="var(--iso)" stroke-width="1"/>`;
    const lab = pts.filter((q) => q[1] > pmin && q[1] < pmax && q[0] < hmax - 8).pop();
    if (lab && !compact) s += `<text x="${X(lab[0]) + 3}" y="${Y(lab[1]) - 3}" font-size="11" fill="var(--mut)">${T} °C</text>`;
  }
  const sat = th.sat.filter((r) => r[2] > pmin * 0.8);
  const dome = `${P(sat.map((r) => [r[3], r[1]]))}L${X(th.d.crit[0])},${Y(th.d.crit[1])}${P(sat.map((r) => [r[4], r[2]]).reverse()).replace("M", "L")}Z`;
  s += `<path d="${dome}" fill="var(--tp)" stroke="var(--dome)" stroke-width="1.6"/>`;
  // region names
  const pe = Math.min(...cyc.map((q) => q.p)), pc = Math.max(...cyc.map((q) => q.p)), fs = compact ? 11 : 13;
  const halo = 'paint-order="stroke" stroke="var(--panel)" stroke-width="4" stroke-linejoin="round"';
  const pm = Math.sqrt(pe * pc), xc = (Math.max(X(th.hLiqP(pm)), m.l) + Math.min(X(th.hVapP(pm)), W - m.r)) / 2;
  s += `<text x="${xc}" y="${Y(pm) - (compact ? 0 : 8)}" text-anchor="middle" font-size="${fs + 1}" font-weight="700" fill="var(--tpi)" ${halo}>${esc(t("chart.twoPhase"))}</text>`;
  if (!compact) s += `<text x="${xc}" y="${Y(pm) + 10}" text-anchor="middle" font-size="12" fill="var(--tpi)" ${halo}>${esc(t("chart.twoPhaseSub"))}</text>`;
  const pq = Math.min(pc * 1.7, th.d.crit[1] * 0.8), xq = X(th.hLiqP(pq)) - 8;
  if (xq > m.l + 44) s += `<text x="${xq}" y="${Y(pq)}" text-anchor="end" font-size="${fs}" font-weight="600" fill="var(--mut)" ${halo}>${esc(t("chart.liquid"))}</text>`;
  s += `<text x="${X(th.hVapP(pq)) + 10}" y="${Y(pq)}" font-size="${fs}" font-weight="600" fill="var(--mut)" ${halo}>${esc(t(compact ? "chart.vapourShort" : "chart.vapour"))}</text>`;
  if (gh.length) s += `<path d="${P([...gh, gh[0]].map((q) => [q.h, q.p]))}" fill="none" stroke="var(--ghost)" stroke-width="2" stroke-dasharray="6 5"/>`;
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
    const A = cyc[a], B = cyc[b], e = A.est || B.est;
    s += `<line x1="${X(A.h)}" y1="${Y(A.p)}" x2="${X(B.h)}" y2="${Y(B.p)}" stroke="var(--cyc)" stroke-width="${compact ? 2.2 : 2.8}" ${e ? 'stroke-dasharray="7 5"' : ""} stroke-linecap="round"/>`;
  }
  s += "</g>";
  for (const a of o.ann || []) {
    const q = cyc[a.i], x = X(q.h) + (a.dx || 0), y = Y(q.p) + (a.dy || 0);
    const c = a.s === "ok" ? "var(--ok)" : a.s === "warn" ? "var(--warn)" : a.s === "bad" ? "var(--bad)" : "var(--mut)";
    const w = a.txt.length * 6.9 + 16, ax = Math.min(Math.max(x - (a.anchor === "end" ? w : 0), m.l + 2), W - m.r - w);
    s += `<g><rect x="${ax}" y="${y - 13}" width="${w}" height="22" rx="11" fill="var(--panel)" stroke="${c}" stroke-width="1.5"/><text x="${ax + 8}" y="${y + 2}" font-size="12" font-weight="600" fill="${c}">${esc(a.txt)}</text></g>`;
  }
  for (const q of cyc) {
    const x = X(q.h), y = Y(q.p), sel = o.sel === q.n, name = t("chart.p" + q.n);
    s += `<g class="pt" data-pt="${q.n}" ${o.interactive ? 'tabindex="0" role="button"' : ""} aria-label="${esc(t("chart.point", { n: String(q.n), name }))}"><circle cx="${x}" cy="${y}" r="22" fill="transparent"/>` +
      `<circle class="ring" cx="${x}" cy="${y}" r="${compact ? 9 : 12}" fill="${q.est ? "var(--panel)" : "var(--cyc)"}" stroke="${sel ? "var(--acc)" : "var(--cyc)"}" stroke-width="${sel ? 3.5 : 2}" ${q.est ? 'stroke-dasharray="3 3"' : ""}/>` +
      `<text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="${compact ? 11 : 13}" font-weight="700" fill="${q.est ? "var(--cyc)" : "var(--panel)"}" style="pointer-events:none">${q.n}</text></g>`;
  }
  svg.innerHTML = s;
  return { X, Y };
}
