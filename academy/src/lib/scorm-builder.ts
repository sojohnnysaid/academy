// Renders a validated CourseSpec into a SCORM 2004 package zip that the
// existing ingest pipeline (imsmanifest parse -> storage -> player) accepts.
import AdmZip from "adm-zip";
import { CourseSpec, CourseSection, QuizQuestion, escapeHtml } from "./course-spec";
import { runtimeJs } from "./scorm-template/runtime";
import { stylesCss } from "./scorm-template/styles";

const CHOICE_LETTERS = ["a", "b", "c", "d", "e", "f"];

function renderChecklist(section: CourseSection): string {
  if (!section.checklist?.length) return "";
  const items = section.checklist
    .map(
      (item) => `        <label class="check-item"><input type="checkbox" data-kind="checklist" data-slug="${escapeHtml(`${section.slug}-${item.slug}`)}" data-label="${escapeHtml(item.label)}"><span class="check-box"></span><span class="check-text"><strong>${escapeHtml(item.label)}</strong></span></label>`,
    )
    .join("\n");
  return `      <div class="check-group">\n${items}\n      </div>\n`;
}

function renderSources(section: CourseSection): string {
  if (!section.sources?.length) return "";
  const items = section.sources
    .map(
      (s) =>
        `          <li><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title)}</a></li>`,
    )
    .join("\n");
  return `      <div class="sources">\n        <h4>Sources</h4>\n        <ul>\n${items}\n        </ul>\n      </div>\n`;
}

function renderSection(
  section: CourseSection,
  prev: string | null,
  next: string,
  nextLabel: string,
  first: boolean,
): string {
  const back = prev
    ? `<button class="btn" data-goto="${escapeHtml(prev)}">\u2190 Back</button>`
    : "<span></span>";
  return `    <section class="section" data-section="${escapeHtml(section.slug)}"${first ? "" : " hidden"}>
      <h1>${escapeHtml(section.heading)}</h1>
      <div class="body-copy">${section.bodyHtml}</div>
${renderChecklist(section)}${renderSources(section)}      <div class="nav-buttons">${back}<button class="btn primary" data-goto="${escapeHtml(next)}">${escapeHtml(nextLabel)} \u2192</button></div>
    </section>`;
}

function renderQuizQuestion(q: QuizQuestion, n: number): string {
  const choices = q.choices
    .map(
      (choice, i) =>
        `          <label class="radio-item"><input type="radio" name="quiz.${escapeHtml(q.id)}" value="${CHOICE_LETTERS[i]}"><span class="radio-dot"></span>${escapeHtml(choice)}</label>`,
    )
    .join("\n");
  return `        <div class="quiz-q" data-q="${escapeHtml(q.id)}" data-label="${escapeHtml(q.question)}">
          <h3>${n}. ${escapeHtml(q.question)}</h3>
${choices}
          <div class="q-feedback" hidden></div>
        </div>`;
}

export function renderIndexHtml(spec: CourseSpec): string {
  const sectionSlugs = [...spec.sections.map((s) => s.slug), "quiz", "finish"];
  const quizCorrect = Object.fromEntries(
    spec.quiz.map((q) => [q.id, CHOICE_LETTERS[q.correctIndex]]),
  );
  const config = { sections: sectionSlugs, quizCorrect };

  const steps = [
    ...spec.sections.map(
      (s) =>
        `      <li data-section="${escapeHtml(s.slug)}"><button class="step-btn" data-goto="${escapeHtml(s.slug)}"><span class="step-dot"></span>${escapeHtml(s.heading)}</button></li>`,
    ),
    `      <li data-section="quiz"><button class="step-btn" data-goto="quiz"><span class="step-dot"></span>Knowledge check</button></li>`,
    `      <li data-section="finish"><button class="step-btn" data-goto="finish"><span class="step-dot"></span>Finish</button></li>`,
  ].join("\n");

  const sections = spec.sections
    .map((s, i) => {
      const prev = i === 0 ? null : spec.sections[i - 1].slug;
      const next = i === spec.sections.length - 1 ? "quiz" : spec.sections[i + 1].slug;
      const nextLabel =
        i === spec.sections.length - 1 ? "Next: Knowledge check" : `Next: ${spec.sections[i + 1].heading}`;
      return renderSection(s, prev, next, nextLabel, i === 0);
    })
    .join("\n\n");

  const lastSectionSlug = spec.sections[spec.sections.length - 1].slug;
  const quizQuestions = spec.quiz.map((q, i) => renderQuizQuestion(q, i + 1)).join("\n");

  // </script> inside the JSON would terminate the config block early.
  const configJson = JSON.stringify(config).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(spec.title)}</title>
