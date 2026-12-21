import { allowedPoses, FRAMINGS, EMOTIONS } from '../public/shared/poses.js';
import { directLocal, estimateDuration, norm, wordCount } from '../public/shared/localdirector.js';

const MODEL = () => process.env.GEMINI_MODEL || 'gemini-2.0-flash';

/* Poses perso (créées dans l'éditeur du navigateur) : validées avant usage. */
export function cleanExtraPoses(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 40).filter((o) => o && /^c_[a-z0-9_]{1,30}$/i.test(String(o.id)) && typeof o.name === 'string')
    .map((o) => ({ id: String(o.id), name: String(o.name).slice(0, 40), desc: String(o.name).slice(0, 40), custom: 1, k: {}, frames: [],
      keys: (Array.isArray(o.keys) ? o.keys : []).slice(0, 8).map((k) => String(k).slice(0, 30)) }));
}

function buildPrompt({ language, mode, pool, wps }) {
  const list = pool.map((p) => `- ${p.id} : ${p.desc || p.name}`).join('\n');
  const who = mode === 'c' ? 'un couple (un homme et une femme)' : mode === 'f' ? 'une femme' : 'un homme';
  return `Tu es réalisateur de vidéos verticales courtes (TikTok / Reels / Shorts). Un personnage dessiné en silhouette blanche (${who}) dit le script face caméra.
Ta mission : découper le script en plans successifs et choisir pour chaque plan le geste du personnage qui correspond au sens de la phrase, pour qu'il ne reste JAMAIS figé dans la même position.

Gestes disponibles (utilise exactement ces identifiants) :
${list}

Règles :
- Réponds uniquement avec un objet JSON valide, sans texte autour ni balises markdown.
- Reprends le texte du script MOT POUR MOT, dans l'ordre, sans rien ajouter, retirer ni reformuler (langue : ${language}). Un plan = une phrase ou un morceau de phrase de 4 à 16 mots.
- Ne mets JAMAIS deux fois le même geste dans deux plans consécutifs, et varie les gestes sur l'ensemble de la vidéo.
- Accroche (premier plan) : geste fort (surprise, point_camera ou point_up). Dernier plan : appel à l'action (point_camera) si le texte s'y prête.
- Énumération « premièrement / erstens / first » → count_1, puis count_2, count_3 pour la suite.
- Question → think, hands_open ou shrug. Accord → nod. Mise en garde → point_up. Pour une longue phrase explicative sans mot fort → talk ou hands_open.
- emotion ∈ ${EMOTIONS.join(', ')} ; framing ∈ ${FRAMINGS.join(', ')} (close_up pour l'accroche ou les moments forts, medium_shot pour la fin).
- duration_sec : durée de lecture estimée à ${wps} mots par seconde.

Format :
{"shots":[{"text":"...","pose":"point_camera","emotion":"urgent","framing":"close_up","duration_sec":2.5}]}`;
}

async function callGemini(systemPrompt, script) {
  const key = process.env.GEMINI_API_KEY?.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL())}:generateContent`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(url, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: script }] }],
        generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 200).replace(/\s+/g, ' ');
      throw new Error(`Gemini a répondu ${res.status} (${body})`);
    }
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    try { return JSON.parse(raw.replace(/^```(?:json)?|```$/gim, '').trim()); } catch { throw new Error("la réponse de Gemini n'est pas un JSON valide"); }
  } finally { clearTimeout(timer); }
}

/* Vérifie que Gemini a gardé le texte, que les gestes existent et ne se répètent pas. */
function sanitize(raw, { script, pool, localShots, wps }) {
  const ok = new Set(pool.map((p) => p.id));
  const shots = (Array.isArray(raw?.shots) ? raw.shots : []).map((s) => ({
    text: String(s?.text || '').trim(), pose: String(s?.pose || ''), emotion: String(s?.emotion || ''), framing: String(s?.framing || ''),
  })).filter((s) => s.text);
  if (!shots.length) throw new Error('aucun plan renvoyé');
  if (shots.length > 40) throw new Error('trop de plans');
  const a = wordCount(script), b = shots.reduce((n, s) => n + wordCount(s.text), 0);
  const setA = new Set(norm(script).trim().split(' ')), inter = norm(shots.map((s) => s.text).join(' ')).trim().split(' ').filter((w) => setA.has(w)).length;
  if (b < a * 0.9 || b > a * 1.1 || inter < b * 0.9) throw new Error('le texte du script a été modifié');
  const out = [];
  shots.forEach((s, idx) => {
    let pose = ok.has(s.pose) ? s.pose : null;
    const prev = out[idx - 1]?.pose;
    if (!pose || pose === prev) {
      // geste inconnu ou répété : on prend la proposition locale la plus proche, sinon une alternative
      const alt = localShots[Math.min(idx, localShots.length - 1)]?.pose;
      pose = alt && alt !== prev && ok.has(alt) ? alt : (prev === 'talk' ? 'hands_open' : 'talk');
    }
    out.push({
      index: idx, text: s.text, pose,
      emotion: EMOTIONS.includes(s.emotion) ? s.emotion : 'neutral',
      framing: FRAMINGS.includes(s.framing) ? s.framing : 'medium_close_up',
      duration_sec: estimateDuration(s.text, wps),
    });
  });
  return out;
}

export async function generateDirectorTimeline({ script, language = 'de', mode = 'm', wps = 2.6, extraPoses = [] }) {
  if (typeof script !== 'string' || !script.trim()) throw new Error("Le champ 'script' est obligatoire.");
  if (script.length > 2500) throw new Error('Script trop long (2500 caractères maximum).');
  const pool = allowedPoses(mode, extraPoses);
  const local = directLocal(script, { language, mode, wps, extraPoses });
  let shots = local.shots, source = 'local', reason = null;

  if (!process.env.GEMINI_API_KEY?.trim()) {
    reason = 'GEMINI_API_KEY absente : gestes choisis par mots-clés (mode local).';
  } else {
    try {
      const raw = await callGemini(buildPrompt({ language, mode, pool, wps }), script.trim());
      shots = sanitize(raw, { script, pool, localShots: local.shots, wps });
      source = 'gemini';
    } catch (e) {
      console.warn('[director] Gemini indisponible →', e.message);
      reason = `Gemini indisponible (${e.message}) : gestes choisis par mots-clés (mode local).`;
    }
  }
  return {
    source, reason, language, mode,
    total_duration_sec: +shots.reduce((s, x) => s + x.duration_sec, 0).toFixed(1),
    shots,
  };
}
