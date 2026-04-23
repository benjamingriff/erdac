import { promises as fs } from "node:fs";
import path from "node:path";
import type { Graph, LayoutState } from "@erdac/core";

const COLUMN_WIDTH = 360;
const COLUMN_HEIGHT = 220;
const HORIZONTAL_GAP = 150;
const VERTICAL_GAP = 80;

export function createMergedLayout(
  graph: Graph,
  savedLayout: LayoutState | null,
): LayoutState {
  const autoLayout = createAutoLayout(graph);
  const positions = { ...autoLayout.positions };
  const pinned = new Set(savedLayout?.pinned ?? []);

  for (const table of graph.tables) {
    const savedPosition = savedLayout?.positions[table.id];

    if (savedPosition) {
      positions[table.id] = savedPosition;
      pinned.add(table.id);
    }
  }

  return {
    positions,
    pinned: [...pinned].sort(),
  };
}

export function pruneLayout(graph: Graph, layout: LayoutState): LayoutState {
  const validIds = new Set(graph.tables.map((table) => table.id));
  const positions: LayoutState["positions"] = {};

  for (const [tableId, position] of Object.entries(layout.positions)) {
    if (validIds.has(tableId)) {
      positions[tableId] = position;
    }
  }

  return {
    positions,
    pinned: (layout.pinned ?? []).filter((tableId) => validIds.has(tableId)),
  };
}

export async function readLayout(
  layoutPath: string,
  graph: Graph,
): Promise<LayoutState | null> {
  try {
    const raw = await fs.readFile(layoutPath, "utf8");
    return pruneLayout(graph, sanitizeLayout(JSON.parse(raw)));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

export async function writeLayout(
  layoutPath: string,
  graph: Graph,
  layout: LayoutState,
): Promise<LayoutState> {
  const sanitized = pruneLayout(graph, sanitizeLayout(layout));
  await fs.mkdir(path.dirname(layoutPath), { recursive: true });
  await fs.writeFile(layoutPath, JSON.stringify(sanitized, null, 2));
  return sanitized;
}

function createAutoLayout(graph: Graph): LayoutState {
  const indegree = new Map<string, number>();
  const edgesBySource = new Map<string, string[]>();

  for (const table of graph.tables) {
    indegree.set(table.id, 0);
    edgesBySource.set(table.id, []);
  }

  for (const edge of graph.relationships) {
    edgesBySource.get(edge.fromTable)?.push(edge.toTable);
    indegree.set(edge.toTable, (indegree.get(edge.toTable) ?? 0) + 1);
  }

  const queue = [...graph.tables]
    .map((table) => table.id)
    .filter((tableId) => (indegree.get(tableId) ?? 0) === 0)
    .sort();
  const layers = new Map<string, number>();

  while (queue.length > 0) {
    const tableId = queue.shift();

    if (!tableId) {
      continue;
    }

    const layer = layers.get(tableId) ?? 0;

    for (const neighbor of edgesBySource.get(tableId) ?? []) {
      const nextLayer = Math.max(layer + 1, layers.get(neighbor) ?? 0);
      layers.set(neighbor, nextLayer);
      indegree.set(neighbor, (indegree.get(neighbor) ?? 1) - 1);

      if ((indegree.get(neighbor) ?? 0) <= 0) {
        queue.push(neighbor);
      }
    }
  }

  for (const table of graph.tables) {
    if (!layers.has(table.id)) {
      layers.set(table.id, 0);
    }
  }

  const groups = new Map<number, string[]>();

  for (const table of graph.tables) {
    const layer = layers.get(table.id) ?? 0;
    const group = groups.get(layer) ?? [];
    group.push(table.id);
    groups.set(layer, group);
  }

  const positions: LayoutState["positions"] = {};

  for (const [layer, tableIds] of [...groups.entries()].sort(
    ([leftLayer], [rightLayer]) => leftLayer - rightLayer,
  )) {
    for (const [row, tableId] of tableIds.sort().entries()) {
      positions[tableId] = {
        x: layer * (COLUMN_WIDTH + HORIZONTAL_GAP),
        y: row * (COLUMN_HEIGHT + VERTICAL_GAP),
      };
    }
  }

  return {
    positions,
    pinned: [],
  };
}

function sanitizeLayout(layout: LayoutState): LayoutState {
  const positions: LayoutState["positions"] = {};

  for (const [tableId, position] of Object.entries(layout.positions ?? {})) {
    if (
      typeof position?.x === "number" &&
      Number.isFinite(position.x) &&
      typeof position?.y === "number" &&
      Number.isFinite(position.y)
    ) {
      positions[tableId] = {
        x: position.x,
        y: position.y,
      };
    }
  }

  const pinned = [...new Set((layout.pinned ?? []).filter(Boolean))];

  return {
    positions,
    pinned,
  };
}
