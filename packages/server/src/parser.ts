import { promises as fs } from "node:fs";
import path from "node:path";
import type {
  ColumnDef,
  Diagnostic,
  Graph,
  RelationshipEdge,
  TableNode,
} from "@erdac/core";
import { normalizeIdentifier } from "@erdac/core";

type ParsedTable = TableNode & {
  filePath: string;
};

export async function buildGraphFromFiles(filePaths: string[]): Promise<Graph> {
  const diagnostics: Diagnostic[] = [];
  const tables = new Map<string, ParsedTable>();
  const relationships = new Map<string, RelationshipEdge>();

  for (const filePath of filePaths) {
    const source = await fs.readFile(filePath, "utf8");
    const { parsedTables, parsedRelationships, fileDiagnostics } = parseSqlFile(
      source,
      filePath,
    );

    diagnostics.push(...fileDiagnostics);

    for (const table of parsedTables) {
      if (tables.has(table.id)) {
        diagnostics.push({
          level: "warning",
          code: "duplicate-table",
          file: relativeDiagnosticPath(filePath),
          message: `Duplicate definition for table "${table.id}". Using the latest version.`,
        });
      }

      tables.set(table.id, table);
    }

    for (const edge of parsedRelationships) {
      relationships.set(edge.id, edge);
    }
  }

  if (tables.size === 0) {
    diagnostics.push({
      level: "warning",
      code: "empty-schema",
      message: "No tables were found in the configured SQL files.",
    });
  }

  return {
    tables: [...tables.values()]
      .sort((left, right) => left.id.localeCompare(right.id))
      .map(({ filePath: _filePath, ...table }) => table),
    relationships: [...relationships.values()].sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
    diagnostics,
    builtAt: new Date().toISOString(),
  };
}

