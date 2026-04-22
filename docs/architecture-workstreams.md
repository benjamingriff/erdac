# ERDAC Architecture And Workstreams

## Summary

This document breaks ERDAC into the main technical workstreams needed to deliver the PRD. It recommends defaults where they affect the early build, while keeping later-phase library choices open when they can be evaluated against real constraints.

Companion docs:

- `roadmap.md` defines the delivery order and phase outcomes.
- `implementation-chunks.md` turns these workstreams into execution-sized slices.

Recommended architectural shape:

- TypeScript workspace with shared domain types
- One CLI-driven local application that starts the backend and serves the frontend
- A browser UI that receives full graph snapshots first, then evolves toward smarter update handling only if needed
- Separate persistence for schema-derived structure vs user-managed layout/view state

## Proposed Public Interfaces

These are the main external or cross-boundary interfaces the implementation should stabilize early.

**CLI**

- `erdac init`
- `erdac dev`

**HTTP endpoints**

- `GET /graph`
- `GET /config`
- `GET /layout`
- `PUT /layout`

**WebSocket events**

- `graph:updated`
- `graph:error`
- `config:updated`

**Project files**

- `diagram.config.yaml`
- `.erdac/layout.json`
- views embedded in `diagram.config.yaml` initially
- `.erdac/views.json` only if Phase 4 complexity proves a separate file is warranted

**Shared core types**

```ts
export type Graph = {
  tables: TableNode[]
  relationships: RelationshipEdge[]
  diagnostics: Diagnostic[]
}

export type TableNode = {
  id: string
  name: string
  schema?: string
  columns: ColumnDef[]
  primaryKey?: string[]
}

export type RelationshipEdge = {
  id: string
  fromTable: string
  toTable: string
  fromColumns?: string[]
  toColumns?: string[]
  kind: "foreign-key" | "inferred"
}

export type LayoutState = {
  positions: Record<string, { x: number; y: number }>
  pinned?: string[]
}

export type ProjectConfig = {
  entry: string
  layout?: "auto"
  views?: ViewConfig[]
}
```

## Workstream 1: Workspace And Package Shape

**Purpose**

Set up a codebase shape that supports incremental delivery without forcing a rewrite when packaging for npm.

**Responsibilities**

- Shared tooling configuration
- Package boundaries
- Build outputs for CLI, server logic, and frontend assets
- Local developer workflow

**Recommended default**

Use a TypeScript workspace with 3-4 packages:

- `packages/core` for domain types, config loading, and parser/output contracts
- `packages/server` for watcher, graph lifecycle, and transport
- `packages/cli` for commands and packaging entrypoints
- `apps/web` for the React UI

**Alternatives to evaluate**

- Single-package app for faster initial setup
- Fewer packages if package boundaries start slowing down Phase 0

**Decision timing**

Choose in Phase 0 because it affects imports, builds, and LLM task boundaries.

## Workstream 2: Domain Model And Contracts

**Purpose**

Define the data shapes that every other workstream depends on.

**Responsibilities**

- Graph representation
- Diagnostics representation
- Layout and saved-view types
- API and WebSocket payload types

**Recommended default**

Use plain serializable TypeScript types with runtime validation only at external boundaries.

**Alternatives to evaluate**

- Schema library such as Zod for config and payload validation
- Class-based domain model if behavior becomes complex, though this is unlikely to be needed early

**Decision timing**

Choose the base types in Phase 0. Add runtime schema validation in Phase 1 or 4 when config and API edges become real.

## Workstream 3: SQL/DDL Parsing Pipeline

**Purpose**

Convert local schema files into a normalized graph that the rest of the system can consume.

**Responsibilities**

- File discovery under the configured entry path
- SQL parsing
- Extraction of tables, columns, keys, and relationships
- Dialect limitations and diagnostics
- Graph normalization

**Recommended default**

Start with a constrained subset parser that handles the SQL patterns present in fixture files. Favor correctness on a narrow slice over premature broad dialect support.

Possible approaches:

- SQL parser library with a post-processing normalization layer
- Custom extraction over a parser AST

**Alternatives to evaluate**

- Regex-heavy extraction for very early speed, only if it is clearly disposable
- Multi-dialect abstraction layer later, after real fixture coverage exists

**Decision timing**

Pick the initial parser strategy in Phase 1. Revisit in Phase 6 based on real schema coverage.

## Workstream 4: File Watching And Graph Lifecycle

**Purpose**

Maintain a live graph projection of local files with predictable updates.

**Responsibilities**

- Watch schema and config files
- Trigger rebuilds
- Manage startup load vs subsequent updates
- Handle file add/change/delete events
- Surface non-fatal errors

**Recommended default**

Use a full graph rebuild on each change in the MVP unless performance proves it inadequate. This keeps the implementation simpler and reduces state bugs in early phases.

**Alternatives to evaluate**

- Incremental parsing and graph patching
- Debounce and batching strategies for noisy file events

**Decision timing**

Choose full rebuild in Phase 1. Revisit incremental updates only if performance becomes a measured problem.

## Workstream 5: Backend Server And Transport

**Purpose**

Expose the graph, config, and layout state to the browser and push live updates.

**Responsibilities**

- HTTP endpoints
- WebSocket lifecycle
- Static asset serving in packaged mode
- Error and diagnostics transport
- CORS or origin behavior for local development if needed

**Recommended default**

Use a minimal Node server with explicit endpoints and a lightweight WebSocket implementation. Serve snapshot data over HTTP and live invalidation/update events over WebSocket.

**Alternatives to evaluate**

- A small web framework if routing or middleware starts to add friction
- SSE instead of WebSocket if the update model remains server-to-client only

