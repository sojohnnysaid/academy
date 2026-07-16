// Capture 1920x1080 stills of each course section for the intro video.
import { chromium } from "@playwright/test";

const url = "file://" + process.cwd() + "/content-src/agentic-ui-tour/index.html";
const outDir = process.env.OUT_DIR || "../tour/intro-course";
const browser = await chromium.launch();
// 1440x810 viewport at 4/3 scale = 1920x1080 output with larger, frame-filling UI
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3 });
await page.goto(url);
// Freeze animations so no still is captured mid fade-in
await page.addStyleTag({ content: "* { animation: none !important; transition: none !important; }" });

await page.screenshot({ path: `${outDir}/still-01-welcome.png` });
await page.click("button.btn.primary[data-next]");

for (const h of ["nav", "greeting", "searchbox", "feed", "usermenu"]) {
  await page.click(`.panel[data-panel="1"] [data-hotspot="${h}"]`);
  if (h !== "usermenu") await page.click(".tooltip .tt-close");
}
await page.screenshot({ path: `${outDir}/still-02-home.png` });
await page.click(".tooltip .tt-close");
await page.click("#home-next");

await page.fill("#query-input", "time off");
await page.screenshot({ path: `${outDir}/still-03-search.png` });
await page.click('.ac-row[data-suggest="doc"]');
await page.click("#search-next");

for (const h of ["tabs", "result", "filters"]) {
  await page.click(`.panel[data-panel="3"] [data-hotspot="${h}"]`);
  await page.click(".tooltip .tt-close");
}
await page.screenshot({ path: `${outDir}/still-04-serp.png` });
await page.click("#serp-next");

await page.click("#admin-avatar");
await page.screenshot({ path: `${outDir}/still-05-usermenu.png` });
await page.click("#open-admin-console");
await page.click("#anthropic-kebab");
await page.screenshot({ path: `${outDir}/still-06-models.png` });
await page.click("#manage-models-btn");
await page.click("#claude-switch");
await page.click("#ms-toggle");
await page.check('#ms-menu input[value="Engineering"]');
await page.check('#ms-menu input[value="Support"]');
await page.screenshot({ path: `${outDir}/still-07-manage.png` });
await page.click("#save-models");
await page.click("#admin-next");
await page.screenshot({ path: `${outDir}/still-08-finish.png` });

await browser.close();
console.log("STILLS OK");
