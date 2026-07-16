// Smoke test: build a SCORM package from the mock CourseSpec, extract it, and
// drive it in a headless browser (nav, checklist, quiz, finish gating).
// Run with: npx tsx scripts/smoke-generated-course.mjs
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { chromium } from "@playwright/test";
import { mockCourseSpec } from "../src/lib/course-agent.ts";
import { buildScormPackage } from "../src/lib/scorm-builder.ts";

const spec = mockCourseSpec({ topic: "Agentic SSO", audience: "new SAs", sections: 3 });
const buffer = buildScormPackage(spec);

const dir = mkdtempSync(path.join(tmpdir(), "gen-course-"));
writeFileSync(path.join(dir, "package.zip"), buffer);
new AdmZip(buffer).extractAllTo(dir, true);
console.log("extracted to", dir);

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto("file://" + path.join(dir, "index.html"));

const assert = (cond, msg) => {
  if (!cond) throw new Error("SMOKE FAIL: " + msg);
  console.log("ok:", msg);
};

assert((await page.locator("#step-list li").count()) === 5, "sidebar has 3 sections + quiz + finish");
assert(await page.locator('.section[data-section="module-1"]').isVisible(), "first section visible");

// Checklist
await page.locator('input[data-kind="checklist"]').first().check({ force: true });
assert((await page.locator("#progress-pct").textContent()) !== "0%", "progress advances on checklist");

// Navigate to quiz and answer correctly (mock answer key: q1=a, q2=b)
await page.locator('.step-btn[data-goto="quiz"]').click();
await page.locator('input[name="quiz.q1"][value="a"]').check({ force: true });
await page.locator('input[name="quiz.q2"][value="b"]').check({ force: true });
await page.locator("#quiz-submit").click();
const score = await page.locator("#quiz-score").textContent();
assert(score.includes("2/2"), "quiz scores 2/2, got: " + score);

// Finish gate
await page.locator('.step-btn[data-goto="finish"]').click();
assert(!(await page.locator("#finish-btn").isDisabled()), "finish button enabled when all done");
await page.locator("#finish-btn").click();
assert(await page.locator("#finish-done").isVisible(), "completion recorded");

assert(errors.length === 0, "no page errors (" + errors.join("; ") + ")");

await browser.close();
console.log("SMOKE PASS");
