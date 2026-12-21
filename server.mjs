import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { generateDirectorTimeline } from "./director/director.js";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/audio", express.static(path.join(__dirname, "public/audio")));

// Redirection racine vers l'interface de prévisualisation
app.get("/", (req, res) => {
  res.redirect("/preview.html");
});

// Vérification simple pour Render / monitoring
app.get("/health", (req, res) => {
  res.json({ ok: true, service: "mb-automation" });
});

// Réalisateur JSON (script + position -> timeline de gestes)
app.post("/api/director", async (req, res) => {
  try {
    const {
      script,
      basePose = "standing_front",
      language = "de",
      withAudio = false,
      voice = "default"
    } = req.body || {};

    const timeline = await generateDirectorTimeline({
      script,
      basePose,
      language
    });

    if (withAudio) {
      // À activer dès que director/tts.js est en place :
      // const { attachVoiceover } = await import("./director/tts.js");
      // await attachVoiceover(timeline, {
      //   outDir: path.join(__dirname, "public/audio"),
      //   voice
      // });
      timeline.audio_status = "pending_tts_module";
    }

    return res.json(timeline);
  } catch (err) {
    console.error("[director error]", err);
    return res.status(400).json({
      error: err?.message || "Erreur lors de la génération de la timeline."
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