<link rel="stylesheet" href="styles.css">
</head>
<body>
<div class="app">
  <nav class="sidebar">
    <div class="brand">
      <div class="brand-mark">G</div>
      <div>
        <div class="brand-title">Agentic Academy</div>
        <div class="brand-sub">${escapeHtml(spec.title)}</div>
      </div>
    </div>
    <ol class="steps" id="step-list">
${steps}
    </ol>
    <div class="progress-wrap">
      <div class="progress-label"><span>Progress</span><span id="progress-pct">0%</span></div>
      <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
    </div>
  </nav>

  <main class="content">
${sections}

    <section class="section" data-section="quiz" hidden>
      <h1>Knowledge check</h1>
      <p class="lede">${spec.quiz.length} quick question${spec.quiz.length === 1 ? "" : "s"}. You need 75% to pass \u2014 and you can retake it.</p>
      <form id="quiz-form">
${quizQuestions}
        <div class="quiz-actions">
          <button type="submit" class="btn primary" id="quiz-submit">Submit quiz</button>
          <div class="quiz-score" id="quiz-score" hidden></div>
        </div>
      </form>
      <div class="nav-buttons"><button class="btn" data-goto="${escapeHtml(lastSectionSlug)}">\u2190 Back</button><button class="btn primary" data-goto="finish">Next: Finish \u2192</button></div>
    </section>

    <section class="section" data-section="finish" hidden>
      <h1>You're all set</h1>
      <p class="lede" id="finish-status">Complete all checklist items and the quiz to finish the course.</p>
      <ul class="finish-summary" id="finish-summary"></ul>
      <div class="nav-buttons">
        <button class="btn" data-goto="quiz">\u2190 Back</button>
        <button class="btn primary big" id="finish-btn" disabled>Finish course</button>
      </div>
      <p class="finish-done" id="finish-done" hidden>\u2705 Course completed and recorded. You can close this window.</p>
    </section>
  </main>
</div>
<script>window.COURSE_CONFIG = ${configJson};</script>
<script src="course.js"></script>
</body>
</html>
`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderManifest(spec: CourseSpec): string {
  // Manifest identifiers must be valid XML NCNames: no leading digit, no hyphen start.
  const base = `gen_${spec.id.replace(/-/g, "_")}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${base}_manifest" version="1.0"
    xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
    xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd
                        http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>2004 3rd Edition</schemaversion>
  </metadata>
  <organizations default="${base}_org">
    <organization identifier="${base}_org">
      <title>${escapeXml(spec.title)}</title>
      <item identifier="${base}_item" identifierref="${base}_resource">
        <title>${escapeXml(spec.title)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="${base}_resource" type="webcontent" adlcp:scormType="sco" href="index.html">
      <file href="index.html"/>
      <file href="course.js"/>
      <file href="styles.css"/>
    </resource>
  </resources>
</manifest>
`;
}

/** Build a complete SCORM package zip from a validated CourseSpec. */
export function buildScormPackage(spec: CourseSpec): Buffer {
  const zip = new AdmZip();
  zip.addFile("imsmanifest.xml", Buffer.from(renderManifest(spec), "utf8"));
  zip.addFile("index.html", Buffer.from(renderIndexHtml(spec), "utf8"));
  zip.addFile("course.js", Buffer.from(runtimeJs, "utf8"));
  zip.addFile("styles.css", Buffer.from(stylesCss, "utf8"));
  return zip.toBuffer();
}
