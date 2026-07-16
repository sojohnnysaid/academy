import { describe, it, expect } from "vitest";
import path from "node:path";
import AdmZip from "adm-zip";
import { parseManifest } from "./scorm-manifest";

const samplesDir = path.resolve(__dirname, "../../../spikes/02-scorm-ingest/samples");

function manifestFromZip(name: string): string {
  const zip = new AdmZip(path.join(samplesDir, name));
  return zip.getEntry("imsmanifest.xml")!.getData().toString("utf8");
}

// Multi-SCO manifest shaped like the ADL sequencing samples: one organization
// with several items, each pointing at its own SCO resource.
const MULTI_SCO_MANIFEST = `<?xml version="1.0"?>
<manifest identifier="com.example.multi" version="1"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1">
  <metadata><schema>ADL SCORM</schema><schemaversion>2004 3rd Edition</schemaversion></metadata>
  <organizations default="org1">
    <organization identifier="org1">
      <title>Multi SCO Course</title>
      <item identifier="item_1" identifierref="res_1"><title>Module One</title></item>
      <item identifier="item_2" identifierref="res_2"><title>Module Two</title></item>
      <item identifier="item_3" identifierref="res_3"><title>Module Three</title></item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res_1" type="webcontent" adlcp:scormType="sco" href="m1/index.html" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"/>
    <resource identifier="res_2" type="webcontent" adlcp:scormType="sco" href="m2/index.html" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"/>
    <resource identifier="res_3" type="webcontent" adlcp:scormType="sco" href="m3/index.html" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"/>
  </resources>
</manifest>`;

describe("parseManifest", () => {
  it("parses a single-SCO SCORM 2004 package", () => {
    const parsed = parseManifest(manifestFromZip("ts-day0-onboarding.zip"));
    expect(parsed.title).toBe("Technical Support — Day 0 Onboarding");
    expect(parsed.schema).toContain("ADL SCORM");
    expect(parsed.launchHref).toBe("index.html");
    expect(parsed.items.length).toBeGreaterThan(0);
  });

  it("parses a multi-SCO package with several items", () => {
    const parsed = parseManifest(MULTI_SCO_MANIFEST);
    expect(parsed.title).toBe("Multi SCO Course");
    expect(parsed.items.length).toBeGreaterThan(1);
    expect(parsed.launchHref).toBeTruthy();
  });

  it("rejects non-SCORM XML", () => {
    expect(() => parseManifest("<html><body>nope</body></html>")).toThrow(/no <manifest>/);
  });

  it("rejects manifests without organizations", () => {
    expect(() =>
      parseManifest('<manifest><resources/><organizations/></manifest>'),
    ).toThrow(/No <organization>/);
  });
});
