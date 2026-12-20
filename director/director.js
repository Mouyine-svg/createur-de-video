import {
  ALLOWED_BASE_POSES,
  ALLOWED_GESTURES,
  ALLOWED_FRAMINGS,
  ALLOWED_EMOTIONS
} from "./gestures.js";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";

function sanitizeTimeline(raw, fallbackPose) {
  const basePose = ALLOWED_BASE_POSES.includes(raw?.base_pose)
    ? raw.base_pose
    : fallbackPose;

  const shots = Array.isArray(raw?.shots) ? raw.shots : [];

  const cleanShots = shots.map((shot, idx) => {
    const duration = Number(shot?.duration_sec);
    return {
      index: idx,
      text: String(shot?.text || "").trim(),
      duration_sec:
        Number.isFinite(duration) && duration >= 1 && duration <= 12
          ? Math.round(duration * 10) / 10
          : 3.5,
      emotion: ALLOWED_EMOTIONS.includes(shot?.emotion)
        ? shot.emotion
        : "neutral",
      gesture_tag: ALLOWED_GESTURES.includes(shot?.gesture_tag)
        ? shot.gesture_tag
        : "neutral",
      framing: ALLOWED_FRAMINGS.includes(shot?.framing)
        ? shot.framing
        : "medium_close_up"
    };
  }).filter((s) => s.text.length > 0);

  return {
    base_pose: basePose,
    total_duration_sec: Math.round(
      cleanShots.reduce((sum, s) => sum + s.duration_sec, 0) * 10
    ) / 10,
    shots: cleanShots
  };
}

export async function generateDirectorTimeline({ script, basePose = "standing_front", language = "de" }) {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY manquante dans les variables d'environnement.");
  }
  if (!script || typeof script !== "string" || !script.trim()) {
    throw new Error("Le champ 'script' est obligatoire.");
  }

  const safeBasePose = ALLOWED_BASE_POSES.includes(basePose)
    ? basePose
    : "standing_front";

  const systemPrompt = `Tu es un réalisateur de vidéos courtes (TikTok/Shorts/Reels).
Ton rôle : découper un script en plans successifs de 2.5 à 5 secondes et attribuer le bon geste à chaque phrase selon son sens et ses mots-clés.

Règles strictes :
- Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour ni balises markdown.
- base_pose doit être exactement "${safeBasePose}".
- gesture_tag doit appartenir STRICTEMENT à : ${ALLOWED_GESTURES.join(", ")}.
- framing doit appartenir STRICTEMENT à : ${ALLOWED_FRAMINGS.join(", ")}.
- emotion doit appartenir STRICTEMENT à : ${ALLOWED_EMOTIONS.join(", ")}.
- Garde le texte original de chaque phrase dans la langue du script (${language}).

Format JSON attendu :
{
  "base_pose": "${safeBasePose}",
  "shots": [
    {
      "index": 0,
      "text": "Phrase exacte du script",
      "duration_sec": 3.5,
      "emotion": "urgent",
      "gesture_tag": "point_camera",
      "framing": "medium_close_up"
    }
  ]
}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: script.trim() }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Erreur API Gemini (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("La réponse de Gemini n'est pas un JSON valide.");
  }

  return sanitizeTimeline(parsed, safeBasePose);
}
