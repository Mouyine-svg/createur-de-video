import { CAT, BYID, BASE, P, clone, allowedPoses } from './shared/poses.js';
import { drawScene, statesFor, neutralState, interp, variant, smooth, lerp } from './figure.js';
import { directLocal, estimateDuration, norm } from './shared/localdirector.js';

const $ = (id) => document.getElementById(id);
const cv = $('cv'), cx = cv.getContext('2d');
let mode = 'm', plan = null, tl = null, playing = false, recording = false, editing = false, activeShot = -1, serverCfg = { gemini: false, tts: false, voices: [] };
const ENERGY = { neutral: 1, urgent: 1.5, curious: 1.1, confident: 1.3, surprised: 1.6, empathetic: 0.6 };
const ZOOM = { close_up: [1.12, 1.24, 800], medium_close_up: [1.04, 1.14, 860], medium_shot: [1.0, 1.06, 900] };
const GROUPS = [['Présentateur', (p) => !p.custom && !p.only && ['stand', 'talk', 'hands_open', 'point_camera', 'point_up', 'point_down', 'count_1', 'count_2', 'count_3', 'shrug', 'nod', 'surprise', 'wave', 'think', 'cross'].includes(p.id)],
  ['Histoire / motivation', (p) => !p.custom && !p.only && !['stand', 'talk', 'hands_open', 'point_camera', 'point_up', 'point_down', 'count_1', 'count_2', 'count_3', 'shrug', 'nod', 'surprise', 'wave', 'think', 'cross'].includes(p.id)],
  ['Couple', (p) => p.only === 'c'], ['Mes gestes', (p) => p.custom]];

function toast(msg, err = false) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  $('toasts').append(t); setTimeout(() => t.remove(), 3600);
}
function say(id, text, kind = '') { const e = $(id); e.textContent = text; e.className = 'hint' + (kind ? ' ' + kind : ''); }

/* ---------------------------- Chronologie ---------------------------- */
function buildTimeline(p) {
  const keys = [{ t: 0, s: neutralState(mode) }], starts = [], ends = [];
  let T = 0;
  p.shots.forEach((shot, idx) => {
    const pose = BYID[shot.pose] || BYID.talk, D = shot.dur, en = ENERGY[shot.emotion] ?? 1;
    const frames = statesFor(pose, mode).map((s) => ({ ...s, energy: en }));
    const TT = Math.min(0.5, D * 0.35);
    starts.push(T);
    if (pose.cyc && frames.length > 1) {
      const fd = pose.fd || 0.6; let k = 0, tt = T + TT;
      while (tt < T + D - 0.05) { keys.push({ t: tt, s: frames[k % frames.length] }); tt += fd; k++; }
      keys.push({ t: T + D, s: frames[k % frames.length] });
    } else {
      const s = frames[0], sg = idx % 2 ? 1 : -1;
      keys.push({ t: T + TT, s });
      if (D >= 1.8) { keys.push({ t: T + TT + (D - TT) * 0.55, s: variant(s, sg) }); keys.push({ t: T + D, s: variant(s, -sg, 0.6) }); }
      else keys.push({ t: T + D, s });
    }
    T += D; ends.push(T);
  });
  const total = T + 0.8;
  keys.push({ t: total, s: keys[keys.length - 1].s });
  return { keys, starts, ends, total };
}
function stateAt(t) {
  const k = tl.keys;
  if (t <= 0) return k[0].s;
  if (t >= tl.total) return k[k.length - 1].s;
  let i = 0; while (i < k.length - 2 && k[i + 1].t <= t) i++;
  const a = k[i], b = k[i + 1], u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
  return interp(a.s, b.s, smooth(u));
}
function shotIndexAt(t) { let i = 0; while (i < tl.starts.length - 1 && tl.starts[i + 1] <= t) i++; return i; }
function cameraAt(t, i) {
  const sh = plan.shots[i], z = ZOOM[sh.framing] || ZOOM.medium_close_up;
  const u = smooth((t - tl.starts[i]) / Math.max(0.1, sh.dur)), zz = lerp(z[0], z[1], u);
  return { zoom: mode === 'c' ? 1 + (zz - 1) * 0.5 : zz, focusY: z[2] };
}
function frame(ctx, W, H, tt, real, travel) {
  const i = shotIndexAt(tt), st = stateAt(tt), cam = cameraAt(Math.min(tt, tl.total), i);
  drawScene(ctx, W, H, st, mode, real, travel, { light: $('light').checked, caption: $('cap').checked ? plan.shots[i].text : '', ...cam });
  return { st, i };
}
function idleState() {
  if (editing) return editState();
  if (plan && plan.shots.length) { const f = statesFor(BYID[plan.shots[Math.max(0, activeShot)].pose] || BYID.stand, mode)[0]; return f; }
  return neutralState(mode);
}

