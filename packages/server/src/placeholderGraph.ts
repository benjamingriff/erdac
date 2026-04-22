import type { Graph } from "@erdac/core";

export const placeholderGraph: Graph = {
  tables: [
    {
      id: "users",
      name: "users",
      columns: [
        { name: "id", type: "uuid" },
        { name: "email", type: "text" },
        { name: "created_at", type: "timestamp" },
      ],
      primaryKey: ["id"],
    },
    {
      id: "orders",
      name: "orders",
      columns: [
        { name: "id", type: "uuid" },
        { name: "user_id", type: "uuid" },
        { name: "total_cents", type: "integer" },
      ],
      primaryKey: ["id"],
    },
  ],
  relationships: [
    {
      id: "orders-users",
      fromTable: "orders",
      toTable: "users",
      fromColumns: ["user_id"],
      toColumns: ["id"],
      kind: "foreign-key",
    },
  ],
  diagnostics: [],
};
