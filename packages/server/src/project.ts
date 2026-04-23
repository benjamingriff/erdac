import path from "node:path";
import type { Diagnostic, Graph, LayoutState, ProjectConfig } from "@erdac/core";
import {
  discoverProjectConfig,
  fallbackProjectConfig,
  resolveSchemaFiles,
} from "./config.js";
import { createMergedLayout, readLayout } from "./layout.js";
import { buildGraphFromFiles } from "./parser.js";

export type ProjectSnapshot = {
  config: ProjectConfig;
  configPath: string | null;
  graph: Graph;
  layout: LayoutState;
  layoutPath: string;
  projectRoot: string;
  schemaFiles: string[];
};

export async function loadProjectSnapshot(
  workingDirectory: string,
): Promise<ProjectSnapshot> {
  try {
    const discovered = await discoverProjectConfig(workingDirectory);
    const schemaFiles = await resolveSchemaFiles(
      discovered.projectRoot,
      discovered.config,
    );
    const graph = await buildGraphFromFiles(schemaFiles);
    const layoutPath = path.join(discovered.projectRoot, ".erdac", "layout.json");
    const savedLayout = await readLayout(layoutPath, graph);
    const layout = createMergedLayout(graph, savedLayout);

    return {
      config: discovered.config,
      configPath: discovered.configPath,
      graph,
      layout,
      layoutPath,
      projectRoot: discovered.projectRoot,
      schemaFiles,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const graph = createDiagnosticGraph({
      level: "error",
      code: "config-load-failed",
      message,
    });
    const layoutPath = path.join(workingDirectory, ".erdac", "layout.json");

    return {
      config: fallbackProjectConfig(),
      configPath: null,
      graph,
      layout: createMergedLayout(graph, null),
      layoutPath,
      projectRoot: workingDirectory,
      schemaFiles: [],
    };
  }
}

function createDiagnosticGraph(diagnostic: Diagnostic): Graph {
  return {
    tables: [],
    relationships: [],
    diagnostics: [diagnostic],
    builtAt: new Date().toISOString(),
  };
}
