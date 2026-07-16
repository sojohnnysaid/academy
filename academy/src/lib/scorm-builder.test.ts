import { describe, it, expect } from "vitest";
import AdmZip from "adm-zip";
import { parseCourseSpec, sanitizeBodyHtml } from "./course-spec";
import { buildScormPackage, renderIndexHtml, renderManifest } from "./scorm-builder";
import { parseManifest } from "./scorm-manifest";
import { mockCourseSpec } from "./course-agent";

const validSpec = {
  id: "agentic-sso-basics",
  title: "Agentic SSO Basics",
  sections: [
    {
      slug: "intro",
      heading: "Introduction",
      bodyHtml: "<p>Welcome to <strong>SSO</strong>.</p>",
      sources: [{ title: "SSO runbook", url: "https://example.com/runbook" }],
    },
    {
      slug: "setup",
      heading: "Setup steps",
      bodyHtml: "<ol><li>Create the app</li><li>Configure redirect</li></ol>",
      checklist: [{ slug: "created-app", label: "Created the OAuth app" }],
    },
  ],
  quiz: [
    {
      id: "q1",
      question: "What protocol does Agentic SSO use?",
      choices: ["FTP", "OAuth 2.1 + PKCE", "SMTP"],
      correctIndex: 1,
    },
  ],
};

describe("parseCourseSpec", () => {
  it("accepts a valid spec object", () => {
    const spec = parseCourseSpec(validSpec);
    expect(spec.id).toBe("agentic-sso-basics");
    expect(spec.sections).toHaveLength(2);
  });

  it("accepts a JSON string wrapped in markdown fences", () => {
    const spec = parseCourseSpec("```json\n" + JSON.stringify(validSpec) + "\n```");
    expect(spec.title).toBe("Agentic SSO Basics");
  });

  it("rejects out-of-range correctIndex", () => {
    const bad = {
      ...validSpec,
      quiz: [{ ...validSpec.quiz[0], correctIndex: 5 }],
    };
    expect(() => parseCourseSpec(bad)).toThrow();
  });

  it("rejects duplicate section slugs", () => {
    const bad = { ...validSpec, sections: [validSpec.sections[0], validSpec.sections[0]] };
    expect(() => parseCourseSpec(bad)).toThrow();
  });

  it("sanitizes disallowed HTML in bodyHtml", () => {
    const dirty = {
      ...validSpec,
      sections: [
        {
          slug: "intro",
          heading: "x",
          bodyHtml: '<p onclick="evil()">hi</p><script>alert(1)</script><img src=x>',
        },
      ],
    };
    const spec = parseCourseSpec(dirty);
    expect(spec.sections[0].bodyHtml).toBe("<p>hi</p>alert(1)");
  });
});

describe("sanitizeBodyHtml", () => {
  it("strips attributes from allowed tags", () => {
    expect(sanitizeBodyHtml('<p class="x" style="y">a</p>')).toBe("<p>a</p>");
  });
  it("removes disallowed tags but keeps text", () => {
    expect(sanitizeBodyHtml("<a href='x'>link</a> <em>ok</em>")).toBe("link <em>ok</em>");
  });
});

describe("buildScormPackage", () => {
  const spec = parseCourseSpec(validSpec);

  it("produces a zip whose manifest passes the ingest parser", () => {
    const zip = new AdmZip(buildScormPackage(spec));
    const manifest = zip.getEntry("imsmanifest.xml");
    expect(manifest).toBeTruthy();
    const parsed = parseManifest(manifest!.getData().toString("utf8"));
    expect(parsed.title).toBe("Agentic SSO Basics");
    expect(parsed.launchHref).toBe("index.html");
    expect(parsed.schema).toContain("SCORM");
    for (const f of ["index.html", "course.js", "styles.css"]) {
      expect(zip.getEntry(f)).toBeTruthy();
    }
  });

  it("injects course config with sections and answer key", () => {
    const html = renderIndexHtml(spec);
    expect(html).toContain('"sections":["intro","setup","quiz","finish"]');
    expect(html).toContain('"quizCorrect":{"q1":"b"}');
  });

  it("escapes user-controlled strings in HTML", () => {
    const evil = parseCourseSpec({
      ...validSpec,
      title: '<script>alert("x")</script>',
    });
    const html = renderIndexHtml(evil);
    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).toContain("&lt;script&gt;");
  });

  it("escapes XML special characters in the manifest", () => {
    const spec2 = parseCourseSpec({ ...validSpec, title: "Tips & <Tricks>" });
    const xml = renderManifest(spec2);
    expect(xml).toContain("Tips &amp; &lt;Tricks&gt;");
    expect(() => parseManifest(xml)).not.toThrow();
  });
});

describe("mockCourseSpec", () => {
  it("returns a spec that survives validation and builds", () => {
    const spec = mockCourseSpec({ topic: "Agentic SSO", audience: "new SAs", sections: 3 });
    expect(spec.sections).toHaveLength(3);
    expect(() => buildScormPackage(spec)).not.toThrow();
  });
});