/* ---------------------------- Voix ---------------------------- */
const LANG = { de: 'de-DE', fr: 'fr-FR', en: 'en-US' };
function pickVoice(lang) {
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return vs.find((v) => v.lang === LANG[lang]) || vs.find((v) => v.lang.startsWith(lang)) || null;
}
function speak(text, lang, rate, done) {
  let fin = false; const end = () => { if (!fin) { fin = true; done(); } };
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = LANG[lang]; u.rate = rate; const v = pickVoice(lang); if (v) u.voice = v;
    u.onend = end; u.onerror = end; speechSynthesis.speak(u);
  } catch { end(); }
}
const stopSpeech = () => { try { speechSynthesis.cancel(); } catch { /* indisponible */ } };

function loadAudio(url) {
  return new Promise((res) => {
    const a = new Audio(); a.preload = 'auto'; let ok = false;
    const done = () => res(ok ? a : null), timer = setTimeout(done, 8000);
    a.onloadedmetadata = () => { ok = isFinite(a.duration) && a.duration > 0; clearTimeout(timer); done(); };
    a.onerror = () => { clearTimeout(timer); done(); };
    a.src = url;
  });
}

/* ---------------------------- Lecture (aperçu) ---------------------------- */
let raf = 0;
function setPlayBtn() { $('bPlay').textContent = playing ? '■ Stop' : '▶ Aperçu'; }
function stopAll() {
  playing = false; cancelAnimationFrame(raf); stopSpeech(); (plan?.auds || []).forEach((a) => a && a.pause());
  setPlayBtn(); idleLoop();
}
function markActive(i) {
  if (i === activeShot) return; activeShot = i;
  document.querySelectorAll('.shot').forEach((e, k) => e.classList.toggle('active', k === i));
}
function play(from = 0) {
  if (!plan || !plan.shots.length) { say('msg', 'Crée d\u2019abord le storyboard.', 'warn'); return; }
  if (recording) return;
  stopAll(); tl = buildTimeline(plan); playing = true; setPlayBtn();
  const useSpeech = $('voiceMode').value === 'speech' && 'speechSynthesis' in window;
  const useServer = $('voiceMode').value === 'server' && plan.auds;
  const rate = Math.max(0.7, Math.min(1.6, Number($('wps').value) / 2.6));
  let tt = tl.starts[from] || 0, last = performance.now(), travel = 0, spoken = -1, speechDone = true, holdSince = 0;
  (function loop(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const cur = shotIndexAt(tt);
    // nouvelle phrase : on la fait dire
    if (cur !== spoken && tt < tl.total - 0.5) {
      spoken = cur; holdSince = 0;
      if (useSpeech) { speechDone = false; speak(plan.shots[cur].text, $('lang').value, rate, () => { if (spoken === cur) speechDone = true; }); }
      if (useServer && plan.auds[cur]) { const a = plan.auds[cur]; a.currentTime = 0; a.play().catch(() => {}); }
    }
    // voix du navigateur : on attend la fin de la phrase, ou on passe à la suite si elle finit plus tôt
    if (useSpeech) {
      if (!speechDone && tt >= tl.ends[cur] - 0.02 && cur === spoken) { holdSince += dt; if (holdSince < 4) { /* on patiente */ } else tt += dt; }
      else if (speechDone && tt < tl.ends[cur] - 0.25 && tt > tl.starts[cur] + 0.9) tt = tl.ends[cur];
      else tt += dt;
    } else tt += dt;
    const r = frame(cx, 540, 960, Math.min(tt, tl.total), now / 1000, travel);
    travel += r.st.sp * dt * 420; markActive(r.i);
    if (tt >= tl.total) { say('prog', 'Aperçu terminé.', 'ok'); stopAll(); return; }
    raf = requestAnimationFrame(loop);
  })(last);
}
function idleLoop() {
  cancelAnimationFrame(raf);
  (function loop(now) {
    if (playing || recording) return;
    drawScene(cx, 540, 960, idleState(), mode, now / 1000, 0, { light: $('light').checked, caption: '' });
    raf = requestAnimationFrame(loop);
  })(performance.now());
}
$('bPlay').onclick = () => (playing ? stopAll() : play(0));

