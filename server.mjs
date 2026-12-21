import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { generateDirectorTimeline } from "./director/director.js";
import { attachVoiceover } from "./director/tts.js";
import { renderTimelineVideo } from "./director/render.js";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const publicDir = path.join(__dirname, "public");
const audioDir = path.join(publicDir, "audio");
const rendersDir = path.join(publicDir, "renders");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(publicDir));
app.use("/audio", express.static(audioDir));
app.use("/renders", express.static(rendersDir));

// Redirection racine vers l'interface de prévisualisation
app.get("/", (req, res) => {
  res.redirect("/preview.html");
});

// Vérification simple pour Render / monitoring
app.get("/health", (req, res) => {
  res.json({ ok: true, service: "mb-automation" });
});

// Réalisateur JSON (script + position -> timeline + audio optionnel)
app.post("/api/director", async (req, res) => {
  try {
    const {
      script,
      basePose = "seated_desk",
      language = "de",
      withAudio = false,
      voice = "alloy"
    } = req.body || {};

    const timeline = await generateDirectorTimeline({
      script,
      basePose,
      language
    });

    if (withAudio) {
      await attachVoiceover(timeline, {
        outDir: audioDir,
        voice
      });
    } else {
      timeline.audio_status = "disabled";
    }

    return res.json(timeline);
  } catch (err) {
    console.error("[director error]", err);
    return res.status(400).json({
      error: err?.message || "Erreur lors de la génération de la timeline."
    });
  }
});

// Rendu vidéo MP4 à partir d'une timeline JSON
app.post("/api/render", async (req, res) => {
  try {
    const { timeline } = req.body || {};
    const result = await renderTimelineVideo(timeline, {
      publicDir,
      outDir: rendersDir
    });
    return res.json(result);
  } catch (err) {
    console.error("[render error]", err);
    return res.status(400).json({
      error: err?.message || "Erreur lors du rendu vidéo."
    });
  }
});

// Fallback propre pour les routes inconnues
app.use((req, res) => {
  res.status(404).json({ error: "Route introuvable" });
});

app.listen(PORT, () => {
  console.log(`Serveur démarré sur le port ${PORT}`);
});
