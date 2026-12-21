import fs from 'node:fs';
import path from 'node:path';

export const VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];

/* Supprime les anciens MP3 (ils ne servent que le temps d'une génération). */
export function cleanOldAudio(dir, maxAgeMs = 3600_000) {
  try {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (f.endsWith('.mp3') && Date.now() - fs.statSync(p).mtimeMs > maxAgeMs) fs.rmSync(p, { force: true });
    }
  } catch { /* dossier absent */ }
}

/* Voix off optionnelle (OpenAI). Un MP3 par plan ; la durée réelle est mesurée côté navigateur. */
export async function attachVoiceover(timeline, { outDir, voice = 'alloy' } = {}) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) { timeline.audio_status = 'missing_openai_api_key'; return timeline; }
  if (!VOICES.includes(voice)) voice = 'alloy';
  fs.mkdirSync(outDir, { recursive: true });
  cleanOldAudio(outDir);
  const runId = Date.now();
  let generated = 0;
  for (let i = 0; i < timeline.shots.length; i++) {
    const shot = timeline.shots[i];
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice, input: shot.text, response_format: 'mp3' }),
    });
    if (!res.ok) {
      const err = await res.text();
      timeline.audio_status = res.status === 429 || err.includes('insufficient_quota') ? 'quota_exceeded' : `tts_error_${res.status}`;
      break;
    }
    const file = `shot_${runId}_${i}.mp3`;
    fs.writeFileSync(path.join(outDir, file), Buffer.from(await res.arrayBuffer()));
    shot.audio_url = `/audio/${file}`;
    generated++;
  }
  timeline.audio_status = generated === timeline.shots.length ? 'ready' : generated > 0 ? 'partial' : (timeline.audio_status || 'failed');
  return timeline;
}
