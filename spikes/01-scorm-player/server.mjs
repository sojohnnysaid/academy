// Spike 01 — SCORM 2004 player using scorm-again.
// Serves an extracted SCORM sample, a player page, and a commit API that
// persists CMI data to data/attempt.json (acts as the "LMS database").
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, 'data', 'attempt.json');
const app = express();
app.use(express.json({ limit: '1mb' }));

app.use('/content', express.static(path.join(__dirname, 'content')));
app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'scorm-again', 'dist')));
app.use(express.static(__dirname));

// The "LMS": load and save the learner's CMI state.
app.get('/api/attempt', (_req, res) => {
  if (fs.existsSync(DATA_FILE)) res.json(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
  else res.json(null);
});

app.post('/api/commit', (req, res) => {
  const record = { savedAt: new Date().toISOString(), cmi: req.body.cmi };
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(record, null, 2));
  const c = req.body.cmi ?? {};
  console.log(`[commit] completion=${c.completion_status} success=${c.success_status} location=${c.location} time=${c.total_time}`);
  res.json({ ok: true });
});

app.post('/api/reset', (_req, res) => {
  if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);
  res.json({ ok: true });
});

app.listen(3001, () => console.log('SCORM spike: http://localhost:3001/player.html'));
