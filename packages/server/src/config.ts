import { promises as fs } from "node:fs";
import path from "node:path";
import type { ProjectConfig, ViewConfig } from "@erdac/core";

export const CONFIG_FILE_NAME = "diagram.config.yaml";

export type LoadedProjectConfig = {
  config: ProjectConfig;
  configPath: string;
  projectRoot: string;
};

const DEFAULT_CONFIG: ProjectConfig = {
  entry: "./schema",
  layout: "auto",
  views: [],
};

export async function discoverProjectConfig(
  startDir: string,
): Promise<LoadedProjectConfig> {
  let currentDir = path.resolve(startDir);

  while (true) {
    const configPath = path.join(currentDir, CONFIG_FILE_NAME);

    try {
      const source = await fs.readFile(configPath, "utf8");
      return {
        config: parseProjectConfig(source),
        configPath,
        projectRoot: currentDir,
      };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code && code !== "ENOENT") {
        throw error;
      }
    }

    const parentDir = path.dirname(currentDir);

    if (parentDir === currentDir) {
      throw new Error(
        `Could not find ${CONFIG_FILE_NAME} in ${startDir} or any parent directory.`,
      );
    }

    currentDir = parentDir;
  }
}

export function fallbackProjectConfig(): ProjectConfig {
  return {
    ...DEFAULT_CONFIG,
    views: [],
  };
}

export function formatProjectConfig(config: ProjectConfig): string {
  const lines = [
    `entry: ${config.entry}`,
    `layout: ${config.layout ?? "auto"}`,
  ];

  if (config.views && config.views.length > 0) {
    lines.push("views:");

    for (const view of config.views) {
      lines.push(`  - name: ${view.name}`);
      lines.push(
        `    include: [${view.include.map((value) => `"${value}"`).join(", ")}]`,
      );
    }
  }

  return `${lines.join("\n")}\n`;
}

export async function resolveSchemaFiles(
  projectRoot: string,
  config: ProjectConfig,
): Promise<string[]> {
  const entryPath = path.resolve(projectRoot, config.entry);
  const entryStats = await fs.stat(entryPath);

  if (entryStats.isFile()) {
    return entryPath.endsWith(".sql") ? [entryPath] : [];
  }

  return walkSqlFiles(entryPath);
}

async function walkSqlFiles(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await walkSqlFiles(fullPath)));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".sql")) {
      files.push(fullPath);
    }
  }

  return files;
}

function parseProjectConfig(source: string): ProjectConfig {
  const lines = source.split(/\r?\n/);
  let index = 0;
  const config: ProjectConfig = {
    ...DEFAULT_CONFIG,
    views: [],
  };

  while (index < lines.length) {
    const rawLine = lines[index] ?? "";
    const line = stripComment(rawLine).trim();
    index += 1;

    if (!line) {
      continue;
    }

    if (line.startsWith("entry:")) {
      config.entry = parseScalar(line.slice("entry:".length));
      continue;
    }

    if (line.startsWith("layout:")) {
      const layout = parseScalar(line.slice("layout:".length));

      if (layout !== "auto") {
        throw new Error(`Unsupported layout value "${layout}".`);
      }

      config.layout = layout;
      continue;
    }

    if (line === "views:") {
      const views: ViewConfig[] = [];

      while (index < lines.length) {
        const nextRawLine = lines[index] ?? "";
        const trimmed = stripComment(nextRawLine).trim();

        if (!trimmed) {
          index += 1;
          continue;
        }

        const indent = countIndentation(nextRawLine);

        if (indent === 0) {
          break;
        }

        if (!trimmed.startsWith("- ")) {
          throw new Error(`Invalid views entry "${trimmed}".`);
        }

        const view: ViewConfig = {
          name: "",
          include: [],
        };

        let currentLine = trimmed.slice(2).trim();

        if (currentLine.startsWith("name:")) {
          view.name = parseScalar(currentLine.slice("name:".length));
        } else {
          throw new Error(`Expected view name, received "${trimmed}".`);
        }

        index += 1;

        while (index < lines.length) {
          const nestedRawLine = lines[index] ?? "";
          const nestedTrimmed = stripComment(nestedRawLine).trim();

          if (!nestedTrimmed) {
            index += 1;
            continue;
          }

          const nestedIndent = countIndentation(nestedRawLine);

          if (nestedIndent <= indent) {
            break;
          }

          if (nestedTrimmed.startsWith("include:")) {
            view.include = parseInlineArray(
              nestedTrimmed.slice("include:".length).trim(),
            );
            index += 1;
            continue;
          }

          throw new Error(`Unsupported view field "${nestedTrimmed}".`);
        }

        if (!view.name) {
          throw new Error("Each view requires a name.");
        }

        views.push(view);
      }

      config.views = views;
      continue;
    }

    throw new Error(`Unsupported config field "${line}".`);
  }

  return config;
}

function parseScalar(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, "");
}

function parseInlineArray(value: string): string[] {
  const trimmed = value.trim();

  if (!trimmed) {
    return [];
  }

  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
    throw new Error(`Expected inline array, received "${value}".`);
  }

  const content = trimmed.slice(1, -1).trim();

  if (!content) {
    return [];
  }

  return content
    .split(",")
    .map((item) => parseScalar(item))
    .filter(Boolean);
}

function stripComment(line: string): string {
  const hashIndex = line.indexOf("#");
  return hashIndex === -1 ? line : line.slice(0, hashIndex);
}

function countIndentation(line: string): number {
  const match = line.match(/^\s*/);
  return match?.[0].length ?? 0;
}
