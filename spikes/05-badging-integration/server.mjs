// Spike 05 — badging integration: the "LMS" awards credentials by calling the
// badging-generation service, stores the award, and shows a trophy wall.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BADGE_SVC = process.env.BADGE_SVC || 'http://localhost:4848';
const AWARDS_FILE = path.join(__dirname, 'data', 'awards.json');

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

const loadAwards = () =>
  fs.existsSync(AWARDS_FILE) ? JSON.parse(fs.readFileSync(AWARDS_FILE, 'utf8')) : [];
const saveAwards = (a) => {
  fs.mkdirSync(path.dirname(AWARDS_FILE), { recursive: true });
  fs.writeFileSync(AWARDS_FILE, JSON.stringify(a, null, 2));
};

app.get('/api/catalog', async (_req, res) => {
  const r = await fetch(`${BADGE_SVC}/api/catalog`);
  res.json(await r.json());
});

// Simulates the LMS awarding engine firing (e.g. course set completed).
app.post('/api/award', async (req, res) => {
  try {
    const { role, tier, recipient, email, kind, pathName, title } = req.body;
    const credentialId = `GTA-${role}-${tier}-${crypto.randomBytes(4).toString('hex')}`.toUpperCase();

    const params = new URLSearchParams({ role, tier, recipient, email: email || '', credentialId });
    if (title) params.set('title', title); // verbatim name override, wins over pathName
    if (kind === 'cert') {
      // pathName implies a learning-path credential and names the BadgeClass/cert.
      if (pathName) params.set('pathName', pathName);
      else if (!title) params.set('kind', 'learning-path');
    }
    const obRes = await fetch(`${BADGE_SVC}/api/openbadge?${params}`);
    if (!obRes.ok) throw new Error(`badging service: HTTP ${obRes.status}`);
    const assertion = await obRes.json();

    const award = {
      credentialId,
      kind: kind || 'badge', // badge | cert
      role, tier, recipient,
      awardedAt: new Date().toISOString(),
      embedUrl: `${BADGE_SVC}/embed?${new URLSearchParams({
        role, tier, recipient,
        ...(title ? { title } : {}),
      })}`,
      certUrl: `${BADGE_SVC}/cert.svg?${new URLSearchParams({
        role, tier, recipient, credentialId,
        ...(kind === 'cert' && pathName ? { pathName } : {}),
      })}`,
      assertion,
    };
    const awards = loadAwards();
    awards.push(award);
    saveAwards(awards);
    res.json(award);
  } catch (e) {
    res.status(502).json({ error: String(e) });
  }
});

app.get('/api/awards', (_req, res) => res.json(loadAwards()));
app.post('/api/reset', (_req, res) => { saveAwards([]); res.json({ ok: true }); });

app.listen(3003, () => console.log(`Badging spike: http://localhost:3003 (badge svc: ${BADGE_SVC})`));
