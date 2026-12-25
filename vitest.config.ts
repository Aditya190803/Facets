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
          name: "convex",
          environment: "edge-runtime",
          include: ["convex/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "web",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.test.{ts,tsx}"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}", "convex/lib/**/*.ts"],
      exclude: ["**/*.test.{ts,tsx}", "src/test/**"],
    },
  },
});
