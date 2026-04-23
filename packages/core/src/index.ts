export type Position = {
  x: number;
  y: number;
};

export type ColumnDef = {
  name: string;
  type: string;
  nullable?: boolean;
  primaryKey?: boolean;
};

export type TableNode = {
  id: string;
  name: string;
  schema?: string;
  columns: ColumnDef[];
  primaryKey?: string[];
};

export type RelationshipEdge = {
  id: string;
  fromTable: string;
  toTable: string;
  fromColumns?: string[];
  toColumns?: string[];
  kind: "foreign-key" | "inferred";
  label?: string;
};

export type Diagnostic = {
  level: "info" | "warning" | "error";
  message: string;
  file?: string;
  line?: number;
  code?: string;
};

export type Graph = {
  tables: TableNode[];
  relationships: RelationshipEdge[];
  diagnostics: Diagnostic[];
  builtAt: string;
};

export type LayoutState = {
  positions: Record<string, Position>;
  pinned?: string[];
};

export type ViewConfig = {
  name: string;
  include: string[];
};

export type ProjectConfig = {
  entry: string;
  layout?: "auto";
  views?: ViewConfig[];
};

export type GraphUpdatedEvent = {
  type: "graph:updated";
  graph: Graph;
};

export type GraphErrorEvent = {
  type: "graph:error";
  error: string;
};

export type ConfigUpdatedEvent = {
  type: "config:updated";
  config: ProjectConfig;
};

export type ServerEvent =
  | GraphUpdatedEvent
  | GraphErrorEvent
  | ConfigUpdatedEvent;

export function normalizeIdentifier(value: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    return trimmed;
  }

  const parts: string[] = [];
  let current = "";
  let inQuotes = false;

  for (const char of trimmed) {
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "." && !inQuotes) {
      parts.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  if (current) {
    parts.push(current);
  }

  return parts
    .map((part) => part.trim().replace(/^"(.*)"$/, "$1"))
    .filter(Boolean)
    .join(".");
}

export function tableDisplayName(table: TableNode): string {
  return table.schema ? `${table.schema}.${table.name}` : table.name;
}

export function wildcardToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
  const source = `^${escaped.replace(/\*/g, ".*")}$`;
  return new RegExp(source, "i");
}

export function matchesPattern(value: string, pattern: string): boolean {
  return wildcardToRegExp(pattern).test(value);
}

export function filterTablesByPatterns(
  tables: TableNode[],
  patterns: string[],
): TableNode[] {
  if (patterns.length === 0) {
    return tables;
  }

  return tables.filter((table) => {
    const name = tableDisplayName(table);
    return patterns.some((pattern) => matchesPattern(name, pattern));
  });
}