function parseSqlFile(
  source: string,
  filePath: string,
): {
  parsedTables: ParsedTable[];
  parsedRelationships: RelationshipEdge[];
  fileDiagnostics: Diagnostic[];
} {
  const parsedTables: ParsedTable[] = [];
  const parsedRelationships: RelationshipEdge[] = [];
  const fileDiagnostics: Diagnostic[] = [];
  const createTablePattern =
    /create\s+table\s+(?:if\s+not\s+exists\s+)?([^\s(]+)\s*\(([\s\S]*?)\)\s*;/gi;

  for (const match of source.matchAll(createTablePattern)) {
    const rawIdentifier = match[1];
    const body = match[2];

    if (!rawIdentifier || !body) {
      continue;
    }

    const line = findLine(source, match.index ?? 0);
    const table = parseCreateTable(rawIdentifier, body, filePath, line);
    parsedTables.push(table.table);
    parsedRelationships.push(...table.relationships);
    fileDiagnostics.push(...table.diagnostics);
  }

  if (parsedTables.length === 0 && source.trim()) {
    fileDiagnostics.push({
      level: "info",
      code: "no-create-table",
      file: relativeDiagnosticPath(filePath),
      message: "No supported CREATE TABLE statements were found in this file.",
    });
  }

  return {
    parsedTables,
    parsedRelationships,
    fileDiagnostics,
  };
}

function parseCreateTable(
  rawIdentifier: string,
  body: string,
  filePath: string,
  line: number,
): {
  table: ParsedTable;
  relationships: RelationshipEdge[];
  diagnostics: Diagnostic[];
} {
  const tableId = normalizeIdentifier(rawIdentifier);
  const { schema, name } = splitTableId(tableId);
  const columns: ColumnDef[] = [];
  const primaryKey = new Set<string>();
  const relationships: RelationshipEdge[] = [];
  const diagnostics: Diagnostic[] = [];

  for (const segment of splitSqlList(body)) {
    const statement = segment.trim().replace(/\s+/g, " ");

    if (!statement) {
      continue;
    }

    const constraintStatement = statement.replace(
      /^constraint\s+\S+\s+/i,
      "",
    );

    if (/^primary key\s*\(/i.test(constraintStatement)) {
      for (const columnName of parseColumnList(
        constraintStatement.match(/^primary key\s*\((.+)\)$/i)?.[1] ?? "",
      )) {
        primaryKey.add(columnName);
      }

      continue;
    }

    const tableForeignKey = constraintStatement.match(
      /^foreign key\s*\((.+?)\)\s*references\s+([^\s(]+)\s*\((.+?)\)/i,
    );

    if (tableForeignKey) {
      const fromColumns = parseColumnList(tableForeignKey[1] ?? "");
      const toTable = normalizeIdentifier(tableForeignKey[2] ?? "");
      const toColumns = parseColumnList(tableForeignKey[3] ?? "");
      relationships.push(
        createRelationship(tableId, fromColumns, toTable, toColumns),
      );
      continue;
    }

    const parsedColumn = parseColumnDefinition(statement);

    if (!parsedColumn) {
      diagnostics.push({
        level: "warning",
        code: "unsupported-segment",
        file: relativeDiagnosticPath(filePath),
        line,
        message: `Could not interpret "${statement}" in table "${tableId}".`,
      });
      continue;
    }

    columns.push(parsedColumn.column);

    if (parsedColumn.column.primaryKey) {
      primaryKey.add(parsedColumn.column.name);
    }

    if (parsedColumn.reference) {
      relationships.push(
        createRelationship(
          tableId,
          [parsedColumn.column.name],
          parsedColumn.reference.tableId,
          parsedColumn.reference.columns,
        ),
      );
    }
  }

  const table: ParsedTable = {
    id: tableId,
    name,
    schema,
    columns,
    primaryKey: primaryKey.size > 0 ? [...primaryKey] : undefined,
    filePath,
  };

  return {
    table,
    relationships,
    diagnostics,
  };
}

function parseColumnDefinition(statement: string): {
  column: ColumnDef;
  reference?: {
    tableId: string;
    columns: string[];
  };
} | null {
  const firstSpaceIndex = statement.search(/\s/);

  if (firstSpaceIndex === -1) {
    return null;
  }

  const rawColumnName = statement.slice(0, firstSpaceIndex);
  const columnName = normalizeIdentifier(rawColumnName);
  const remainder = statement.slice(firstSpaceIndex).trim();
  const type = extractColumnType(remainder);

  if (!type) {
    return null;
  }

  const nullable = !/\bnot null\b/i.test(remainder);
  const primaryKey = /\bprimary key\b/i.test(remainder);
  const referenceMatch = remainder.match(
    /\breferences\s+([^\s(]+)\s*\((.+?)\)/i,
  );

  return {
    column: {
      name: columnName,
      type,
      nullable,
      primaryKey,
    },
    reference: referenceMatch
      ? {
          tableId: normalizeIdentifier(referenceMatch[1] ?? ""),
          columns: parseColumnList(referenceMatch[2] ?? ""),
        }
      : undefined,
  };
}

function extractColumnType(remainder: string): string {
  const keywords = [
    " not null",
    " null",
    " primary key",
    " references",
    " default",
    " check",
    " unique",
    " constraint",
  ];
  let depth = 0;
  let inQuotes = false;

  for (let index = 0; index < remainder.length; index += 1) {
    const char = remainder[index];

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (inQuotes) {
      continue;
    }

    if (char === "(") {
      depth += 1;
      continue;
    }

    if (char === ")") {
      depth = Math.max(0, depth - 1);
      continue;
    }

    if (depth !== 0) {
      continue;
    }

    const lowerRemainder = remainder.slice(index).toLowerCase();

    if (keywords.some((keyword) => lowerRemainder.startsWith(keyword))) {
      return remainder.slice(0, index).trim();
    }
  }

  return remainder.trim();
}

function splitSqlList(body: string): string[] {
  const items: string[] = [];
  let current = "";
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (const char of body) {
    if (char === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
    }

    if (char === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    }

    if (!inSingleQuote && !inDoubleQuote) {
      if (char === "(") {
        depth += 1;
      } else if (char === ")") {
        depth = Math.max(0, depth - 1);
      } else if (char === "," && depth === 0) {
        items.push(current);
        current = "";
        continue;
      }
    }

    current += char;
  }

  if (current.trim()) {
    items.push(current);
  }

  return items;
}

function parseColumnList(value: string): string[] {
  return splitSqlList(value)
    .map((item) => normalizeIdentifier(item))
    .filter(Boolean);
}

function createRelationship(
  fromTable: string,
  fromColumns: string[],
  toTable: string,
  toColumns: string[],
): RelationshipEdge {
  return {
    id: `${fromTable}:${fromColumns.join(",")}->${toTable}:${toColumns.join(",")}`,
    fromTable,
    toTable,
    fromColumns,
    toColumns,
    kind: "foreign-key",
    label: fromColumns.join(", "),
  };
}

function splitTableId(tableId: string): { schema?: string; name: string } {
  const [schema, name] = tableId.includes(".")
    ? tableId.split(".", 2)
    : [undefined, tableId];

  return {
    schema,
    name: name ?? tableId,
  };
}

function findLine(source: string, offset: number): number {
  return source.slice(0, offset).split(/\r?\n/).length;
}

function relativeDiagnosticPath(filePath: string): string {
  return path.relative(process.cwd(), filePath) || filePath;
}
