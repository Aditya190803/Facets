import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import nextConfig from "../../next.config";

/**
 * Next.js copies these values into the pages it sends, so every visitor can read them.
 * Before adding a name, make sure its value is safe to publish. An API key is not.
 */
const PUBLIC_NAMES = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_CONTACT_EMAIL",
  "NEXT_PUBLIC_SITE_URL",
];

const root = process.cwd();
const sourceFiles = [
  "next.config.ts",
  "proxy.ts",
  ...["app", "src", "packages"].flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.[cm]?[jt]sx?$/.test(file) && !/\.test\.[jt]sx?$/.test(file))
      .map((file) => join(folder, file)),
  ),
];

describe("public environment variables", () => {
  it("finds the source files", () => {
    expect(sourceFiles.length).toBeGreaterThan(50);
  });

  it("uses only names that are safe to publish", () => {
    const unexpected = sourceFiles.flatMap((file) =>
      (readFileSync(join(root, file), "utf8").match(/NEXT_PUBLIC_\w+/g) ?? [])
        .filter((name) => !PUBLIC_NAMES.includes(name))
        .map((name) => `${file}: ${name}`),
    );
    expect(unexpected).toEqual([]);
  });

  it("does not publish values through the env option in next.config.ts", () => {
    expect(nextConfig.env).toBeUndefined();
  });
});
