# ERDAC Delivery Roadmap

## Summary

This roadmap translates the PRD into a delivery sequence that favors thin vertical slices over layer-by-layer implementation. The goal is to get a working product in front of us early, then iterate on usability, layout quality, project ergonomics, and packaging.

Companion docs:

- `architecture-workstreams.md` explains the subsystem boundaries and deferred technology choices.
- `implementation-chunks.md` breaks the roadmap into handoff-ready units of work.

Planning principles:

- Ship something runnable as early as possible.
- Keep SQL/DDL files as the source of truth.
- Make choices now only when they affect sequencing or interfaces.
- Defer library-level decisions that can be evaluated inside the phase where they matter.
- Break work into chunks large enough for meaningful ownership, but small enough to hand to a human or LLM without ambiguity.

Recommended default stack for early phases:

- TypeScript across the stack
- Vite + React frontend
- Node.js CLI and local dev server
- Shared domain types in a common package
- WebSocket push for live graph updates

## Phase 0: Product Skeleton

**Goal**

Create a runnable shell that proves the product shape before real parsing and layout work begins.

**User-visible outcome**

`erdac dev` opens a browser UI backed by placeholder graph data, with a repo structure and workflow that can grow without rework.

**Main work**

- Define workspace layout, package boundaries, and shared TypeScript configuration.
- Establish the CLI entrypoint and a local development command flow.
- Create shared graph/config types used by both backend and frontend.
- Stand up a minimal HTTP/WebSocket server and a frontend canvas shell rendering fixture data.
- Add sample schema fixtures and a basic docs path for local use.

**Dependencies**

- PRD interpretation only; no implementation prerequisites.

**Decisions to make now**

- Workspace structure: single package vs multi-package workspace.
- Dev server ownership: one server that also serves the frontend vs split Vite/frontend and backend during development.
- Initial domain model shape for graph, config, and update events.

**Choices that can wait**

- Final parser library
- Final rendering library
- Final export implementation

**Exit criteria**

- A new contributor can clone the repo, install dependencies, run one command, and see a placeholder ERD in the browser.
- Shared types compile cleanly across frontend and backend boundaries.
- The project structure is stable enough for parallel feature work in later phases.

## Phase 1: First Working Vertical Slice

**Goal**

Replace placeholders with the thinnest real loop from local SQL files to a live ERD in the browser.

**User-visible outcome**

Point the tool at a schema directory, run `erdac dev`, edit a SQL file, and watch the browser update.

**Main work**

- Load project config and discover schema files.
- Parse a constrained subset of SQL/DDL into tables, columns, keys, and relationships.
- Watch the filesystem for adds, changes, and deletes.
- Rebuild the in-memory graph and push updates over WebSocket.
- Render real nodes and edges in the frontend with basic loading and error states.

**Dependencies**

- Phase 0 shell and shared interfaces.

**Decisions to make now**

- Minimum SQL dialect support for MVP fixtures.
- Full rebuild vs incremental rebuild strategy for the first slice.
- Initial API/event contract for graph snapshots and parse diagnostics.

**Choices that can wait**

- Multi-dialect parsing strategy
- Advanced diagnostics UX
- Saved views and layout persistence

**Exit criteria**

- The core PRD loop works end to end on representative local schema files.
- Parse failures surface clearly without crashing the app.
- A smoke test or manual script can prove live updates after file edits.

## Phase 2: Interaction And Usability Core

**Goal**

Turn the vertical slice into a usable exploration tool instead of a proof of concept.

**User-visible outcome**

Users can navigate larger schemas, search for tables, focus on relevant neighbors, and understand error and empty states.

**Main work**

- Add pan, zoom, fit-to-view, and selection behavior.
- Implement search and graph filtering.
- Add table detail affordances and neighbor focus mode.
- Improve loading, empty, and invalid-schema states.
- Stabilize frontend state handling around graph updates and transient UI state.

**Dependencies**

- Phase 1 live graph loop.

**Decisions to make now**

- Where transient UI state lives relative to server-driven graph state.
- Whether filter/focus is purely client-side over the current graph or request-driven.

**Choices that can wait**

- Advanced styling and theming
- Rich keyboard shortcuts
- Large-graph performance optimizations beyond obvious bottlenecks

**Exit criteria**

- Real schema exploration is practical on small-to-medium graphs.
- Search/filter/focus behavior remains stable across live updates.
- Basic interaction tests cover the main navigation flows.

## Phase 3: Layout System

**Goal**

Introduce durable diagram organization without violating the rule that schema files remain the source of truth.

**User-visible outcome**

