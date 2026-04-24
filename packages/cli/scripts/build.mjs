import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(currentDirectory, "..");
const repoRoot = path.resolve(packageRoot, "../..");
const outDirectory = path.join(packageRoot, "dist");

await rm(outDirectory, { recursive: true, force: true });
await mkdir(outDirectory, { recursive: true });

await build({
  entryPoints: [path.join(packageRoot, "src", "index.ts")],
  outfile: path.join(outDirectory, "index.js"),
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  sourcemap: true,
  external: ["ws"],
  alias: {
    "@erdac/server": path.join(repoRoot, "packages", "server", "src", "index.ts"),
    "@erdac/core": path.join(repoRoot, "packages", "core", "src", "index.ts"),
  },
});
