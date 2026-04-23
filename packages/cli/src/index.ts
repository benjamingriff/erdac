#!/usr/bin/env node

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "@erdac/server";

const command = process.argv[2];

switch (command) {
  case "dev":
    await runDev();
    break;
  case "init":
    await runInit();
    break;
  default:
    printUsage();
    process.exit(1);
}

async function runDev(): Promise<void> {
  const staticDir = await resolveStaticDir();
  const port = readPortArg();
  const server = await startServer({
    cwd: process.cwd(),
    port,
    staticDir,
  });

  console.log(`[erdac] running at http://localhost:${server.port}`);

  if (!staticDir) {
    console.log("[erdac] no bundled web assets found.");
    console.log("[erdac] for local source development use: npm run dev");
  }

  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

async function runInit(): Promise<void> {
  const projectRoot = process.cwd();
  const schemaDirectory = path.join(projectRoot, "schema");
  const configPath = path.join(projectRoot, "diagram.config.yaml");
  const erdacDirectory = path.join(projectRoot, ".erdac");

  await fs.mkdir(schemaDirectory, { recursive: true });
  await fs.mkdir(erdacDirectory, { recursive: true });

  await writeIfMissing(
    configPath,
    formatConfig({
      entry: "./schema",
      layout: "auto",
      views: [
        {
          name: "core",
          include: ["users", "orders"],
        },
      ],
    }),
  );

  await writeIfMissing(
    path.join(schemaDirectory, "users.sql"),
    `create table users (
  id uuid primary key,
  email text not null,
  created_at timestamp not null
);
`,
  );

  await writeIfMissing(
    path.join(schemaDirectory, "orders.sql"),
    `create table orders (
  id uuid primary key,
  user_id uuid not null references users(id),
  total_cents integer not null
);
`,
  );

  console.log(`[erdac] initialized project in ${projectRoot}`);
  console.log("[erdac] next steps:");
  console.log("  1. Review diagram.config.yaml");
  console.log("  2. Run erdac dev");
  console.log("  3. Edit files in ./schema");
}

async function resolveStaticDir(): Promise<string | null> {
  const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(currentDirectory, "..", "dist", "web"),
    path.join(currentDirectory, "web"),
    path.join(process.cwd(), "apps", "web", "dist"),
  ];

  for (const candidate of candidates) {
    try {
      const stats = await fs.stat(candidate);

      if (stats.isDirectory()) {
        return candidate;
      }
    } catch {
      continue;
    }
  }

  return null;
}

async function writeIfMissing(filePath: string, content: string): Promise<void> {
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, content);
  }
}

function printUsage(): void {
  console.error("Usage: erdac <init|dev> [--port <number>]");
}

function formatConfig(config: {
  entry: string;
  layout: "auto";
  views: Array<{ name: string; include: string[] }>;
}): string {
  const lines = [`entry: ${config.entry}`, `layout: ${config.layout}`, "views:"];

  for (const view of config.views) {
    lines.push(`  - name: ${view.name}`);
    lines.push(
      `    include: [${view.include.map((value) => `"${value}"`).join(", ")}]`,
    );
  }

  return `${lines.join("\n")}\n`;
}

function readPortArg(): number | undefined {
  const portFlagIndex = process.argv.indexOf("--port");

  if (portFlagIndex === -1) {
    return undefined;
  }

  const value = process.argv[portFlagIndex + 1];
  const port = Number(value);

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid --port value "${value ?? ""}".`);
  }

  return port;
}
