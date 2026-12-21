import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { generateDirectorTimeline, cleanExtraPoses } from './director/director.js';
import { attachVoiceover, VOICES } from './director/tts.js';

const app = express();
const PORT = process.env.PORT || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'public');
const audioDir = path.join(publicDir, 'audio');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'], mediaSrc: ["'self'", 'blob:'], connectSrc: ["'self'"],
      objectSrc: ["'none'"], baseUri: ["'self'"], frameAncestors: ["'self'"],
    },
  },
}));
app.use(express.json({ limit: '64kb' }));
app.use('/audio', express.static(audioDir, { maxAge: '1h' }));
app.use(express.static(publicDir));

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: Number(process.env.RATE_MAX) || 40, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Trop de demandes, réessaie dans quelques minutes.' } });

app.get('/preview.html', (_req, res) => res.redirect(301, '/'));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'mb-automation-studio' }));
app.get('/api/config', (_req, res) => res.json({
  gemini: Boolean(process.env.GEMINI_API_KEY?.trim()), tts: Boolean(process.env.OPENAI_API_KEY?.trim()), voices: VOICES,
}));

app.post('/api/director', limiter, async (req, res) => {
  try {
    const b = req.body || {};
    const language = ['de', 'fr', 'en'].includes(b.language) ? b.language : 'de';
    const mode = ['m', 'f', 'c'].includes(b.mode) ? b.mode : 'm';
    const wps = Math.min(4, Math.max(1.5, Number(b.wps) || 2.6));
    const timeline = await generateDirectorTimeline({ script: b.script, language, mode, wps, extraPoses: cleanExtraPoses(b.extraPoses) });
    if (b.withAudio === true) await attachVoiceover(timeline, { outDir: audioDir, voice: b.voice });
    else timeline.audio_status = 'disabled';
    res.json(timeline);
  } catch (err) {
    console.error('[director]', err.message);
    res.status(400).json({ error: err.message || 'Erreur lors de la génération.' });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Route introuvable' }));
app.use((err, _req, res, _next) => {
  console.error('[server]', err.message);
  res.status(err.status || 500).json({ error: err.type === 'entity.too.large' ? 'Requête trop volumineuse.' : 'Erreur serveur.' });
});

app.listen(PORT, () => console.log(`MB Automation Studio : http://localhost:${PORT}`));
