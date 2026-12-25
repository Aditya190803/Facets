import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

// esbuild ships with the Convex CLI, so borrow that copy instead of adding a dependency.
const fromConvex = createRequire(createRequire(import.meta.url).resolve("convex/package.json"));
const { build } = fromConvex("esbuild");

const outfile = ".cache/clustering.mjs";
await build({
  entryPoints: ["scripts/clustering/corpus.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile,
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});
execFileSync(process.execPath, [outfile, ...process.argv.slice(2)], { stdio: "inherit" });
