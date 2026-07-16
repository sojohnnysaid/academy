import { chromium } from "@playwright/test";

const url = "file://" + process.cwd() + "/content-src/agentic-ui-tour/index.html";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(url);

// Simulate finishing the intro video (media playback is flaky headless)
await page.evaluate(() => {
  document.getElementById("intro-video").dispatchEvent(new Event("ended"));
});

await page.click("button.btn.primary[data-next]"); // start

// Section 1: click all 5 hotspots
for (const h of ["nav", "greeting", "searchbox", "feed", "usermenu"]) {
  await page.click(`.panel[data-panel="1"] [data-hotspot="${h}"]`);
  await page.click(".tooltip .tt-close");
}
await page.screenshot({ path: "content-src/agentic-ui-tour/shot-home.png" });
if (await page.isDisabled("#home-next")) throw new Error("home-next still disabled");
await page.click("#home-next");

// Section 2: type + suggestion
await page.fill("#query-input", "time off");
await page.click('.ac-row[data-suggest="doc"]');
await page.screenshot({ path: "content-src/agentic-ui-tour/shot-search.png" });
if (await page.isDisabled("#search-next")) throw new Error("search-next still disabled");
await page.click("#search-next");

// Section 3: SERP hotspots
for (const h of ["tabs", "result", "filters"]) {
  await page.click(`.panel[data-panel="3"] [data-hotspot="${h}"]`);
  await page.click(".tooltip .tt-close");
}
await page.screenshot({ path: "content-src/agentic-ui-tour/shot-serp.png" });
await page.click("#serp-next");

// Section 4: admin flow
await page.click("#admin-avatar");
await page.click("#open-admin-console");
await page.click("#anthropic-kebab");
await page.click("#manage-models-btn");
await page.click("#claude-switch");
await page.click("#ms-toggle");
await page.check('#ms-menu input[value="Engineering"]');
await page.check('#ms-menu input[value="Support"]');
await page.click("#save-models");
await page.screenshot({ path: "content-src/agentic-ui-tour/shot-admin.png" });
await page.click("#back-to-models");
await page.screenshot({ path: "content-src/agentic-ui-tour/shot-admin-list.png" });
if (await page.isDisabled("#admin-next")) throw new Error("admin-next still disabled");
await page.click("#admin-next");

// Finish
const summary = await page.textContent("#finish-summary");
console.log("SUMMARY:", summary.replace(/\s+/g, " "));
const pill = await page.textContent("#score-pill");
console.log("SCORE PILL:", pill);
await page.click("#finish-btn");
await page.screenshot({ path: "content-src/agentic-ui-tour/shot-finish.png" });

console.log("JS errors:", errors.length ? errors : "none");
await browser.close();
if (errors.length) process.exit(1);
console.log("SMOKE OK");