**Decision timing**

Choose in Phase 0-1 because transport contracts shape both frontend and backend implementation.

## Workstream 6: Frontend Graph Canvas

**Purpose**

Render tables and relationships in a browser UI that remains understandable as features grow.

**Responsibilities**

- Node and edge rendering
- Selection and hover behavior
- Pan/zoom and viewport management
- Table detail presentation
- React state boundaries between server data and local UI state

**Recommended default**

Start with a library-backed node/edge canvas if it accelerates the MVP without forcing generic diagram-editor complexity. Keep domain state separate from rendering-library state so the renderer can be swapped later if necessary.

**Alternatives to evaluate**

- Custom SVG renderer for tighter control
- Canvas/WebGL approach only if large-graph performance demands it

**Decision timing**

Choose the initial renderer in Phase 0-1. Revisit only if layout or interaction constraints appear.

## Workstream 7: Layout Engine

**Purpose**

Place tables in readable positions and reconcile automatic layout with manual edits.

**Responsibilities**

- Default node placement
- Graph directionality choices
- Re-layout triggers
- Merge strategy with saved manual positions

**Recommended default**

Treat layout as a pure function from graph plus optional overrides to positioned nodes. Prefer a deterministic algorithm and stable output over an ambitious but erratic result.

**Alternatives to evaluate**

- Hierarchical or DAG-style layout libraries
- Force-directed layout for exploratory modes only

**Decision timing**

Choose the first layout strategy in Phase 3 once real graph rendering exists.

## Workstream 8: Layout Persistence

**Purpose**

Store user-managed positioning separately from schema structure.

**Responsibilities**

- File location and file format
- Read/write semantics
- Conflict handling when tables are renamed or removed
- Reset behavior

**Recommended default**

Persist layout to `.erdac/layout.json` in the project root, keyed by stable table identifiers. Write only user-managed data, not computed auto-layout output.

**Alternatives to evaluate**

- Embed layout in a single YAML config file
- Store named layout variants later if the product grows beyond a single default layout

**Decision timing**

Choose in Phase 3 because it depends on real layout interactions.

## Workstream 9: Project Config And Saved Views

**Purpose**

Control schema discovery and repeatable subsets of the graph without turning the tool into a general-purpose modeling platform.

**Responsibilities**

- Config discovery and parsing
- Entry path configuration
- Named views
- Include patterns and selection behavior
- Validation and user diagnostics

**Recommended default**

Use `diagram.config.yaml` as the primary project config. Keep views in config unless layout-specific view state becomes complex enough to justify a second persistence file.

**Alternatives to evaluate**

- JSON config for stricter machine editing
- TOML if the user base strongly prefers it

**Decision timing**

Basic config lands in Phase 1. Expanded views/config ergonomics land in Phase 4.

## Workstream 10: Export

**Purpose**

Produce diagrams suitable for docs and design review.

**Responsibilities**

- Export command or UI action
- SVG serialization
- PNG/image export if required
- Viewport and styling consistency

**Recommended default**

Ship SVG export first. It is the simplest path to useful output and preserves quality for docs workflows.

**Alternatives to evaluate**

- Client-side raster export from SVG
- Server-side rendering only if packaging or fidelity issues make it necessary

**Decision timing**

Choose in Phase 4, after the UI and layout are stable enough to export meaningfully.

## Workstream 11: CLI And Packaging

**Purpose**

Turn the application into a product users can install and run locally.

**Responsibilities**

- `init` and `dev` command UX
- Template generation
- Bundling server and frontend assets
- npm package contents
- versioning and release checks

**Recommended default**

Publish a single npm package named `erdac` that exposes the CLI and includes built frontend assets.

**Alternatives to evaluate**

- Separate internal packages with one published wrapper package
- Later standalone binary distribution if install friction proves material

**Decision timing**

Initial CLI lands in Phase 0. Distribution-quality packaging lands in Phase 5.

## Workstream 12: Testing Strategy

**Purpose**

Provide confidence without waiting until the end of the project to add coverage.

**Responsibilities**

- Fixture-driven parser tests
- Graph normalization tests
- Watcher/update tests
- Frontend interaction tests
- End-to-end smoke tests for `erdac dev`
- Packaged artifact install checks

**Recommended default**

Bias tests toward the product loop:

- unit tests for parser and normalization logic
- integration tests for watcher/server behavior
- minimal UI tests for navigation flows
- smoke tests for the packaged CLI path

**Alternatives to evaluate**

- Broader browser automation later if the UI becomes interaction-heavy
- Snapshot-heavy UI tests only if they remain low-noise

**Decision timing**

Start in Phase 0 with shared test harnesses and fixtures, then expand in every subsequent phase.

## Workstream 13: Local Deployment And Use

**Purpose**

Define how the product is actually used outside the codebase.

**Responsibilities**

- First-run docs
- example config and schema files
- local URL/dev-server behavior
- startup diagnostics and recovery guidance

**Recommended default**

Document two paths:

- contributor path from the repo
- consumer path from npm

Keep the product local-first and offline-capable by default.

**Alternatives to evaluate**

- later editor integration
- later binary install path

**Decision timing**

Start basic docs in Phase 0 and finalize the external-user path in Phase 5.

## Open Decisions To Defer Intentionally

These decisions should remain open until the relevant phase.

- Exact SQL parser library, until Phase 1 fixtures define the true need
- Exact graph rendering library, until Phase 0-1 proves the minimum interaction model
- Exact auto-layout library, until Phase 3 has real diagrams to test against
- Whether views live in config or separate persistence, until Phase 4 complexity is known
- Whether incremental rebuilds are needed, until Phase 6 performance evidence exists
