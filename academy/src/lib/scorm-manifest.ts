// imsmanifest.xml parsing (spike 02).
import { XMLParser } from "fast-xml-parser";

export type ManifestItem = {
  identifier: string | null;
  title: string;
  depth: number;
  resourceRef: string | null;
  launchHref: string | null;
  scormType: string | null;
};

export type ParsedManifest = {
  title: string;
  schema: string;
  items: ManifestItem[];
  launchHref: string | null;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const asArray = (x: any): any[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

export function parseManifest(xml: string): ParsedManifest {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
  const doc = parser.parse(xml);
  const manifest = doc.manifest;
  if (!manifest) throw new Error("Not a SCORM package: no <manifest> in imsmanifest.xml");

  const schema = manifest.metadata?.schema ?? "unknown";
  const schemaVersion = manifest.metadata?.schemaversion ?? "unknown";

  const resources: Record<string, { href?: string; scormType?: string }> = {};
  for (const r of asArray(manifest.resources?.resource)) {
    resources[r["@_identifier"]] = {
      href: r["@_href"],
      // attribute casing varies between authoring tools
      scormType: r["@_adlcp:scormType"] ?? r["@_adlcp:scormtype"],
    };
  }

  const orgs = asArray(manifest.organizations?.organization);
  const defaultOrgId = manifest.organizations?.["@_default"];
  const org = orgs.find((o) => o["@_identifier"] === defaultOrgId) ?? orgs[0];
  if (!org) throw new Error("No <organization> found in manifest");

  const items: ManifestItem[] = [];
  (function walk(nodes: any, depth: number) {
    for (const it of asArray(nodes)) {
      const ref = it["@_identifierref"];
      items.push({
        identifier: it["@_identifier"] ?? null,
        title: typeof it.title === "string" ? it.title : "(untitled)",
        depth,
        resourceRef: ref ?? null,
        launchHref: ref ? (resources[ref]?.href ?? null) : null,
        scormType: ref ? (resources[ref]?.scormType ?? null) : null,
      });
      if (it.item) walk(it.item, depth + 1);
    }
  })(org.item, 0);

  const firstLaunchable = items.find((i) => i.launchHref);
  return {
    title: typeof org.title === "string" ? org.title : "(untitled course)",
    schema: `${schema} ${schemaVersion}`,
    items,
    launchHref: firstLaunchable?.launchHref ?? null,
  };
}
