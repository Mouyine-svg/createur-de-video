/* Moteur de dessin du personnage (silhouette blanche + projecteur). Aucune image externe. */
import { D2R, BASE, P, clone, BYID } from './shared/poses.js';

export const lerp = (a, b, u) => a + (b - a) * u;
export function lerpObj(a, b, u) {
  if (typeof a === 'number') return lerp(a, b, u);
  if (Array.isArray(a)) return a.map((v, i) => lerpObj(v, b[i], u));
  const o = {};
  for (const k in a) o[k] = lerpObj(a[k], b[k] === undefined ? a[k] : b[k], u);
  return o;
}
export const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const ang = (p, q) => Math.atan2(q.x - p.x, q.y - p.y);
function lerpAng(a, b, w) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * w; }

/* ---------- États (une pose = un état pour 1 ou 2 personnages) ---------- */
export function statesFor(pose, mode) {
  const n = mode === 'c' ? 2 : 1;
  if (mode === 'c' && pose.couple) {
    return pose.couple.map((f) => ({
      figs: [{ p: clone(f.m), dir: f.dm ?? 1 }, { p: clone(f.f), dir: f.df ?? 1 }],
      dx: f.dx, sp: f.sp || 0, bench: f.bench || 0, energy: 1,
      ik: f.ik ? { type: f.ik, w: 1 } : { type: null, w: 0 },
    }));
  }
  return pose.frames.map((fr) => ({
    figs: Array.from({ length: n }, () => ({ p: clone(fr), dir: 1 })),
    dx: n === 2 ? (pose.cdx || 0.6) : 0, sp: pose.sp || 0, bench: pose.prop ? 1 : 0, energy: 1,
    ik: { type: null, w: 0 },
  }));
}
export const neutralState = (mode) => statesFor(BYID.stand, mode)[0];

/* Petite variation d'une pose (le personnage « vit » pendant qu'il parle). */
export function variant(state, s, amount = 1) {
  const o = clone(state);
  if (o.ik && o.ik.type) return o; // poses de couple collées : on ne touche pas aux bras
  o.figs.forEach((f, i) => {
    const sg = i % 2 ? -s : s, a = amount;
    f.p.aF[0] += sg * 9 * a; f.p.aF[1] -= sg * 8 * a;
    f.p.aB[0] -= sg * 7 * a; f.p.aB[1] += sg * 4 * a;
    f.p.head += sg * 3.5 * a; f.p.tor += sg * 1.2 * a;
  });
  return o;
}

export function interp(a, b, u) {
  const s = {
    figs: a.figs.map((f, i) => ({ p: lerpObj(f.p, b.figs[i].p, u), dir: lerp(f.dir, b.figs[i].dir, u) })),
    dx: lerp(a.dx, b.dx, u), sp: lerp(a.sp, b.sp, u), bench: lerp(a.bench, b.bench, u),
    energy: lerp(a.energy ?? 1, b.energy ?? 1, u),
  };
  const ta = a.ik.type, wa = a.ik.w, tb = b.ik.type, wb = b.ik.w;
  if (ta === tb || !ta || !tb) s.ik = { type: tb || ta, w: lerp(wa, wb, u) };
  else s.ik = u < 0.5 ? { type: ta, w: wa * (1 - 2 * u) } : { type: tb, w: wb * (2 * u - 1) };
  return s;
}

/* ---------- Squelette ---------- */
const L = { head: 0.055, neck: 0.028, torso: 0.30, ua: 0.17, fa: 0.16, th: 0.24, sh: 0.24, foot: 0.06 };
const GENDERS = { m: ['m'], f: ['f'], c: ['m', 'f'] };

