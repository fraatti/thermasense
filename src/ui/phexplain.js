/* Picking a spot on the p-h chart: the nearest point, segment, level, curve or line is highlighted and explained,
 * with a crosshair and the state at the spot (p, h, T, x, s, ρ). Ported from the HA card's _phExplain.
 * sel = { x, y, fresh, id, u } in chart coordinates; a fresh pick finds the feature, later redraws follow it. */
import { t, fmt } from "../i18n/i18n.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const segOf = { s12: ["p1", "p2"], s23: ["p2", "p3"], s34: ["p3", "p4"], s41: ["p4", "p1"], s12s: ["p1", "p2s"] };

// distance from (x, y) to a segment, and the closest point on it as a fraction u along it
const proj = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const u = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
  return { d: Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy), u, x: a[0] + u * dx, y: a[1] + u * dy };
};
const polyNear = (pts, x, y) => {
  let best = { d: Infinity };
  for (let k = 1; k < pts.length; k++) { if (!pts[k - 1] || !pts[k]) continue; const q = proj(x, y, pts[k - 1], pts[k]); if (q.d < best.d) best = q; }
  return best;
};

/** Cycle quantities per kg used by the texts, the point table and the energy balance. */
export function cycleNumbers(c, p2s) {
  const [q1, q2, q3, q4] = c.pts, th = c.th;
  const hl = th.hLiqP(c.p1), hv = th.hVapP(c.p1);
  const w = q2.h - q1.h, ws = p2s ? p2s.h - q1.h : NaN;
  return {
    w, ws, qc: q2.h - q3.h, q0: q1.h - q4.h, x4: (q4.h - hl) / (hv - hl), eta: ws / w,
    cop: (q2.h - q3.h) / w, rho1: th.dVap(c.p1, q1.T),
  };
}

export function explain(G, c, p2s, sel, svg, box) {
  const cur = svg.querySelector(".phcur");
  if (!box) return;
  if (!G || !cur || !sel) {
    if (cur) cur.innerHTML = "";
    box.innerHTML = `<span class="hint">${esc(t("chart.hint"))}</span>`;
    return;
  }
  const { m, W, H, th } = G, P = G.pts;
  const famOf = (id) => { const [, k, v] = id.split(":"); return (G.fams[k] || []).find((fl) => String(fl.v) === v); };
  let x = Math.max(m.l, Math.min(W - m.r, sel.x)), y = Math.max(m.t, Math.min(H - m.b, sel.y));
  let id = null;
  if (sel.fresh) {
    // a new pick: the nearest feature, in order of importance
    sel.fresh = false;
    const lab = G.lvls.find((l) => l.box && x >= l.box[0] && x <= l.box[2] && y >= l.box[1] && y <= l.box[3]);
    const near = Object.entries(P).map(([k, q]) => [k, Math.hypot(x - q[0], y - q[1])]).sort((a, b) => a[1] - b[1])[0];
    const seg = Object.entries(segOf).filter(([, [a, b]]) => P[a] && P[b]).map(([k, [a, b]]) => [k, proj(x, y, P[a], P[b])]).sort((a, b) => a[1].d - b[1].d)[0];
    if (lab) id = "lvl:" + lab.cls;
    else if (near && near[1] <= 11) id = "pt:" + near[0];
    else if (seg && seg[1].d <= 6) { id = "seg:" + seg[0]; sel.u = seg[1].u; }
    else {
      const cand = [];
      for (const l of G.lvls) cand.push([Math.abs(y - l.y), "lvl:" + l.cls]);
      if (G.crit) cand.push([Math.hypot(x - G.crit[0], y - G.crit[1]) - 3, "crit"]);
      cand.push([polyNear(G.liq, x, y).d, "liq"], [polyNear(G.vap, x, y).d, "vap"]);
      for (const [k, list] of Object.entries(G.fams)) for (const fl of list) cand.push([polyNear(fl.pts, x, y).d + 0.5, `fam:${k}:${fl.v}`]);
      const best = cand.sort((a, b) => a[0] - b[0])[0];
      if (best && best[0] <= 5) id = best[1];
    }
    sel.id = id;
  } else if (sel.id) {
    // after a redraw (new values, resize) the picked feature has moved: follow it
    id = sel.id;
    const [kind, key] = id.split(":");
    let at = null;
    if (kind === "pt") at = P[key];
    else if (kind === "seg") { const [a, b] = segOf[key]; if (P[a] && P[b]) at = [P[a][0] + (sel.u ?? 0.5) * (P[b][0] - P[a][0]), P[a][1] + (sel.u ?? 0.5) * (P[b][1] - P[a][1])]; }
    else if (kind === "lvl") { const l = G.lvls.find((q) => q.cls === key); if (l) at = [x, l.y]; }
    else if (kind === "crit") at = G.crit;
    else if (kind === "liq" || kind === "vap") { const q = polyNear(G[kind], x, y); if (Number.isFinite(q.d)) at = [q.x, q.y]; }
    else if (kind === "fam") { const fl = famOf(id); if (fl) { const q = polyNear(fl.pts, x, y); at = [q.x, q.y]; } }
    if (at) [x, y] = at;
    else id = sel.id = null; // gone (point 2s missing, a line family switched off)
    sel.x = x;
    sel.y = y;
  }
  const n = cycleNumbers(c, p2s), f = (v, d = 1) => fmt(v, d);
  const vals = { sh: f(c.f.sh), sc: f(c.f.sc), x: f(n.x4, 2), w: f(n.w, 0), qc: f(n.qc, 0), q0: f(n.q0, 0), ws: f(n.ws, 0), eta: f(n.eta * 100, 0), p: f(th.d.crit[1]) };
  const fill = (s, o) => esc(s).replace(/\{(\w+)\}/g, (_, k) => (k in o ? esc(o[k]) : ""));
  const hl = (pts) => `<path d="${pts.map((q, k) => (q ? `${k && pts[k - 1] ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}` : "")).join("")}" class="phhl"/>`;
  let title = "", text = "", mark = "";
  if (id) {
    const [kind, key] = id.split(":");
    if (kind === "pt") {
      text = fill(t("ph." + key), vals);
      mark = `<circle cx="${P[key][0].toFixed(1)}" cy="${P[key][1].toFixed(1)}" r="${key === "p2s" ? 7 : 16}" class="phhlc"/>`;
    } else if (kind === "seg") {
      title = key === "s12s" ? "1 → 2s" : `${key[1]} → ${key[2]}`;
      text = fill(t("ph." + key), vals);
      mark = hl([P[segOf[key][0]], P[segOf[key][1]]]);
    } else if (kind === "lvl") {
      const l = G.lvls.find((q) => q.cls === key);
      title = esc(`${l.name} ${f(l.T)} °C`);
      text = fill(t("ph." + l.cls), { name: l.name });
      mark = hl([[m.l, l.y], [W - m.r, l.y]]);
    } else if (kind === "crit") {
      text = fill(t("ph.crit"), vals);
      mark = `<circle cx="${G.crit[0].toFixed(1)}" cy="${G.crit[1].toFixed(1)}" r="7" class="phhlc"/>`;
    } else if (kind === "liq" || kind === "vap") {
      text = esc(t("ph." + kind));
      mark = hl(G[kind]);
    } else if (kind === "fam") {
      const fl = famOf(id);
      const v = key === "ise" ? f(fl.v, 2) : key === "qual" ? f(fl.v, 1) : f(fl.v, 0);
      text = fill(t("ph." + key), { v });
      mark = hl(fl.pts);
    }
  }
  // the state at the spot
  const p = G.Yi(y), h = G.Xi(x), s = th.stateAt(p, h);
  if (!text) title = esc(t(s.ph === "liq" ? "ph.r_liq" : s.ph === "two" ? "ph.r_two" : "ph.r_vap"));
  const read = [`p ${f(p, 2)} bar(a)`, `h ${f(h, 0)} kJ/kg`, Number.isFinite(s.T) ? `T ${f(s.T)} °C` : "", s.ph === "two" ? `x ${f(s.x, 2)}` : "",
    s.ph === "vap" && Number.isFinite(s.s) ? `s ${f(s.s, 3)} kJ/(kg·K)` : "", s.ph === "vap" && Number.isFinite(s.rho) ? `ρ ${f(s.rho, 1)} kg/m³` : ""].filter(Boolean).join(" · ");
  cur.innerHTML = `${mark}<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${m.t}" y2="${H - m.b}" class="phx"/><line x1="${m.l}" x2="${W - m.r}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="phx"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" class="phxd"/>`;
  box.innerHTML = `<button type="button" class="x phclr" data-ph="clear" title="${esc(t("ph.clear"))}" aria-label="${esc(t("ph.clear"))}">×</button>${title ? `<b>${title}</b> ` : ""}${text}<div class="phread">${read}</div>`;
}

