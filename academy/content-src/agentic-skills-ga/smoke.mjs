// Walks the full Skills GA course with a stub SCORM 2004 API. Run: node smoke.mjs
import { chromium } from "@playwright/test";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const dir = dirname(fileURLToPath(import.meta.url));

const scormStub = `
  window.__scorm = {};
  window.API_1484_11 = {
    Initialize: () => "true",
    Terminate: () => "true",
    GetValue: (k) => window.__scorm[k] ?? "",
    SetValue: (k, v) => {
      window.__scorm[k] = v;
      const m = k.match(/^cmi\\.interactions\\.(\\d+)\\.id$/);
      if (m) {
        const cur = parseInt(window.__scorm["cmi.interactions._count"] || "0", 10);
        window.__scorm["cmi.interactions._count"] = String(Math.max(cur, parseInt(m[1], 10) + 1));
      }
      return "true";
    },
    Commit: () => "true",
    GetLastError: () => "0",
    GetErrorString: () => "",
    GetDiagnostic: () => "",
  };
`;

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 950 } });
await page.addInitScript(scormStub);
await page.goto("file://" + join(dir, "index.html"));

const shot = (n) => page.screenshot({ path: join(dir, `smoke-${n}.png`) });
const expect = async (cond, msg) => { if (!(await cond)) throw new Error("FAIL: " + msg); };

await page.click("text=Let's go");

// --- S1: library
await page.click("#nav-skills");
await page.click("#existing-skill");
await page.click(".tt-close");
await page.click("#add-skill-btn");
await shot("1-library");
await expect(page.locator("#s1-next").isEnabled(), "s1 complete");
await page.click("#menu-github"); // jumps to section 2

// --- S2: GitHub import
await page.click("#copy-gh-url");
await page.click("#open-import");
await page.click("#gh-url");
await expect(page.locator("#preview-btn").isEnabled(), "preview enabled after autofill");
await page.click("#preview-btn");
await shot("2-preview");
await page.click("#import-btn");
await page.click("#enable-skill-2");
await expect(page.locator("#s2-next").isEnabled(), "s2 complete");
await page.click("#s2-next");

// --- S3: chat
await page.fill("#chat-input", "/");
await page.click("#pick-account-brief");
await page.click("#send-chat");
await page.waitForTimeout(2500);
await expect(page.locator("#assistant-text").textContent().then(t => t.includes("Globex renewal brief")), "assistant reply");
await shot("3-chat");
await page.click("#s3-next");

// --- S4: governance
await page.click("#nav-admin-skills");
await page.check("#tps-enabled");
await page.click("#save-setup");
await page.click("#manage-tab");
await page.click("#auto-enable-switch");
await shot("4-govern");
await expect(page.locator("#s4-next").isEnabled(), "s4 complete");
await page.click("#s4-next");

// --- S5: quiz (q1 wrong on purpose, rest right)
await page.click('.quiz-q[data-q="q1"] .quiz-opt[data-opt="a"]');
await page.click('.quiz-q[data-q="q2"] .quiz-opt[data-opt="c"]');
await page.click('.quiz-q[data-q="q3"] .quiz-opt[data-opt="a"]');
await page.click('.quiz-q[data-q="q4"] .quiz-opt[data-opt="b"]');
await shot("5-quiz");
await expect(page.locator("#s5-next").isEnabled(), "quiz done");
await page.click("#s5-next");

// --- Finish: 16/17 (94%) should pass
await expect(page.locator("#finish-summary").textContent().then(t => t.includes("16/17")), "16/17 total");
await page.click("#finish-btn");
const scorm = await page.evaluate(() => window.__scorm);
await b.close();

const checks = {
  raw16: scorm["cmi.score.raw"] === "16",
  completed: scorm["cmi.completion_status"] === "completed",
  passed: scorm["cmi.success_status"] === "passed",
  q1incorrect: (() => {
    const n = parseInt(scorm["cmi.interactions._count"], 10);
    for (let i = 0; i < n; i++) {
      if (scorm[`cmi.interactions.${i}.id`] === "quiz.q1")
        return scorm[`cmi.interactions.${i}.result`] === "incorrect";
    }
    return false;
  })(),
  interactions17: parseInt(scorm["cmi.interactions._count"], 10) === 17,
};
console.log(checks);
if (Object.values(checks).every(Boolean)) console.log("SMOKE PASS");
else { console.error("SMOKE FAIL", scorm); process.exit(1); }
