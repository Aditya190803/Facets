/// <reference types="vite-plus/test" />
import { defineConfig } from "vite-plus";
import path from "path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    // Server code needs no DOM, and jsdom is most of the suite's start-up cost.
    projects: [
      {
        extends: true,
        test: {
          name: "server",
          environment: "node",
          include: ["src/{core,db,server}/**/*.test.ts", "src/lib/actions.test.ts"],
          // Loading Postgres into memory takes a few seconds on a busy machine.
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
      {
        extends: true,
        test: {
          name: "web",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/{components,lib}/**/*.test.{ts,tsx}"],
          exclude: ["src/lib/actions.test.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.{ts,tsx}", "src/test/**"],
    },
  },
});
