import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // e2e/ is Playwright's, not Vitest's
    exclude: ["e2e/**", "node_modules/**"],
  },
});