The tool auto-arranges diagrams, allows manual repositioning, persists overrides separately, and can reset back to automatic layout.

**Main work**

- Add an auto-layout engine with sensible defaults.
- Define the boundary between graph structure and layout state.
- Support drag-and-drop node positioning in the UI.
- Persist layout overrides to a local project file.
- Merge auto-layout output with manual overrides on reload and graph changes.

**Dependencies**

- Phase 2 interaction foundation.

**Decisions to make now**

- Layout persistence file shape and ownership.
- When layout recomputes vs when existing manual positions are preserved.
- Whether layout runs entirely in the frontend, backend, or a shared module.

**Choices that can wait**

- Multiple layout algorithms
- Collaborative editing
- Advanced constraint-based layout rules

**Exit criteria**

- Auto-layout produces readable defaults for representative schemas.
- Manual overrides survive restarts and non-destructive graph updates.
- Reset behavior is predictable and documented.

## Phase 4: Views, Export, And Project Ergonomics

**Goal**

Make the tool useful for review, presentation, and recurring schema workflows.

**User-visible outcome**

Users can save named views, focus on subsets of the schema, export diagrams, and manage project configuration without editing internal files blindly.

**Main work**

- Expand project config to support named views and include patterns.
- Implement saved-view selection and application.
- Add SVG-first export, with image export if needed.
- Improve config validation and diagnostics.
- Tighten the local project story around config discovery and example setup.

**Dependencies**

- Phase 3 layout and persistence model.

**Decisions to make now**

- Saved view representation and relation to layout overrides.
- Export ownership: frontend snapshot vs server-generated output.

**Choices that can wait**

- Rich styling presets
- Publish/share flows
- Non-local storage options

**Exit criteria**

- Users can create repeatable diagram subsets for common workflows.
- Export output is good enough for docs and design review.
- Config errors are actionable rather than opaque.

## Phase 5: Packaging, Install, And Local Use

**Goal**

Turn the project into a consumable local product instead of a dev-only repo.

**User-visible outcome**

A user can install ERDAC from npm, initialize a project, run `erdac dev`, and follow a documented local setup path.

**Main work**

- Finalize CLI commands such as `init` and `dev`.
- Package the application for npm distribution.
- Ensure frontend assets bundle correctly into the distributed package.
- Write first-run docs and a sample project path.
- Add install and smoke-test checks against the packed artifact.

**Dependencies**

- Phases 0-4 complete enough for a coherent MVP.

**Decisions to make now**

- Single published package vs package family.
- Template content shipped by `init`.
- Minimum supported Node.js version.

**Choices that can wait**

- Standalone binary distribution
- Editor integrations
- Telemetry or usage analytics

**Exit criteria**

- The packed npm artifact can be installed and run outside the development workspace.
- The init/dev flow matches the PRD's intended experience.
- First-time setup docs are enough for an external user to succeed.

## Phase 6: Hardening And Extension Seams

**Goal**

Improve reliability and intentionally prepare for post-MVP growth without expanding scope into dbt, lineage, or collaboration.

**User-visible outcome**

The MVP feels dependable on real projects and has clear seams for future parser, modeling, and integration work.

**Main work**

- Expand parser coverage and dialect handling strategy.
- Improve diagnostics, recovery, and watcher robustness.
- Address performance issues on larger schemas.
- Refine persistence behavior for layout and views under graph evolution.
- Document extension points for future integrations such as dbt artifacts.

**Dependencies**

- Functional MVP from Phases 0-5.

**Decisions to make now**

- Which hardening work blocks an initial release and which can remain post-release backlog.
- What extension interfaces should be stabilized early.

**Choices that can wait**

- dbt-specific features
- lineage inference
- modeling semantics beyond relational schema structure

**Exit criteria**

- Known MVP risks are reduced to an acceptable level for regular use.
- The codebase has clear boundaries for future extensions.
- Performance and error handling are good enough for realistic local projects.

## Suggested Milestones

- **Milestone A**: End of Phase 1. Core local loop works.
- **Milestone B**: End of Phase 3. Product is usable for real schema work.
- **Milestone C**: End of Phase 5. MVP is installable and externally runnable.
- **Milestone D**: End of Phase 6. MVP is hardened enough for repeated use.

## Recommended Working Pattern

- Use Phases 0-1 to establish the shared architecture and developer loop.
- Use chunk-level planning from `implementation-chunks.md` to assign work to yourself or an LLM.
- Prefer giving LLMs bounded implementation chunks with explicit acceptance checks.
- Keep unresolved library decisions attached to the phase where they materially affect implementation, not in a generic up-front decision log.