function buildFig(fig, g, i, n, dx, S0, cx0, gy, t, en) {
  const S = S0 * (g === 'f' ? 0.94 : 1), p = fig.p, dir = fig.dir;
  const cx = cx0 + (i - (n - 1) / 2) * dx * S0;
  const ph = i * 1.7;
  // mouvements continus : respiration, balancement, bras qui vivent, hochement, salut
  const bob = Math.sin(t * 2.4 + ph) * 0.8 + Math.sin(t * 1.1 + ph) * 0.9 * en;
  const headIdle = Math.sin(t * 1.7 + ph) * 2.2 * en + Math.sin(t * 7.5 + ph) * 9 * p.nod;
  const aF = [p.aF[0] + Math.sin(t * 1.9 + ph) * 2.6 * en, p.aF[1] + Math.sin(t * 2.3 + ph) * 2.2 * en + Math.sin(t * 9) * 22 * p.wave];
  const aB = [p.aB[0] + Math.sin(t * 1.6 + ph + 1) * 2.4 * en, p.aB[1] + Math.sin(t * 2.1 + ph + 2) * 2 * en];
  const tr = (p.tor + bob) * D2R, td = { x: Math.sin(tr), y: -Math.cos(tr) };
  const sh0 = { x: td.x * L.torso, y: td.y * L.torso };
  const hr = (p.tor + bob + p.head + headIdle) * D2R, hd = { x: Math.sin(hr), y: -Math.cos(hr) };
  const hc = { x: sh0.x + hd.x * (L.neck + L.head), y: sh0.y + hd.y * (L.neck + L.head) };
  const leg = (l) => {
    const a = l[0] * D2R, b = (l[0] - l[1]) * D2R;
    const k = { x: Math.sin(a) * L.th, y: Math.cos(a) * L.th };
    const an = { x: k.x + Math.sin(b) * L.sh, y: k.y + Math.cos(b) * L.sh };
    const th2 = l[0] - l[1], bl = smooth((Math.abs(th2) - 30) / 40);
    const fa = (th2 + 90 * (1 - bl)) * D2R;
    return { k, an, ft: { x: an.x + Math.sin(fa) * L.foot, y: an.y + Math.cos(fa) * L.foot }, dirv: { x: Math.sin(a), y: Math.cos(a) } };
  };
  const lF = leg(p.lF), lB = leg(p.lB);
  const sa = { x: sh0.x - td.x * 0.025, y: sh0.y - td.y * 0.025 - p.shr * 0.03 };
  const arm = (a) => {
    const a0 = a[0] * D2R, a1 = (a[0] + a[1]) * D2R;
    const E = { x: sa.x + Math.sin(a0) * L.ua, y: sa.y + Math.cos(a0) * L.ua };
    return { E, H: { x: E.x + Math.sin(a1) * L.fa, y: E.y + Math.cos(a1) * L.fa } };
  };
  const aFa = arm(aF), aBa = arm(aB);
  let m = Math.max(0, lF.k.y, lF.an.y, lF.ft.y, lB.k.y, lB.an.y, lB.ft.y, sh0.y, hc.y + L.head);
  if (p.hg > 0.5) m = Math.max(m, aFa.H.y, aBa.H.y);
  const ys = gy - (m + 0.025) * S - p.air * S;
  const Wp = (q) => ({ x: cx + dir * q.x * S, y: ys + q.y * S });
  const f = {
    g, S, dir, Wp, num: p.num,
    hip: Wp({ x: 0, y: 0 }), sa: Wp(sa), hc: Wp(hc),
    lF: { k: Wp(lF.k), an: Wp(lF.an), ft: Wp(lF.ft) }, lB: { k: Wp(lB.k), an: Wp(lB.an), ft: Wp(lB.ft) },
    F: { E: Wp(aFa.E), H: Wp(aFa.H) }, B: { E: Wp(aBa.E), H: Wp(aBa.H) },
  };
  const perp = { x: -td.y, y: td.x };
  const sw = g === 'f' ? 0.062 : 0.088, hw = g === 'f' ? 0.07 : 0.062;
  f.torso = [{ x: sh0.x + perp.x * sw, y: sh0.y + perp.y * sw }, { x: sh0.x - perp.x * sw, y: sh0.y - perp.y * sw },
    { x: -perp.x * hw, y: -perp.y * hw }, { x: perp.x * hw, y: perp.y * hw }].map(Wp);
  if (g === 'f') {
    const aa = Math.atan2(lF.dirv.x + lB.dirv.x, lF.dirv.y + lB.dirv.y);
    const dv = { x: Math.sin(aa), y: Math.cos(aa) }, pv = { x: Math.cos(aa), y: -Math.sin(aa) };
    const top = { x: td.x * 0.07, y: td.y * 0.07 };
    f.skirt = [{ x: top.x + perp.x * 0.066, y: top.y + perp.y * 0.066 }, { x: top.x - perp.x * 0.066, y: top.y - perp.y * 0.066 },
      { x: dv.x * 0.2 - pv.x * 0.13, y: dv.y * 0.2 - pv.y * 0.13 }, { x: dv.x * 0.2 + pv.x * 0.13, y: dv.y * 0.2 + pv.y * 0.13 }].map(Wp);
    const rot = (x, y) => ({ x: hc.x + x * Math.cos(hr) - y * Math.sin(hr), y: hc.y + x * Math.sin(hr) + y * Math.cos(hr) });
    const sway = Math.sin(t * 3 + i) * 0.018;
    f.hair = { a: Wp(rot(-0.035, -0.015)), c: Wp(rot(-0.13, -0.06)), e: Wp(rot(-0.15 + sway, 0.11)), bun: Wp(rot(-0.045, -0.02)) };
  }
  return f;
}

