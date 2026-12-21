import fs from "node:fs";
import path from "node:path";

/**
 * Attache un fichier audio par plan quand un fournisseur TTS est configuré.
 * Conserve duration_sec en repli si aucun audio n'est généré.
 */
export async function attachVoiceover(timeline, { outDir, voice = "default" }) {
  if (!timeline || !Array.isArray(timeline.shots)) {
    return timeline;
  }

  fs.mkdirSync(outDir, { recursive: true });

  // Exemple minimal : si tu branches une API TTS, écris le MP3 dans outDir
  // et mets à jour shot.audio_url + shot.duration_sec (via ffprobe/metadata).
  for (let i = 0; i < timeline.shots.length; i++) {
    const shot = timeline.shots[i];
    const filename = `shot_${i}.mp3`;
    const fullPath = path.join(outDir, filename);

    if (!fs.existsSync(fullPath)) {
      shot.audio_url = null;
      continue;
    }

    shot.audio_url = `/audio/${filename}`;
  }

  return timeline;
}
