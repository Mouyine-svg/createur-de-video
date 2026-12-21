import fs from "node:fs";
import path from "node:path";

function estimateDurationSec(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.5, Number((words / 2.6).toFixed(2)));
}

export async function attachVoiceover(timeline, { outDir, voice = "alloy" } = {}) {
  if (!timeline || !Array.isArray(timeline.shots)) {
    return timeline;
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    timeline.audio_status = "missing_openai_api_key";
    for (const shot of timeline.shots) shot.audio_url = null;
    return timeline;
  }

  fs.mkdirSync(outDir, { recursive: true });
  const runId = Date.now();
  let total = 0;
  let generatedCount = 0;

  for (let i = 0; i < timeline.shots.length; i++) {
    const shot = timeline.shots[i];
    const filename = `shot_${runId}_${i}.mp3`;
    const filePath = path.join(outDir, filename);

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts",
        voice,
        input: shot.text,
        format: "mp3"
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      shot.audio_url = null;
      if (response.status === 429 || errText.includes("insufficient_quota")) {
        timeline.audio_status = "quota_exceeded";
        break;
      }
      timeline.audio_status = `tts_error_${response.status}`;
      break;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(filePath, buffer);
    shot.audio_url = `/audio/${filename}`;
    generatedCount++;

    if (!shot.duration_sec || shot.duration_sec <= 0) {
      shot.duration_sec = estimateDurationSec(shot.text);
    }
    total += Number(shot.duration_sec || 0);
  }

  if (total > 0) timeline.total_duration_sec = Number(total.toFixed(2));
  if (generatedCount === timeline.shots.length) {
    timeline.audio_status = "ready";
  } else if (generatedCount > 0) {
    timeline.audio_status = "partial";
  }

  return timeline;
}
