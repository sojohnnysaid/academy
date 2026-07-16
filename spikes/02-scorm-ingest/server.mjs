// Spike 02 — SCORM package ingest: upload zip → extract → parse imsmanifest.xml
// → course catalog entry with launch URL.
import express from 'express';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { XMLParser } from 'fast-xml-parser';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACKAGES_DIR = path.join(__dirname, 'packages');
const CATALOG_FILE = path.join(__dirname, 'packages', 'catalog.json');
fs.mkdirSync(PACKAGES_DIR, { recursive: true });

const upload = multer({ dest: path.join(__dirname, 'uploads') });
const app = express();

const loadCatalog = () =>
  fs.existsSync(CATALOG_FILE) ? JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8')) : [];
const saveCatalog = (c) => fs.writeFileSync(CATALOG_FILE, JSON.stringify(c, null, 2));

const asArray = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

// Parse imsmanifest.xml into { title, schemaVersion, items[], launchHref }
export function parseManifest(xml) {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
  const doc = parser.parse(xml);
  const manifest = doc.manifest;
  if (!manifest) throw new Error('Not a SCORM package: no <manifest> in imsmanifest.xml');

  const schema = manifest.metadata?.schema ?? 'unknown';
  const schemaVersion = manifest.metadata?.schemaversion ?? 'unknown';

  // Resources indexed by identifier
  const resources = {};
  for (const r of asArray(manifest.resources?.resource)) {
    resources[r['@_identifier']] = {
      href: r['@_href'],
      scormType: r['@_adlcp:scormType'] ?? r['@_adlcp:scormtype'],
    };
  }

  // Default organization → item tree (flattened one level for the spike)
  const orgs = asArray(manifest.organizations?.organization);
  const defaultOrgId = manifest.organizations?.['@_default'];
  const org = orgs.find((o) => o['@_identifier'] === defaultOrgId) ?? orgs[0];
  if (!org) throw new Error('No <organization> found in manifest');

  const items = [];
  (function walk(nodes, depth) {
    for (const it of asArray(nodes)) {
      const ref = it['@_identifierref'];
      items.push({
        title: it.title ?? '(untitled)',
        depth,
        resourceRef: ref ?? null,
        launchHref: ref ? resources[ref]?.href ?? null : null,
        scormType: ref ? resources[ref]?.scormType ?? null : null,
      });
      if (it.item) walk(it.item, depth + 1);
    }
  })(org.item, 0);

  const firstLaunchable = items.find((i) => i.launchHref);
  return {
    title: org.title ?? '(untitled course)',
    schema: `${schema} ${schemaVersion}`,
    items,
    launchHref: firstLaunchable?.launchHref ?? null,
  };
}

app.post('/api/upload', upload.single('package'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const zip = new AdmZip(req.file.path);
    const manifestEntry = zip.getEntry('imsmanifest.xml');
    if (!manifestEntry) {
      return res.status(422).json({ error: 'Invalid SCORM package: imsmanifest.xml not found at zip root' });
    }
    const parsed = parseManifest(manifestEntry.getData().toString('utf8'));
    if (!parsed.launchHref) {
      return res.status(422).json({ error: 'Manifest has no launchable resource' });
    }

    const id = crypto.randomUUID();
    zip.extractAllTo(path.join(PACKAGES_DIR, id), true);

    const course = {
      id,
      title: parsed.title,
      schema: parsed.schema,
      launchUrl: `/packages/${id}/${parsed.launchHref}`,
      itemCount: parsed.items.length,
      items: parsed.items,
      originalFilename: req.file.originalname,
      uploadedAt: new Date().toISOString(),
    };
    const catalog = loadCatalog();
    catalog.push(course);
    saveCatalog(catalog);
    res.json(course);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  } finally {
    if (req.file) fs.rmSync(req.file.path, { force: true });
  }
});

app.get('/api/courses', (_req, res) => res.json(loadCatalog()));
app.use('/packages', express.static(PACKAGES_DIR));
app.use(express.static(__dirname));

app.listen(3002, () => console.log('Ingest spike: http://localhost:3002'));
