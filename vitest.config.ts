import { defineConfig } from "vitest/config";

// Unit tests for pure logic (booking times and free slots). Run with `npm test`.
export default defineConfig({
  test: { include: ["src/**/*.test.ts", "open-source/**/*.test.mjs"], environment: "node" },
  resolve: { alias: { "@tuli/plugin-sdk": new URL("./src/plugin-sdk", import.meta.url).pathname, "@": new URL("./src", import.meta.url).pathname } },
});
