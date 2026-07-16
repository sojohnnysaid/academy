import { describe, it, expect, beforeEach, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { Readable } from "node:stream";
import { LocalDiskStorage } from "./storage";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "gta-storage-"));
const store = new LocalDiskStorage(root);

beforeEach(async () => {
  await store.deletePrefix("courses");
});

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("LocalDiskStorage", () => {
  it("round-trips buffers", async () => {
    await store.put("courses/a/manifest.xml", Buffer.from("<manifest/>"));
    expect((await store.get("courses/a/manifest.xml")).toString()).toBe("<manifest/>");
  });

  it("accepts streams", async () => {
    await store.put("courses/a/big.bin", Readable.from(Buffer.alloc(64 * 1024, 7)));
    expect((await store.get("courses/a/big.bin")).length).toBe(64 * 1024);
  });

  it("lists and deletes by prefix", async () => {
    await store.put("courses/a/x.txt", Buffer.from("x"));
    await store.put("courses/a/sub/y.txt", Buffer.from("y"));
    expect(await store.list("courses/a")).toEqual(["courses/a/sub/y.txt", "courses/a/x.txt"]);
    await store.deletePrefix("courses/a");
    expect(await store.exists("courses/a/x.txt")).toBe(false);
  });

  it("rejects path traversal", async () => {
    await expect(store.get("../../etc/passwd")).rejects.toThrow(/escapes root/);
  });
});
