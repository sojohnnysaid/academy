// Seeds demo content: ingests the sample SCORM packages, builds a learning
// path, and configures badge/cert rules — so a fresh checkout is testable
// end-to-end. Run: npx tsx prisma/seed.ts
import { PrismaClient } from "@prisma/client";
import AdmZip from "adm-zip";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { parseManifest } from "../src/lib/scorm-manifest";
import { LocalDiskStorage } from "../src/lib/storage";

const db = new PrismaClient();
const storage = new LocalDiskStorage(path.join(process.cwd(), "data"));

const SAMPLES = [
  // Day-0 onboarding courses authored in academy/content-src/
  "../spikes/02-scorm-ingest/samples/ts-day0-onboarding.zip",
  "../spikes/02-scorm-ingest/samples/sa-day0-onboarding.zip",
];

async function ingest(zipPath: string) {
  const zip = new AdmZip(zipPath);
  const manifest = zip.getEntry("imsmanifest.xml");
  if (!manifest) throw new Error(`${zipPath}: no imsmanifest.xml`);
  const parsed = parseManifest(manifest.getData().toString("utf8"));
  if (!parsed.launchHref) throw new Error(`${zipPath}: no launchable resource`);

  const existing = await db.course.findFirst({ where: { title: parsed.title } });
  if (existing) {
    // Refresh manifest metadata so parser improvements reach seeded courses.
    const updated = await db.course.update({
      where: { id: existing.id },
      data: { items: parsed.items, launchHref: parsed.launchHref, schema: parsed.schema },
    });
    console.log(`refreshed metadata: ${parsed.title}`);
    return updated;
  }

  const id = crypto.randomUUID();
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const safe = path.posix.normalize(entry.entryName).replace(/^(\.\.\/)+/, "");
    await storage.put(`courses/${id}/${safe}`, entry.getData());
  }
  const course = await db.course.create({
    data: {
      id,
      title: parsed.title,
      schema: parsed.schema,
      storageKey: `courses/${id}`,
      launchHref: parsed.launchHref,
      items: parsed.items,
    },
  });
  console.log(`ingested: ${parsed.title}`);
  return course;
}

async function main() {
  const zips = SAMPLES.map((p) => path.resolve(process.cwd(), p)).filter((p) =>
    fs.existsSync(p),
  );
  if (zips.length === 0) {
    console.log("No sample zips found (spikes/02-scorm-ingest/samples) — skipping course seed.");
    return;
  }

  const courses = [];
  for (const z of zips) courses.push(await ingest(z));

  const pathTitle = "Day 0 Onboarding";
  let lp = await db.learningPath.findFirst({ where: { title: pathTitle } });
  if (!lp) {
    lp = await db.learningPath.create({
      data: {
        title: pathTitle,
        description: "Demo path: complete the Day 0 onboarding courses to earn the certificate.",
        items: {
          create: courses.map((c, i) => ({ courseId: c.id, order: i })),
        },
      },
    });
    console.log(`created path: ${pathTitle}`);
  }

  if (!(await db.badgeRule.findFirst({ where: { name: "First Steps" } }))) {
    await db.badgeRule.create({
      data: {
        name: "First Steps",
        kind: "COURSE_SET",
        courseIds: [courses[0].id],
        role: "TS",
        tier: "foundations",
        title: "First Steps",
      },
    });
    console.log("created badge rule: First Steps (complete first course)");
  }

  if (!(await db.certRule.findFirst({ where: { pathId: lp.id } }))) {
    await db.certRule.create({
      data: { pathId: lp.id, role: "TS", tier: "practitioner" },
    });
    console.log(`created cert rule for ${pathTitle}`);
  }

  console.log("seed complete");
}

main()
  .finally(() => db.$disconnect())
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
