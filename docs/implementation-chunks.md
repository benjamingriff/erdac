# ERDAC Implementation Chunks

## Summary

This document breaks the roadmap into medium-sized execution chunks that can be picked up by a human or delegated to an LLM. Each chunk is intentionally larger than a micro-task, but still scoped tightly enough to avoid ambiguous ownership.

Companion docs:

- `roadmap.md` explains why the phases are ordered this way.
- `architecture-workstreams.md` explains the subsystem and interface context behind each chunk.

Ownership guidance:

- `Human-preferred`: better for learning-heavy design choices or nuanced tradeoffs.
- `LLM-friendly`: bounded implementation with clear interfaces and acceptance checks.
- `Either`: suitable for either path with normal review.

## Phase 0: Product Skeleton

### P0.1 Workspace, Build, And Shared Types

**Objective**

Set up the TypeScript workspace, package boundaries, shared tooling, and cross-package domain types.

**Why now**

Every later chunk depends on stable import paths, build boundaries, and shared contracts.

**Prerequisites**

- PRD review only

**Implementation surfaces**

- workspace/package structure
- TypeScript config and build scripts
- shared `Graph`, `ProjectConfig`, `LayoutState`, and event payload types

**Acceptance checks**

- All packages build and typecheck.
- Shared types import cleanly from both backend and frontend code.
- The repo shape supports parallel work without circular ownership.

**Ownership fit**

- `Human-preferred`

### P0.2 CLI And Local App Shell

**Objective**

Create a minimal CLI plus backend/frontend shell that serves placeholder graph data end to end.

**Why now**

It establishes the product loop before real parsing work and gives later chunks a live surface to plug into.

**Prerequisites**

- P0.1

**Implementation surfaces**

- `erdac dev` entrypoint
- local HTTP server
- WebSocket connection path
- placeholder graph endpoint
- browser UI shell

**Acceptance checks**

- Running the local dev command opens a browser-accessible UI.
- The UI renders placeholder nodes and edges.
- Frontend receives data from the backend through the intended transport path.

**Ownership fit**

- `Either`

### P0.3 Fixtures, Docs, And Developer Workflow

**Objective**

Add sample schema inputs, local run instructions, and a repeatable contributor workflow.

**Why now**

Fixtures and run docs give every later chunk a stable target and reduce handoff friction.

**Prerequisites**

- P0.2

**Implementation surfaces**

- sample schema directory
- example config
- basic contributor documentation
- simple smoke-check command list

**Acceptance checks**

- A new contributor can follow the docs and reach the placeholder UI.
- Fixture files are realistic enough to drive parser and layout work later.

**Ownership fit**

- `Either`

## Phase 1: First Working Vertical Slice

### P1.1 Config Loading And Schema Discovery

**Objective**

Implement config discovery and file collection for schema inputs.

**Why now**

The parser, watcher, and CLI all depend on a reliable project entry path.

**Prerequisites**

- P0.1
- P0.3

**Implementation surfaces**

- `diagram.config.yaml` loading
- path resolution rules
- schema file discovery
- startup diagnostics for missing or invalid config

**Acceptance checks**

- The app finds schema files from the configured entry path.
- Invalid config surfaces actionable errors.
- The config contract is shared between CLI, server, and tests.

**Ownership fit**

- `LLM-friendly`

### P1.2 Minimal SQL-To-Graph Parser

**Objective**

Parse a narrow but real subset of SQL/DDL into normalized graph data.

**Why now**

This is the first chunk that turns the product from scaffold into actual schema tooling.

**Prerequisites**

- P0.1
- P0.3
- P1.1

**Implementation surfaces**

- parser entrypoint
- AST or extraction normalization layer
- table, column, primary key, and foreign key extraction
- parse diagnostics

**Acceptance checks**

- Representative fixtures produce the expected graph shape.
- Unsupported statements degrade into diagnostics rather than crashes.
- Parser output is serializable and stable for API use.

**Ownership fit**

- `Human-preferred`

### P1.3 Watcher And Graph Rebuild Loop

**Objective**

Watch the filesystem, rebuild the graph on changes, and publish updates to connected clients.

**Why now**

Live updates are the core product differentiator in the PRD.

**Prerequisites**

- P1.1

**Implementation surfaces**

- file watcher integration
- full rebuild lifecycle
- in-memory graph store
- WebSocket event publishing
- restart-safe error handling

**Acceptance checks**

- File add, change, and delete events trigger graph refreshes.
- Broken SQL produces visible diagnostics without taking down the server.
- Multiple rapid file events do not leave the UI in stale state.

**Ownership fit**

- `LLM-friendly`

### P1.4 Real Graph Rendering In The UI

**Objective**

Replace placeholder rendering with real server-driven nodes and relationships.

**Why now**

It closes the first end-to-end loop from local SQL files to a browser ERD.

