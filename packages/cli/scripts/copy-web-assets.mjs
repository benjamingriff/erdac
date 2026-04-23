import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDirectory, "../../..");
const sourceDirectory = path.join(repoRoot, "apps", "web", "dist");
const targetDirectory = path.join(repoRoot, "packages", "cli", "dist", "web");

await mkdir(path.dirname(targetDirectory), { recursive: true });
await rm(targetDirectory, { recursive: true, force: true });
await cp(sourceDirectory, targetDirectory, { recursive: true });

console.log(`[erdac] copied web assets to ${targetDirectory}`);
