// Storage adapter (spike 04). LocalDiskStorage for v1; an S3 adapter can be
// swapped in via STORAGE_DRIVER without touching call sites.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

export interface Storage {
  put(key: string, data: Buffer | Readable): Promise<void>;
  get(key: string): Promise<Buffer>;
  getStream(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  list(prefix: string): Promise<string[]>;
  serveUrl(key: string): string;
}

export class LocalDiskStorage implements Storage {
  constructor(
    private root: string,
    private publicBase = "/packages",
  ) {}

  private resolve(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) {
      throw new Error(`Storage key escapes root: ${key}`);
    }
    return p;
  }

  async put(key: string, data: Buffer | Readable) {
    const p = this.resolve(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (data instanceof Readable) {
      await new Promise<void>((res, rej) =>
        data.pipe(fs.createWriteStream(p)).on("finish", () => res()).on("error", rej),
      );
    } else {
      await fsp.writeFile(p, data);
    }
  }

  async get(key: string) {
    return fsp.readFile(this.resolve(key));
  }

  async getStream(key: string) {
    return fs.createReadStream(this.resolve(key));
  }

  async delete(key: string) {
    await fsp.rm(this.resolve(key), { force: true });
  }

  async deletePrefix(prefix: string) {
    await fsp.rm(this.resolve(prefix), { recursive: true, force: true });
  }

  async exists(key: string) {
    return fs.existsSync(this.resolve(key));
  }

  async list(prefix: string) {
    const base = this.resolve(prefix);
    if (!fs.existsSync(base)) return [];
    const out: string[] = [];
    for (const e of await fsp.readdir(base, { recursive: true, withFileTypes: true })) {
      if (e.isFile()) {
        out.push(
          path.relative(this.root, path.join(e.parentPath, e.name)).split(path.sep).join("/"),
        );
      }
    }
    return out.sort();
  }

  serveUrl(key: string) {
    return `${this.publicBase}/${key}`;
  }
}

export const storage: Storage = new LocalDiskStorage(
  process.env.STORAGE_ROOT ?? path.join(process.cwd(), "data"),
);
