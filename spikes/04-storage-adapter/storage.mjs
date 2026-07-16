// Storage adapter interface. The LMS depends only on this shape; swapping
// local disk for S3/GCS means adding an adapter, not touching call sites.
//
// interface Storage {
//   put(key, data)            → Promise<void>   (data: Buffer | Readable)
//   get(key)                  → Promise<Buffer>
//   getStream(key)            → Promise<Readable>
//   delete(key)               → Promise<void>
//   deletePrefix(prefix)      → Promise<void>   (e.g. remove a whole package)
//   exists(key)               → Promise<boolean>
//   list(prefix)              → Promise<string[]>
//   serveUrl(key)             → string          (URL the app can serve/redirect to)
// }
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

export class LocalDiskStorage {
  /** @param {{root: string, publicBase?: string}} opts */
  constructor({ root, publicBase = '/files' }) {
    this.root = root;
    this.publicBase = publicBase.replace(/\/$/, '');
  }

  // Prevent keys like "../../etc/passwd" escaping the root.
  #resolve(key) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) {
      throw new Error(`Storage key escapes root: ${key}`);
    }
    return p;
  }

  async put(key, data) {
    const p = this.#resolve(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (data instanceof Readable) {
      await new Promise((res, rej) =>
        data.pipe(fs.createWriteStream(p)).on('finish', res).on('error', rej));
    } else {
      await fsp.writeFile(p, data);
    }
  }

  async get(key) { return fsp.readFile(this.#resolve(key)); }
  async getStream(key) { return fs.createReadStream(this.#resolve(key)); }
  async delete(key) { await fsp.rm(this.#resolve(key), { force: true }); }
  async deletePrefix(prefix) { await fsp.rm(this.#resolve(prefix), { recursive: true, force: true }); }
  async exists(key) { return fs.existsSync(this.#resolve(key)); }

  async list(prefix) {
    const base = this.#resolve(prefix);
    if (!fs.existsSync(base)) return [];
    const out = [];
    for (const e of await fsp.readdir(base, { recursive: true, withFileTypes: true })) {
      if (e.isFile()) {
        const full = path.join(e.parentPath ?? e.path, e.name);
        out.push(path.relative(this.root, full).split(path.sep).join('/'));
      }
    }
    return out.sort();
  }

  serveUrl(key) { return `${this.publicBase}/${key}`; }
}

// S3 adapter stub: same interface, mapping each method onto the AWS SDK v3
// calls. Proves the interface fits object storage — not runnable in the spike
// (no bucket), compiled/shape-checked only.
export class S3StorageStub {
  constructor({ bucket, publicBase }) { this.bucket = bucket; this.publicBase = publicBase; }
  async put(key, data) { /* PutObjectCommand({Bucket,Key,Body:data}) — streams OK */ }
  async get(key) { /* GetObjectCommand → Body.transformToByteArray() */ }
  async getStream(key) { /* GetObjectCommand → Body (Readable) */ }
  async delete(key) { /* DeleteObjectCommand */ }
  async deletePrefix(prefix) { /* ListObjectsV2 + DeleteObjectsCommand loop */ }
  async exists(key) { /* HeadObjectCommand, catch 404 */ }
  async list(prefix) { /* ListObjectsV2Command, paginate */ }
  serveUrl(key) { return `${this.publicBase}/${key}`; /* or getSignedUrl() */ }
}