**Prerequisites**

- P0.2
- P1.1
- P1.2
- P1.3

**Implementation surfaces**

- graph fetch on load
- WebSocket-driven refresh
- node and edge rendering
- basic loading and error states

**Acceptance checks**

- The browser shows the current schema graph from local files.
- Live updates appear after editing SQL.
- Empty state, loading state, and parse-error state are distinguishable.

**Ownership fit**

- `Either`

## Phase 2: Interaction And Usability Core

### P2.1 Viewport Navigation And Selection

**Objective**

Add pan, zoom, fit-to-view, and basic node selection behavior.

**Why now**

The product is not practically usable on real schemas without navigation controls.

**Prerequisites**

- P1.4

**Implementation surfaces**

- viewport state
- pointer interactions
- fit and reset controls
- selected-node state boundaries

**Acceptance checks**

- Users can navigate the graph without losing context.
- Selection persists sensibly across graph refreshes.
- Interaction remains stable on typical fixture graphs.

**Ownership fit**

- `LLM-friendly`

### P2.2 Search, Filter, And Focus

**Objective**

Implement exploration tools for finding and isolating relevant schema areas.

**Why now**

Search and focus are core MVP features and make the tool useful before layout persistence exists.

**Prerequisites**

- P2.1

**Implementation surfaces**

- table search UI
- client-side graph filtering
- focus-on-table plus immediate neighbors
- state reset rules on live updates

**Acceptance checks**

- Searching for a table reliably finds and reveals it.
- Focus mode reduces the graph to the target plus neighbors.
- Filters do not corrupt the underlying graph state after updates.

**Ownership fit**

- `Either`

### P2.3 UX States And Diagnostics Pass

**Objective**

Improve the product feedback loop around invalid config, empty schemas, parse errors, and reconnect behavior.

**Why now**

A live local tool needs to explain failure clearly or it quickly becomes frustrating.

**Prerequisites**

- P1.3
- P1.4

**Implementation surfaces**

- startup error state
- in-app diagnostics panel or equivalent
- reconnect/disconnected indicators
- empty and no-match states

**Acceptance checks**

- Common failure modes are visible and actionable.
- The UI stays usable during transient watcher or transport issues.
- Diagnostics do not obscure the main graph unnecessarily.

**Ownership fit**

- `Human-preferred`

## Phase 3: Layout System

### P3.1 Auto-Layout Integration

**Objective**

Introduce deterministic automatic node placement for readable default diagrams.

**Why now**

Manual positioning is not useful until there is a credible default layout to start from.

**Prerequisites**

- P1.4
- P2.1

**Implementation surfaces**

- layout engine adapter
- graph-to-layout input mapping
- layout output normalization
- recompute trigger rules

**Acceptance checks**

- Representative schemas render in a readable layout without manual intervention.
- The same input graph produces stable output positions.
- Layout recalculation does not break selection and viewport behavior.

**Ownership fit**

- `Human-preferred`

### P3.2 Manual Position Overrides And Persistence

**Objective**

Allow users to drag nodes, save positions, and restore them on reload.

**Why now**

This is the point where the diagram becomes user-curated rather than purely generated.

**Prerequisites**

- P3.1

**Implementation surfaces**

- drag interaction
- layout override merge logic
- `.erdac/layout.json` read/write behavior
- reset-to-auto flow

**Acceptance checks**

- Dragged positions persist across app restarts.
- Reset restores automatic placement cleanly.
- Deleted or renamed tables do not leave broken persistence artifacts in the UI.

**Ownership fit**

- `Either`

### P3.3 Layout Change Semantics

**Objective**

Define and implement the rules for how layout behaves when the graph changes over time.

**Why now**

Without explicit semantics, live updates and saved positions will quickly conflict.

**Prerequisites**

- P3.2

**Implementation surfaces**

- pinned vs unpinned behavior
- merge rules for new nodes
- removed-node cleanup
- documentation of layout precedence

**Acceptance checks**

- Existing manual positions are preserved where appropriate.
- New nodes enter the layout predictably.
- The behavior is documented well enough to hand off to future contributors.

**Ownership fit**

- `Human-preferred`

## Phase 4: Views, Export, And Project Ergonomics

### P4.1 Named Views And Config Expansion

**Objective**

Add repeatable schema subsets driven by project config.

**Why now**

Named views build directly on the now-stable graph and layout system.

**Prerequisites**

- P1.1
- P3.3

**Implementation surfaces**

- config schema expansion
- include pattern handling
- active view selection
- view-aware graph derivation

**Acceptance checks**

- Users can define named views in config and switch between them.
- View filters behave consistently with search and focus tools.
- Invalid view config produces actionable diagnostics.

**Ownership fit**

- `Either`

### P4.2 Export Pipeline

**Objective**

Export the current diagram for docs and review workflows.