/* ---------------------------- Export vidéo ---------------------------- */
const pickMime = () => ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
$('bRec').onclick = async () => {
  if (recording) return;
  if (!plan || !plan.shots.length) { say('msg', 'Crée d\u2019abord le storyboard.', 'warn'); return; }
  if (!window.MediaRecorder) { say('prog', 'Ton navigateur ne sait pas enregistrer la vidéo. Essaie Chrome ou Safari à jour.', 'err'); return; }
  stopAll(); tl = buildTimeline(plan);
  const W = parseInt($('qual').value), H = Math.round(W * 16 / 9);
  const rc = document.createElement('canvas'); rc.width = W; rc.height = H; const rx = rc.getContext('2d');
  const mime = pickMime(), vstream = rc.captureStream(30);
  // piste audio : MP3 serveur uniquement (la voix du navigateur ne peut pas être enregistrée)
  let ac = null, auds = null;
  const withVoice = $('voiceMode').value === 'server' && plan.shots.every((s) => s.audio_url);
  if (withVoice) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
      const dest = ac.createMediaStreamDestination();
      auds = plan.shots.map((s) => { const a = new Audio(s.audio_url); a.preload = 'auto'; ac.createMediaElementSource(a).connect(dest); return a; });
      dest.stream.getAudioTracks().forEach((t) => vstream.addTrack(t));
    } catch { ac = null; auds = null; toast('Audio indisponible : la vidéo sera muette.', true); }
  } else if ($('voiceMode').value === 'speech') {
    toast('La voix du navigateur ne peut pas être enregistrée : vidéo muette (ajoute ta voix dans TikTok/CapCut).');
  }
  let rec; try { rec = new MediaRecorder(vstream, mime ? { mimeType: mime, videoBitsPerSecond: W > 800 ? 8e6 : 5e6 } : {}); } catch { rec = new MediaRecorder(vstream); }
  const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  let wake = null; try { wake = await navigator.wakeLock?.request('screen'); } catch { /* facultatif */ }
  rec.onstop = () => {
    recording = false; $('bRec').textContent = '⏺ Créer la vidéo'; $('bRec').disabled = false; wake?.release?.().catch(() => {}); ac?.close?.();
    const type = rec.mimeType || mime || 'video/webm', ext = type.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type }), url = URL.createObjectURL(blob), name = 'mb-video.' + ext;
    const out = $('out'); out.replaceChildren(); out.classList.remove('hidden');
    const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.src = url;
    const a = document.createElement('a'); a.href = url; a.download = name; a.className = 'dl'; a.textContent = '⬇ Télécharger (' + ext + ')';
    out.append(v, a);
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = '📤 Partager / Enregistrer';
      b.onclick = () => navigator.share({ files: [file] }).catch(() => {}); out.append(b);
    }
    say('prog', 'Vidéo prête ✔', 'ok'); out.scrollIntoView({ behavior: 'smooth', block: 'center' }); idleLoop();
  };
  recording = true; $('bRec').textContent = '⏺ Enregistrement…'; $('bRec').disabled = true;
  let travel = 0, last = performance.now(), started = -1; const start = last;
  rec.start(250);
  (function loop(now) {
    const tt = (now - start) / 1000, dt = (now - last) / 1000; last = now;
    const r = frame(rx, W, H, Math.min(tt, tl.total), now / 1000, travel); travel += r.st.sp * dt * 420;
    if (auds && r.i !== started && tt < tl.total - 0.3) { started = r.i; auds[r.i].currentTime = 0; auds[r.i].play().catch(() => {}); }
    cx.drawImage(rc, 0, 0, 540, 960); markActive(r.i);
    say('prog', 'Enregistrement… ' + Math.min(100, Math.round(tt / tl.total * 100)) + ' % (garde l\u2019écran allumé)');
    if (tt >= tl.total) { auds?.forEach((a) => a.pause()); setTimeout(() => rec.stop(), 250); return; }
    raf = requestAnimationFrame(loop);
  })(start);
};
$('bPng').onclick = () => {
  const rc = document.createElement('canvas'); rc.width = 1080; rc.height = 1920;
  const cap = $('cap').checked && plan && plan.shots[Math.max(0, activeShot)] ? plan.shots[Math.max(0, activeShot)].text : '';
  drawScene(rc.getContext('2d'), 1080, 1920, idleState(), mode, performance.now() / 1000, 0, { light: $('light').checked, caption: cap });
  rc.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'image.png'; a.click(); });
};

