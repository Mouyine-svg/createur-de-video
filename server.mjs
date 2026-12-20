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

// Vérification simple pour Render / monitoring
app.get("/health", (req, res) => {
  res.json({ ok: true, service: "mb-automation" });
});

// Étape 1 : Réalisateur JSON (script + position -> timeline de gestes)
app.post("/api/director", async (req, res) => {
  try {
    const {
      script,
      basePose = "standing_front",
      language = "de"
    } = req.body || {};

    const timeline = await generateDirectorTimeline({
      script,
      basePose,
      language
    });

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