/* ---------- Cinématique inverse (couples : main dans la main, câlin…) ---------- */
function ik2(Sp, T, l1, l2) {
  const dx = T.x - Sp.x, dy = T.y - Sp.y, d = Math.hypot(dx, dy);
  const dd = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(d, l1 + l2 - 1e-3));
  const base = Math.atan2(dy, dx), a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd))));
  const c = (s) => ({ x: Sp.x + l1 * Math.cos(base + s * a), y: Sp.y + l1 * Math.sin(base + s * a) });
  const e1 = c(1), e2 = c(-1), E = e1.y > e2.y ? e1 : e2;
  const u = { x: dx / (d || 1), y: dy / (d || 1) };
  return { E, H: { x: Sp.x + u.x * dd, y: Sp.y + u.y * dd } };
}
function solveArm(sk, which, T, w) {
  const cur = sk[which];
  if (!T || w <= 0) return cur;
  const l1 = L.ua * sk.S, l2 = L.fa * sk.S, Sp = sk.sa;
  const r = ik2(Sp, T, l1, l2);
  const a1 = lerpAng(ang(Sp, cur.E), ang(Sp, r.E), w), a2 = lerpAng(ang(cur.E, cur.H), ang(r.E, r.H), w);
  const E = { x: Sp.x + Math.sin(a1) * l1, y: Sp.y + Math.cos(a1) * l1 };
  return { E, H: { x: E.x + Math.sin(a2) * l2, y: E.y + Math.cos(a2) * l2 } };
}
function ikTargets(type, sk) {
  const m = sk[0], f = sk[1];
  if (!f || !type) return null;
  const S = m.S;
  switch (type) {
    case 'hold': { const mid = { x: (m.sa.x + f.sa.x) / 2, y: (m.sa.y + f.sa.y) / 2 + 0.24 * S }; return [{ F: mid }, { B: mid }]; }
    case 'reach': { const mid = { x: (m.sa.x + f.sa.x) / 2, y: (m.sa.y + f.sa.y) / 2 + 0.14 * S }; return [{ F: mid }, { F: mid }]; }
    case 'hug': {
      const fb = -f.dir * 0.085 * S, mb = -m.dir * 0.085 * S;
      return [{ F: { x: f.sa.x + fb, y: f.sa.y + 0.06 * S }, B: { x: f.sa.x + fb, y: f.sa.y + 0.15 * S } },
        { F: { x: m.sa.x + mb, y: m.sa.y + 0.06 * S }, B: { x: m.sa.x + mb, y: m.sa.y + 0.15 * S } }];
    }
    case 'comfort': return [{ F: { x: f.sa.x - f.dir * 0.02 * S, y: f.sa.y + 0.04 * S } }, {}];
  }
  return null;
}

