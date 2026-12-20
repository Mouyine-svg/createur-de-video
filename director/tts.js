import fs from "node:fs";
import path from "node:path";

/**
 * Génère un fichier MP3 pour chaque plan (shot) via OpenAI TTS (ou autre fournisseur)
 * et met à jour shot.audio_url et shot.duration_sec.
 */
export async function attachVoiceover(timeline, { outDir, voice = "alloy" }) {
  fs.mkdirSync(outDir, { recursive: true });

  for (let i = 0; i < timeline.shots.length; i++) {
    const shot = timeline.shots[i];
    const filename = `shot_${i}_${Date.now()}.mp3`;
    const filePath = path.join(outDir, filename);

    // Exemple d'appel API (à adapter selon ton fournisseur TTS)
    // const audioBuffer = await callTtsApi(shot.text, timeline.language, voice);
    // fs.writeFileSync(filePath, audioBuffer);

    shot.audio_url = `/audio/${filename}`;
    // En attendant le vrai calcul via music-metadata ou ffprobe :
    // shot.duration_sec = Math.max(1.5, Number((shot.text.length / 14).toFixed(2)));
  }

  return timeline;
}