/* ---------------------------- Storyboard ---------------------------- */
function poseSelect(current, onChange) {
  const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Geste de ce plan');
  const pool = allowedPoses(mode, CAT.filter((p) => p.custom));
  const seen = new Set();
  for (const [label, test] of GROUPS) {
    const items = pool.filter(test); if (!items.length) continue;
    const og = document.createElement('optgroup'); og.label = label;
    items.forEach((p) => { seen.add(p.id); const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; og.append(o); });
    sel.append(og);
  }
  if (!seen.has(current)) { const o = document.createElement('option'); o.value = current; o.textContent = BYID[current]?.name || current; sel.prepend(o); }
  sel.value = current; sel.onchange = () => onChange(sel.value); return sel;
}
function renderBoard() {
  const box = $('board'); box.replaceChildren();
  if (!plan || !plan.shots.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Aucun plan pour l\u2019instant. Clique sur « Créer le storyboard ».'; box.append(p); return; }
  plan.shots.forEach((s, i) => {
    const row = document.createElement('div'); row.className = 'shot' + (i === activeShot ? ' active' : '');
    const n = document.createElement('div'); n.className = 'n'; n.textContent = i + 1;
    const tx = document.createElement('div'); tx.className = 'tx'; tx.textContent = s.text;
    const go = document.createElement('button'); go.className = 'go'; go.type = 'button'; go.textContent = '▶'; go.setAttribute('aria-label', 'Jouer à partir du plan ' + (i + 1)); go.onclick = () => play(i);
    const meta = document.createElement('div'); meta.className = 'meta';
    const dur = document.createElement('span'); dur.className = 'dur'; dur.textContent = s.dur.toFixed(1).replace('.', ',') + ' s';
    meta.append(poseSelect(s.pose, (v) => { s.pose = v; activeShot = -1; markActive(i); }), dur);
    row.append(n, tx, go, meta); box.append(row);
  });
}

async function generate() {
  const script = $('script').value.trim();
  if (!script) { say('msg', 'Écris ou colle d\u2019abord ton script.', 'warn'); return; }
  stopAll(); $('bGen').disabled = true; say('msg', 'Création du storyboard…');
  const body = { script, language: $('lang').value, mode, wps: Number($('wps').value), withAudio: $('voiceMode').value === 'server',
    voice: $('voice').value, extraPoses: CAT.filter((p) => p.custom).map((p) => ({ id: p.id, name: p.name, keys: p.keys || [] })) };
  let data = null, note = '';
  try {
    const res = await fetch('/api/director', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    data = await res.json(); if (!res.ok) throw new Error(data.error || 'Erreur ' + res.status);
  } catch (e) {
    if (/Script trop long|Trop de demandes/.test(e.message)) { say('msg', e.message, 'err'); $('bGen').disabled = false; return; }
    // serveur injoignable : le réalisateur local fonctionne dans le navigateur
    const l = directLocal(script, { language: body.language, mode, wps: body.wps, extraPoses: CAT.filter((p) => p.custom) });
    data = { source: 'local', shots: l.shots, audio_status: 'disabled' };
    note = 'Serveur injoignable : gestes choisis par mots-clés dans ton navigateur (' + e.message + ').';
  }
  plan = { shots: data.shots.map((s) => ({ text: s.text, pose: BYID[s.pose] ? s.pose : 'talk', emotion: s.emotion, framing: s.framing, dur: s.duration_sec, audio_url: s.audio_url || null })), source: data.source };
  activeShot = 0;
  if (body.withAudio) {
    if (data.audio_status === 'ready') {
      say('msg', 'Chargement de la voix…');
      plan.auds = await Promise.all(plan.shots.map((s) => loadAudio(s.audio_url)));
      plan.shots.forEach((s, i) => { if (plan.auds[i]) s.dur = Math.max(1.2, plan.auds[i].duration + 0.25); });
    } else note += ' Voix MP3 indisponible (' + data.audio_status + ') : utilise la voix du navigateur ou une vidéo muette.';
  }
  const total = plan.shots.reduce((s, x) => s + x.dur, 0).toFixed(1).replace('.', ',');
  const who = data.source === 'gemini' ? 'gestes choisis par Gemini' : 'gestes choisis par mots-clés';
  say('msg', `${plan.shots.length} plans · ${total} s · ${who}. ${data.reason || note}`.trim(), data.source === 'gemini' ? 'ok' : (data.reason || note) ? 'warn' : '');
  renderBoard(); $('bGen').disabled = false; idleLoop();
}
$('bGen').onclick = generate;

/* ---------------------------- Réglages ---------------------------- */
document.querySelectorAll('#mode button').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('#mode button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); mode = b.dataset.m;
  stopAll();
  if (plan) { plan.shots.forEach((s) => { const p = BYID[s.pose]; if (!p || (p.only && p.only !== mode) || (p.solo && mode === 'c')) s.pose = 'talk'; }); }
  renderBoard(); fillEditorBase();
}));
$('wps').oninput = (e) => { $('wpsv').textContent = Number(e.target.value).toFixed(1).replace('.', ','); };
$('voiceMode').onchange = () => { $('voiceWrap').classList.toggle('hidden', $('voiceMode').value !== 'server'); if ($('voiceMode').value === 'server' && !serverCfg.tts) say('msg', 'La voix MP3 demande OPENAI_API_KEY sur le serveur. Sans clé, choisis la voix du navigateur.', 'warn'); };