function drawFig(ctx, f, grow) {
  const S = f.S, w = (v) => v * S + grow;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const seg = (a, b, wd) => { ctx.lineWidth = w(wd); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  const poly = (pts) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.lineWidth = grow + 3; ctx.fill(); ctx.stroke(); };
  const lw = f.g === 'f' ? 0.062 : 0.072, aw = f.g === 'f' ? 0.042 : 0.05;
  for (const lg of [f.lB, f.lF]) { seg(f.hip, lg.k, lw); seg(lg.k, lg.an, lw * 0.9); seg(lg.an, lg.ft, 0.042); }
  poly(f.torso);
  if (f.skirt) poly(f.skirt);
  ctx.lineWidth = w(0.04);
  seg(f.sa, f.hc, 0.045);
  ctx.beginPath(); ctx.arc(f.hc.x, f.hc.y, L.head * S * (f.g === 'f' ? 0.94 : 1) + grow / 2, 0, 7); ctx.fill();
  if (f.hair) {
    ctx.lineWidth = w(0.034); ctx.beginPath(); ctx.moveTo(f.hair.a.x, f.hair.a.y); ctx.quadraticCurveTo(f.hair.c.x, f.hair.c.y, f.hair.e.x, f.hair.e.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(f.hair.bun.x, f.hair.bun.y, 0.045 * S + grow / 2, 0, 7); ctx.fill();
  }
  for (const k of ['B', 'F']) {
    const a = f.arms[k]; seg(f.sa, a.E, aw); seg(a.E, a.H, aw * 0.9);
    ctx.beginPath(); ctx.arc(a.H.x, a.H.y, 0.026 * S + grow / 2, 0, 7); ctx.fill();
  }
}

function wrapText(ctx, text, maxW) {
  const words = text.split(/\s+/), lines = []; let cur = '';
  for (const wd of words) { const tst = cur ? cur + ' ' + wd : wd; if (ctx.measureText(tst).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = tst; }
  if (cur) lines.push(cur);
  return lines;
}

/* ---------- Scène complète 1080x1920 (mise à l'échelle sur w x h) ---------- */
export function drawScene(ctx, w, h, state, mode, t, travel, opts = {}) {
  ctx.save(); ctx.scale(w / 1080, h / 1920);
  const gy = 1400, n = state.figs.length, cx0 = 540, en = state.energy ?? 1;
  const g = ctx.createLinearGradient(0, 0, 0, 1920);
  g.addColorStop(0, '#070a14'); g.addColorStop(0.6, '#0e1530'); g.addColorStop(1, '#04060c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);

  // caméra : léger zoom / recadrage selon le plan
  const z = opts.zoom || 1, fy = opts.focusY || 900;
  ctx.save();
  if (z !== 1) { ctx.translate(540, fy); ctx.scale(z, z); ctx.translate(-540, -fy); }

  const S0 = n > 1 ? 580 : 740;
  const gens = GENDERS[mode] || GENDERS.m;
  const sk = state.figs.map((fg, i) => buildFig(fg, gens[i], i, n, state.dx, S0, cx0, gy, t, en));
  const tg = ikTargets(state.ik.type, sk);
  sk.forEach((f, i) => { f.arms = { F: solveArm(f, 'F', tg && tg[i] && tg[i].F, state.ik.w), B: solveArm(f, 'B', tg && tg[i] && tg[i].B, state.ik.w) }; });

  if (opts.light !== false) {
    const rad = 330 + n * 110;
    const lg = ctx.createLinearGradient(0, 0, 0, gy); lg.addColorStop(0, 'rgba(255,222,110,.45)'); lg.addColorStop(1, 'rgba(255,222,110,.06)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(cx0 - 50, 0); ctx.lineTo(cx0 + 50, 0); ctx.lineTo(cx0 + rad, gy + 8); ctx.lineTo(cx0 - rad, gy + 8); ctx.closePath(); ctx.fill();
    const rg = ctx.createRadialGradient(cx0, gy + 6, 10, cx0, gy + 6, rad); rg.addColorStop(0, 'rgba(255,222,110,.45)'); rg.addColorStop(1, 'rgba(255,222,110,0)');
    ctx.save(); ctx.translate(0, gy + 6); ctx.scale(1, 0.12); ctx.translate(0, -(gy + 6)); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx0, gy + 6, rad, 0, 7); ctx.fill(); ctx.restore();
    for (let k = 0; k < 36; k++) {
      const px = cx0 + (Math.sin(k * 12.9 + t * 0.25) * 0.5 + ((k * 53) % 100 - 50) / 100 * 0.8) * rad * (0.2 + ((k * 29) % 100) / 130);
      const py = ((k * 211) % 1400 + t * (14 + k % 5 * 5)) % gy;
      ctx.fillStyle = 'rgba(255,236,160,' + (0.12 + ((k * 7) % 10) / 60) + ')'; ctx.beginPath(); ctx.arc(px, py, 1.5 + k % 3, 0, 7); ctx.fill();
    }
  }
  const fl = ctx.createLinearGradient(0, gy, 0, 1920); fl.addColorStop(0, 'rgba(255,255,255,.10)'); fl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fl; ctx.fillRect(-200, gy, 1480, 520);
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(-200, gy, 1480, 2);
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  for (let i = -1; i < 9; i++) { const x = ((i * 150 - travel) % 1350 + 1350) % 1350 - 100; ctx.fillRect(x, gy + 46 + (i % 2) * 26, 60, 3); }
  if (state.bench > 0.02) {
    const xs = sk.map((f) => f.hip.x), mn = Math.min(...xs) - 0.3 * S0, mx = Math.max(...xs) + 0.3 * S0, top = sk[0].hip.y + 0.045 * S0;
    ctx.globalAlpha = Math.min(1, state.bench) * 0.55; ctx.fillStyle = '#fff';
    ctx.fillRect(mn, top, mx - mn, 0.03 * S0);
    ctx.fillRect(mn + 0.04 * S0, top, 0.025 * S0, gy - top); ctx.fillRect(mx - 0.065 * S0, top, 0.025 * S0, gy - top);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(255,214,90,.13)'; ctx.strokeStyle = 'rgba(255,214,90,.13)';
  sk.forEach((f) => drawFig(ctx, f, 34));
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
  sk.forEach((f) => drawFig(ctx, f, 0));

  // pastille de chiffre (gestes « compter »)
  sk.forEach((f) => {
    const r = Math.round(f.num), a = 1 - Math.min(1, Math.abs(f.num - r) * 2.2);
    if (r >= 1 && a > 0.05) {
      const H = f.arms.F.H, rad = 0.085 * f.S, cx = H.x + f.dir * 0.02 * f.S, cy = H.y - 0.16 * f.S;
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = '#FFD43B'; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.fill();
      ctx.fillStyle = '#10141f'; ctx.font = '900 ' + Math.round(rad * 1.5) + 'px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(r), cx, cy + rad * 0.06); ctx.restore();
    }
  });
  ctx.restore(); // fin de la caméra

  if (opts.caption) {
    ctx.font = '800 66px system-ui,-apple-system,Segoe UI,Roboto,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#FFD43B';
    ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 14;
    const lines = wrapText(ctx, opts.caption, 900);
    const y0 = 1640; lines.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, 540, y0 + i * 82));
    ctx.shadowBlur = 0;
  }
  const vg = ctx.createRadialGradient(540, 960, 500, 540, 960, 1250); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, 1080, 1920);
  ctx.restore();
}

export { BASE, P, clone, BYID };
