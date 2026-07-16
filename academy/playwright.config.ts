import { defineConfig } from "@playwright/test";

// Smoke tests run against a dev server with Agentic SSO bypassed
// (AUTH_MODE=dev) and the dev user allowlisted as admin.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3100" },
  webServer: {
    command: "npm run dev -- --port 3100",
    // Next 16 dev answers Playwright's HTTP probe with 405, so wait on the
    // port rather than a URL.
    port: 3100,
    reuseExistingServer: true,
    timeout: 180_000,
    env: {
      AUTH_MODE: "dev",
      DEV_USER_EMAIL: "e2e-admin@example.com",
      ADMIN_EMAILS: "e2e-admin@example.com",
      APP_ORIGIN: "http://localhost:3100",
      NEXT_DIST_DIR: ".next-e2e",
    },
  },
});