/** Point table (p, T, h) and the energy balance per kg. */
export function pointTable(c, p2s) {
  const n = cycleNumbers(c, p2s), f = (v, d = 1) => fmt(v, d);
  const rows = [...c.pts.slice(0, 2).map((q) => [String(q.n), q]), ...(p2s ? [["2s", { ...p2s, est: c.pts[0].est }]] : []), ...c.pts.slice(2).map((q) => [String(q.n), q])];
  const tr = ([k, q]) => `<tr${q.est ? ' class="est"' : ""}><th>${k}</th><td>${f(q.p, 2)}</td><td>${f(q.T)}</td><td>${f(q.h, 0)}</td></tr>`;
  const bal = [["x_qc", n.qc, 0, "kJ/kg"], ["x_q0", n.q0, 0, "kJ/kg"], ["x_w", n.w, 0, "kJ/kg"], ["x_w_s", n.ws, 0, "kJ/kg"],
    ["etaIs", n.eta * 100, 0, "%", t("ph.etaNote")], ["x_rho1", n.rho1, 1, "kg/m³"], ["x_cop", n.cop, 2, "", t("ph.x_cop_note")]]
    .filter((r) => Number.isFinite(r[1]))
    .map(([k, v, d, u, note]) => `<tr${note ? ` title="${esc(note)}"` : ""}><th>${esc(t("ph." + k))}</th><td>${f(v, d)}${u ? " " + u : ""}</td></tr>`).join("");
  return `<div class="phtabs"><table class="pttab"><caption>${esc(t("ph.pts"))}</caption><thead><tr><th>${esc(t("ph.pt"))}</th><th>p bar(a)</th><th>T °C</th><th>h kJ/kg</th></tr></thead><tbody>${rows.map(tr).join("")}</tbody></table>` +
    `<table class="baltab"><caption>${esc(t("ph.x_bal"))}</caption><tbody>${bal}</tbody></table></div>` +
    `<p class="note">${esc(t("ph.x_cop_note"))}. ${c.pts[1].est ? esc(t("ph.etaNote")) + "." : ""}</p>`;
}
