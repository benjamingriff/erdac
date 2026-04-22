export type ColumnDef = {
  name: string;
  type: string;
  nullable?: boolean;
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
};

export type Diagnostic = {
  level: "info" | "warning" | "error";
  message: string;
};

export type Graph = {
  tables: TableNode[];
  relationships: RelationshipEdge[];
  diagnostics: Diagnostic[];
};

export type LayoutState = {
  positions: Record<string, { x: number; y: number }>;
  pinned?: string[];
};

export type ProjectConfig = {
  entry: string;
  layout?: "auto";
};

export type GraphUpdatedEvent = {
  type: "graph:updated";
  graph: Graph;
};

export type GraphErrorEvent = {
  type: "graph:error";
  error: string;
};

export type ServerEvent = GraphUpdatedEvent | GraphErrorEvent;
