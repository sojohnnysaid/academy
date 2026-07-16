// End-to-end smoke test: walks the full capstone with a stub SCORM 2004 API
// and asserts final score/completion. Run: node smoke.mjs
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
      // real LMSes maintain the interactions collection count automatically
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
const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
await page.addInitScript(scormStub);
await page.goto("file://" + join(dir, "index.html"));

const shot = (n) => page.screenshot({ path: join(dir, `smoke-${n}.png`) });
const expect = async (cond, msg) => { if (!(await cond)) throw new Error("FAIL: " + msg); };

// Section 0 → 1
await page.click("text=Accept the brief");

// --- Section 1: find the agent
await page.click("#nav-agents");
await page.click("#agent-support-copilot");
await expect(page.locator("#urlbar-1").textContent().then(t => t.includes("/chat/agents/mho4lwzylcozgoc2")), "URL shows agent id");
await page.click("#copy-agent-id");
await expect(page.locator("#s1-next").isEnabled(), "section 1 complete");
await shot("1-agent");
await page.click("#s1-next");

// --- Section 2: client API token
await page.click("#admin-avatar");
await page.click("#open-admin-console");
await page.click("#nav-api-tokens");
await expect(page.locator("#urlbar-2").textContent().then(t => t.includes("/admin/tokenManagement")), "admin URL");
await page.click("#client-tab");
await expect(page.locator("#urlbar-2").textContent().then(t => t.includes("tab=client")), "client tab URL");
await page.click("#add-token-btn");
await page.fill("#tok-desc", "AcmeDesk agent integration");
await page.click('.scope-pill[data-scope="AGENTS"]');
await page.fill("#tok-expiry", "12/31/2026");
await expect(page.locator("#modal-save").isEnabled(), "save enabled");
await page.click("#modal-save");
await page.click("#copy-token");
await shot("2-token");
await page.click("#modal-close");
await expect(page.locator("#s2-next").isEnabled(), "section 2 complete");
await page.click("#s2-next");

// --- Section 3: SDK wiring
await page.click("#paste-token");
await page.click("#paste-agent-id");
await page.click("#run-check");
await page.waitForTimeout(3000);
await expect(page.locator("#terminal").textContent().then(t => t.includes("Integration check passed")), "check passed");
await expect(page.locator("#s3-next").isEnabled(), "section 3 complete");
await shot("3-code");
await page.click("#s3-next");

// --- Section 4: AcmeDesk
await page.click("#ask-copilot");
await page.waitForTimeout(2000);
await page.click("#insert-reply");
await expect(page.locator("#s4-next").isEnabled(), "section 4 complete");
await shot("4-app");
await page.click("#s4-next");

// --- Finish
await expect(page.locator("#finish-summary").textContent().then(t => t.includes("13/13")), "13/13 in summary");
await page.click("#finish-btn");
const scorm = await page.evaluate(() => window.__scorm);
await shot("5-finish");
await b.close();

const checks = {
  "score.raw": scorm["cmi.score.raw"] === "13",
  "score.scaled": scorm["cmi.score.scaled"] === "1.0000",
  completion: scorm["cmi.completion_status"] === "completed",
  success: scorm["cmi.success_status"] === "passed",
  interactions: parseInt(scorm["cmi.interactions.12.id"] ? "13" : "0") === 13,
};
console.log(checks);
if (Object.values(checks).every(Boolean)) console.log("SMOKE PASS");
else { console.error("SMOKE FAIL", scorm); process.exit(1); }