/* ---------------------------- Éditeur de gestes ---------------------------- */
const EF = [['tor', 'Buste (penché)', -90, 90, 0], ['head', 'Tête (inclinée)', -60, 60, 0],
  ['aFs', 'Bras avant – épaule', -180, 180, 8], ['aFe', 'Bras avant – coude', -30, 160, 8],
  ['aBs', 'Bras arrière – épaule', -180, 180, -6], ['aBe', 'Bras arrière – coude', -30, 160, 8],
  ['lFh', 'Jambe avant – hanche', -70, 120, 3], ['lFk', 'Jambe avant – genou', 0, 170, 3],
  ['lBh', 'Jambe arrière – hanche', -70, 120, -3], ['lBk', 'Jambe arrière – genou', 0, 170, 3], ['air', 'Saut (hauteur)', 0, 30, 0]];
const ev = {}; EF.forEach((f) => (ev[f[0]] = f[4]));
const editPose = () => P({ tor: ev.tor, head: ev.head, aF: [ev.aFs, ev.aFe], aB: [ev.aBs, ev.aBe], lF: [ev.lFh, ev.lFk], lB: [ev.lBh, ev.lBk], air: ev.air / 100 });
const editState = () => statesFor({ frames: [editPose()], cdx: 0.6 }, mode)[0];
function setSliders(v) { EF.forEach((f) => { ev[f[0]] = v[f[0]]; const el = $('sl_' + f[0]); el.value = v[f[0]]; el.nextElementSibling.textContent = v[f[0]] + (f[0] === 'air' ? '' : '°'); }); }
function buildSliders() {
  const box = $('edSl');
  EF.forEach((f) => {
    const d = document.createElement('div'); d.className = 'sl';
    const lab = document.createElement('label'); lab.htmlFor = 'sl_' + f[0]; lab.textContent = f[1];
    const inp = document.createElement('input'); inp.type = 'range'; inp.id = 'sl_' + f[0]; inp.min = f[2]; inp.max = f[3]; inp.step = 1; inp.value = f[4];
    const out = document.createElement('output'); out.textContent = f[4] + (f[0] === 'air' ? '' : '°');
    inp.oninput = () => { ev[f[0]] = parseFloat(inp.value); out.textContent = inp.value + (f[0] === 'air' ? '' : '°'); };
    d.append(lab, inp, out); box.append(d);
  });
  $('edBase').onchange = () => {
    const p = $('edBase').value ? BYID[$('edBase').value].frames[0] : BASE;
    setSliders({ tor: p.tor, head: p.head, aFs: p.aF[0], aFe: p.aF[1], aBs: p.aB[0], aBe: p.aB[1], lFh: p.lF[0], lFk: p.lF[1], lBh: p.lB[0], lBk: p.lB[1], air: Math.round(p.air * 100) });
  };
  $('ed').addEventListener('toggle', () => { editing = $('ed').open; });
}
function fillEditorBase() {
  const sel = $('edBase'); sel.replaceChildren();
  const o0 = document.createElement('option'); o0.value = ''; o0.textContent = '— position neutre —'; sel.append(o0);
  CAT.filter((p) => !p.only && p.frames && p.frames.length).forEach((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.append(o); });
}
const KEY = 'mb_studio_custom_poses_v1';
const loadMine = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const saveMine = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { toast('Stockage plein ou bloqué : exporte tes gestes pour les garder.', true); } };
function addCustom(o) {
  const keys = (o.keys || []).map((k) => String(k).trim()).filter(Boolean).slice(0, 8);
  const pose = { id: o.id, name: String(o.name).slice(0, 40), desc: String(o.name).slice(0, 40), keys, k: {}, frames: [Object.assign(clone(BASE), o.pose)], custom: 1, cdx: 0.6 };
  const i = CAT.findIndex((p) => p.id === o.id); if (i >= 0) CAT.splice(i, 1);
  CAT.push(pose); BYID[o.id] = pose;
}
function renderMine() {
  const box = $('mine'); box.replaceChildren(); const list = loadMine();
  if (!list.length) { const s = document.createElement('span'); s.className = 'hint'; s.textContent = 'Aucun geste enregistré.'; box.append(s); }
  list.forEach((o) => {
    const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.textContent = '★ ' + o.name;
    c.onclick = () => {
      if (!confirm('Supprimer le geste « ' + o.name + ' » ?')) return;
      saveMine(loadMine().filter((x) => x.id !== o.id)); const k = CAT.findIndex((p) => p.id === o.id); if (k >= 0) CAT.splice(k, 1); delete BYID[o.id];
      if (plan) plan.shots.forEach((s) => { if (s.pose === o.id) s.pose = 'talk'; });
      renderMine(); renderBoard();
    };
    box.append(c);
  });
}
$('edSave').onclick = () => {
  const name = $('edName').value.trim(); if (!name) { toast('Donne un nom à ton geste.', true); return; }
  const o = { id: 'c_' + Date.now().toString(36), name, keys: $('edKeys').value.split(','), pose: editPose() };
  addCustom(o); const l = loadMine(); l.push({ id: o.id, name: o.name, keys: o.keys, pose: o.pose }); saveMine(l);
  $('edName').value = ''; $('edKeys').value = ''; renderMine(); renderBoard(); toast('Geste « ' + name + ' » enregistré ★');
};
$('edReset').onclick = () => { $('edBase').value = ''; $('edBase').onchange(); };
$('edExp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(loadMine())], { type: 'application/json' })); a.download = 'mes-gestes.json'; a.click(); };
$('edImpB').onclick = () => $('edImp').click();
$('edImp').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const arr = JSON.parse(await f.text()); if (!Array.isArray(arr)) throw new Error('format');
    const l = loadMine();
    arr.slice(0, 40).forEach((o) => {
      if (!o || typeof o.name !== 'string' || !o.pose || typeof o.pose !== 'object') return;
      const n = { id: 'c_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: o.name.slice(0, 40), keys: Array.isArray(o.keys) ? o.keys.map(String) : [], pose: o.pose };
      addCustom(n); l.push(n);
    });
    saveMine(l); renderMine(); renderBoard(); toast('Gestes importés ✔');
  } catch { toast('Fichier non valide.', true); }
};

/* ---------------------------- Démarrage ---------------------------- */
async function init() {
  loadMine().forEach(addCustom); buildSliders(); fillEditorBase(); renderMine();
  try {
    const r = await fetch('/api/config'); serverCfg = await r.json();
    const b = $('aiBadge'); b.textContent = serverCfg.gemini ? 'IA Gemini active' : 'Mode local (sans clé)'; b.className = 'badge ' + (serverCfg.gemini ? 'ok' : 'warn');
    const sel = $('voice'); sel.replaceChildren(); (serverCfg.voices || ['alloy']).forEach((v) => { const o = document.createElement('option'); o.textContent = v; sel.append(o); });
  } catch { $('aiBadge').textContent = 'Hors ligne · mode local'; $('aiBadge').className = 'badge warn'; }
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
  idleLoop();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.__studio = { get plan() { return plan; }, generate, play, buildTimeline: () => buildTimeline(plan), get mode() { return mode; }, set tlForTest(v) { tl = v; }, stateAt, frame };
}
init();
