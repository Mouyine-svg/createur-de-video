/* Réalisateur local (sans IA) : découpe un script en plans et choisit un geste par plan.
   Fonctionne hors ligne ; sert aussi de secours quand Gemini est absent ou en erreur. */
import { CAT, BYID, allowedPoses, FRAMINGS } from './poses.js';

export const norm = (s) => ' ' + String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

export const wordCount = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
export const estimateDuration = (text, wps = 2.6) => Math.max(1.4, Math.min(9, +(wordCount(text) / wps + 0.35).toFixed(1)));

/* ---- Découpage en plans ---- */
export function splitScript(script) {
  const raw = String(script || '').replace(/\r/g, '').split(/\n+/).flatMap((line) => line.match(/[^.!?…]+(?:[.!?…]+["»”')\]]*|$)/g) || []);
  let parts = raw.map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
  // phrases trop longues : coupe aux virgules / deux-points près du milieu
  const out = [];
  for (const s of parts) {
    if (wordCount(s) <= 17) { out.push(s); continue; }
    const pieces = s.split(/(?<=[,;:])\s+/);
    let cur = '';
    for (const pc of pieces) {
      const next = cur ? cur + ' ' + pc : pc;
      if (cur && wordCount(next) > 14) { out.push(cur); cur = pc; } else cur = next;
    }
    if (cur) out.push(cur);
  }
  // fragments très courts sans « ! » : fusionnés avec le suivant
  const merged = [];
  for (let i = 0; i < out.length; i++) {
    const s = out[i];
    if (wordCount(s) <= 2 && !/[!?]$/.test(s) && i < out.length - 1) { out[i + 1] = s + ' ' + out[i + 1]; continue; }
    merged.push(s);
  }
  return merged.slice(0, 40);
}

function keyList(pose, lang, weak) {
  const k = weak ? pose.weak : pose.k;
  if (!k) return [];
  const own = [...(k[lang] || []), ...(k.all || [])];
  return own;
}

/* Cherche les mots-clés d'un plan ; renvoie [{id, score}] triés. */
function scoreSentence(text, lang, pool) {
  const t = norm(text), found = new Map();
  for (const p of pool) {
    let best = 0;
    for (const key of [...keyList(p, lang, false), ...(p.custom ? (p.keys || []) : [])]) {
      const kk = ' ' + norm(key).trim() + (key.endsWith(' ') ? ' ' : '');
      if (kk.trim() && t.includes(kk)) best = Math.max(best, 3 + norm(key).trim().length / 10);
    }
    if (!best) for (const key of keyList(p, lang, true)) {
      const kk = ' ' + norm(key).trim() + ' ';
      if (t.includes(kk)) best = Math.max(best, 1);
    }
    if (best) found.set(p.id, best);
  }
  return [...found].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

const FILL = ['hands_open', 'talk', 'nod', 'point_camera', 'talk', 'think'];

export function directLocal(script, { language = 'de', mode = 'm', wps = 2.6, extraPoses = [] } = {}) {
  const lang = ['fr', 'de', 'en'].includes(language) ? language : 'de';
  const pool = allowedPoses(mode, extraPoses);
  const ok = new Set(pool.map((p) => p.id));
  const sentences = splitScript(script);
  const shots = [];
  const recent = [];
  let fill = 0;
  sentences.forEach((text, idx) => {
    const last = idx === sentences.length - 1, first = idx === 0;
    const cand = scoreSentence(text, lang, pool);
    let pose = null;
    // 1) mot-clé le plus fort qui ne répète pas les 2 derniers gestes
    for (const c of cand) if (!recent.slice(-2).includes(c.id)) { pose = c.id; break; }
    // 2) structure du discours
    if (!pose) {
      const wanted = first && /!/.test(text) ? 'surprise' : first ? 'point_camera' : /\?/.test(text) ? 'think' : last ? 'point_camera' : null;
      if (wanted && ok.has(wanted) && !recent.slice(-2).includes(wanted)) pose = wanted;
    }
    // 3) rotation de gestes d'explication, sans répétition
    if (!pose) {
      for (let tries = 0; tries < FILL.length + 1; tries++) {
        const c = FILL[fill++ % FILL.length];
        if (ok.has(c) && !recent.slice(-2).includes(c)) { pose = c; break; }
      }
    }
    if (!pose) pose = recent[recent.length - 1] === 'talk' ? 'hands_open' : 'talk';
    recent.push(pose);
    const emotion = /!/.test(text) ? 'urgent' : /\?/.test(text) ? 'curious' : pose === 'victory' || pose === 'fist' ? 'confident'
      : pose === 'sad' || pose === 'cry' || pose === 'comfort' ? 'empathetic' : pose === 'surprise' ? 'surprised' : 'neutral';
    const framing = first ? 'close_up' : last ? 'medium_shot' : /!/.test(text) ? 'close_up' : idx % 2 ? 'medium_close_up' : 'medium_shot';
    shots.push({ index: idx, text, duration_sec: estimateDuration(text, wps), emotion, pose, framing });
  });
  return { shots, total_duration_sec: +shots.reduce((s, x) => s + x.duration_sec, 0).toFixed(1) };
}
