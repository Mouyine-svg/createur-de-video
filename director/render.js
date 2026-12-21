import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function escapeConcatPath(filePath) {
  return filePath.replace(/\\/g, "/").replace(/'/g, "'\\''");
}

function escapeDrawtext(text) {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/\r?\n/g, "\\n");
}

function wrapCaption(text, maxChars = 30) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = w;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3).join("\n");
}

async function getAudioDurationSec(filePath) {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      filePath
    ]);
    const val = Number.parseFloat(String(stdout).trim());
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

export async function renderTimelineVideo(timeline, { publicDir, outDir }) {
  if (!timeline || !Array.isArray(timeline.shots) || timeline.shots.length === 0) {
    throw new Error("Timeline vide : impossible de générer la vidéo.");
  }

  try {
    await execFileAsync("ffmpeg", ["-version"]);
  } catch {
    throw new Error("FFmpeg n'est pas installé sur ce serveur (requis pour /api/render).");
  }

  fs.mkdirSync(outDir, { recursive: true });
  const renderId = `render_${Date.now()}`;
  const workDir = path.join(outDir, `.work_${renderId}`);
  fs.mkdirSync(workDir, { recursive: true });

  const basePose = timeline.base_pose || "seated_desk";
  const segmentPaths = [];
  let anyAudio = false;

  try {
    for (let i = 0; i < timeline.shots.length; i++) {
      const shot = timeline.shots[i];
      const gestureTag = shot.gesture_tag || "neutral";

      const candidatePng = path.join(publicDir, "poses", basePose, `${gestureTag}.png`);
      const fallbackPng = path.join(publicDir, "poses", basePose, "neutral.png");
      const imagePath = fs.existsSync(candidatePng)
        ? candidatePng
        : fs.existsSync(fallbackPng)
          ? fallbackPng
          : null;

      if (!imagePath) {
        throw new Error(`Aucune image trouvée pour ${basePose}/${gestureTag}.png`);
      }

      const audioRel = shot.audio_url ? shot.audio_url.replace(/^\/+/, "") : null;
      const audioPath = audioRel ? path.join(publicDir, audioRel) : null;
      const hasAudio = Boolean(audioPath && fs.existsSync(audioPath));
      if (hasAudio) anyAudio = true;

      const probedSec = hasAudio ? await getAudioDurationSec(audioPath) : null;
      const durationSec = Math.max(1, Number(probedSec || shot.duration_sec || 3));
      const frames = Math.max(30, Math.round(durationSec * 30));

      const caption = escapeDrawtext(wrapCaption(shot.text || ""));
      const vf = [
        "scale=1080:1920:force_original_aspect_ratio=increase",
        "crop=1080:1920",
        `zoompan=z='min(zoom+0.0008,1.12)':d=${frames}:s=1080x1920:fps=30`,
        "drawbox=x=60:y=1510:w=960:h=260:color=black@0.65:t=fill",
        `drawtext=text='${caption}':fontcolor=white:fontsize=42:x=(w-text_w)/2:y=1565:line_spacing=12`
      ].join(",");

      const segPath = path.join(workDir, `seg_${i}.mp4`);
      const args = ["-y", "-loop", "1", "-i", imagePath];

      if (hasAudio) {
        args.push("-i", audioPath);
      } else {
        args.push("-f", "lavfi", "-t", String(durationSec), "-i", "anullsrc=r=44100:cl=stereo");
      }

      args.push(
        "-vf", vf,
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-r", "30",
        "-c:a", "aac",
        "-b:a", "128k",
        "-shortest",
        "-t", String(durationSec),
        segPath
      );

      await execFileAsync("ffmpeg", args);
      segmentPaths.push(segPath);
    }

    const concatListPath = path.join(workDir, "list.txt");
    const concatContent = segmentPaths.map((p) => `file '${escapeConcatPath(p)}'`).join("\n");
    fs.writeFileSync(concatListPath, concatContent, "utf8");

    const finalFilename = `${renderId}.mp4`;
    const finalPath = path.join(outDir, finalFilename);

    await execFileAsync("ffmpeg", [
      "-y",
      "-f", "concat",
      "-safe", "0",
      "-i", concatListPath,
      "-c", "copy",
      finalPath
    ]);

    return {
      video_url: `/renders/${finalFilename}`,
      shots_count: segmentPaths.length,
      has_voiceover: anyAudio
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
