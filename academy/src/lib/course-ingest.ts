// Shared SCORM zip ingest: used by the admin upload API and the
// agent-generated course pipeline.
import AdmZip from "adm-zip";
import crypto from "node:crypto";
import path from "node:path";
import { db } from "./db";
import { storage } from "./storage";
import { parseManifest } from "./scorm-manifest";

export class IngestError extends Error {}

export async function ingestCoursePackage(buffer: Buffer) {
  let zip: AdmZip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw new IngestError("That file isn't a valid zip archive.");
  }

  const manifestEntry = zip.getEntry("imsmanifest.xml");
  if (!manifestEntry) {
    throw new IngestError("Not a SCORM package: imsmanifest.xml not found at the zip root.");
  }

  const parsed = parseManifest(manifestEntry.getData().toString("utf8"));
  if (!parsed.launchHref) {
    throw new IngestError("The manifest has no launchable resource.");
  }

  const id = crypto.randomUUID();
  const prefix = `courses/${id}`;
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    // entryName is attacker-controlled; storage.put rejects traversal, but
    // normalize here too so a hostile zip fails cleanly.
    const safe = path.posix.normalize(entry.entryName).replace(/^(\.\.\/)+/, "");
    await storage.put(`${prefix}/${safe}`, entry.getData());
  }

  return db.course.create({
    data: {
      id,
      title: parsed.title,
      schema: parsed.schema,
      storageKey: prefix,
      launchHref: parsed.launchHref,
      items: parsed.items,
    },
  });
}