**Why now**

Export is most useful after layout, view filtering, and core interactions are stable.

**Prerequisites**

- P3.2
- P4.1

**Implementation surfaces**

- SVG export path
- current-view/current-layout capture rules
- optional PNG export follow-on if required
- export UI affordance

**Acceptance checks**

- Exported SVG matches the active visible diagram closely enough for documentation use.
- Export works from realistic local projects, not only fixtures.

**Ownership fit**

- `LLM-friendly`

### P4.3 Config And Project UX Hardening

**Objective**

Make configuration and project setup understandable for real users.

**Why now**

Feature growth without config UX cleanup will make the product feel internally coherent but externally rough.

**Prerequisites**

- P4.1

**Implementation surfaces**

- config docs and examples
- startup messaging
- project validation pass
- migration path for config changes if needed

**Acceptance checks**

- First-time users can understand required files and expected behavior.
- Common misconfigurations are diagnosed early.

**Ownership fit**

- `Either`

## Phase 5: Packaging, Install, And Local Use

### P5.1 `init` Command And Template Experience

**Objective**

Implement the project bootstrap flow promised in the PRD.

**Why now**

The product needs a repeatable first-run path before packaging is credible.

**Prerequisites**

- P4.3

**Implementation surfaces**

- `erdac init`
- example config/template generation
- starter schema or example project assets
- post-init guidance

**Acceptance checks**

- `init` creates a usable starting point for a new project.
- Generated files align with the current config and layout expectations.

**Ownership fit**

- `LLM-friendly`

### P5.2 npm Packaging And Asset Bundling

**Objective**

Bundle the CLI, backend, and frontend assets into a distributable npm package.

**Why now**

This is the transition from dev workspace to consumable product.

**Prerequisites**

- P5.1

**Implementation surfaces**

- package publish contents
- built frontend asset inclusion
- CLI bin wiring
- version/build scripts

**Acceptance checks**

- The packed artifact installs cleanly in a separate test directory.
- `erdac dev` works from the packaged install, not only from source.

**Ownership fit**

- `Human-preferred`

### P5.3 First-Run Docs And Smoke-Test Flow

**Objective**

Document and verify the external-user setup path.

**Why now**

Packaging without a proven first-run path leaves the product effectively internal-only.

**Prerequisites**

- P5.2

**Implementation surfaces**

- install docs
- quickstart
- smoke-test checklist
- known limitations section for MVP

**Acceptance checks**

- An external-user path exists from install to live ERD without relying on repo knowledge.
- The smoke test covers init, dev, editing SQL, and seeing browser updates.

**Ownership fit**

- `Either`

## Phase 6: Hardening And Extension Seams

### P6.1 Parser Coverage And Dialect Strategy

**Objective**

Expand parser reliability and define how dialect support will scale.

**Why now**

The MVP loop exists; now the parser needs to survive a wider range of real schemas.

**Prerequisites**

- P1.2
- production-like schema examples from earlier phases

**Implementation surfaces**

- additional fixture corpus
- dialect gap analysis
- unsupported feature handling
- parser roadmap notes

**Acceptance checks**

- The parser succeeds on a broader, documented set of schema patterns.
- Remaining unsupported constructs fail predictably with diagnostics.

**Ownership fit**

- `Human-preferred`

### P6.2 Performance And Watcher Robustness

**Objective**

Address responsiveness and reliability issues that show up on larger projects.

**Why now**

This work should follow measured bottlenecks, not speculative optimization.

**Prerequisites**

- real usage data from Phases 1-5

**Implementation surfaces**

- rebuild timing instrumentation
- watcher debounce or batching
- optional incremental update design
- frontend rendering performance review

**Acceptance checks**

- Known slow paths are measured and improved.
- Live update behavior remains correct under rapid file churn.

**Ownership fit**

- `LLM-friendly`

### P6.3 Extension Seams And Post-MVP Backlog Framing

**Objective**

Stabilize the boundaries that future work such as dbt inputs or richer modeling semantics will depend on.

**Why now**

This prevents the MVP implementation from painting the project into a corner.

**Prerequisites**

- Phases 0-5 largely complete

**Implementation surfaces**

- parser/provider abstraction notes
- graph enrichment extension points
- persistence boundary docs
- backlog of explicitly deferred features

**Acceptance checks**

- Future work can be described as additive extensions rather than invasive rewrites.
- Deferred scope is documented clearly enough to guide the next planning pass.

**Ownership fit**

- `Human-preferred`

## Recommended Delegation Pattern

- Hand `Human-preferred` chunks to yourself when the main value is learning or when tradeoffs are still live.
- Hand `LLM-friendly` chunks to an LLM with the prerequisite chunk IDs and acceptance checks copied into the prompt.
- Review integration points manually whenever a chunk touches shared types, config semantics, or persistence behavior.
