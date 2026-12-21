import { renderTimelineVideo } from "./director/render.js";

const publicDir = path.join(__dirname, "public");
const rendersDir = path.join(publicDir, "renders");

app.use("/renders", express.static(rendersDir));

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
