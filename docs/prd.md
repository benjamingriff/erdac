# Local-First SQL Schema Dev Server

**Product Requirements Document (PRD)**

---

## 1. Overview

This project is a **local-first, code-driven schema visualization tool for data engineers** that watches SQL/DDL files in a repository and serves a live ERD in the browser.

The core idea:

> **Your schema lives in your repo. Your ERD is a real-time projection of those files.**

The product behaves more like a development server than a traditional diagramming app:

> **Install a package, point it at a schema directory, run a local server, and watch the diagram update as files change.**

It provides a **hot-reloading visual canvas**, similar to modern frontend tooling, where changes to local files instantly update a diagram in the browser without uploads or manual imports.

---

## 2. Problem Statement

Analytics and data engineers frequently:

* Design schemas in SQL or DDL
* Keep schema work in Git-managed repositories
* Iterate quickly with editors, terminals, and coding agents
* Need to understand relationships before a database or dbt project is fully realized

However, current tools:

* Are **detached from local files** (manual diagramming or one-time import)
* Assume a **live database connection** instead of a repo-first workflow
* Require **copy/paste or uploads**
* Lack a **fast local feedback loop**
* Are not designed for **agent-assisted schema iteration**

This creates friction in:

* Designing schemas before implementation is complete
* Reviewing changes during local development
* Communicating structure without stale diagrams
* Using coding agents to evolve schemas safely and visibly

---

## 3. Vision

Create a **developer-first schema dev tool** that feels like:

* A local dev server for SQL schemas
* A visual layer over version-controlled files
* A fast feedback loop for schema design
* A natural companion to editor- and agent-driven workflows

---

## 4. Core Principles

### 4.1 Code is the Source of Truth

* All structure is defined in files (SQL/DDL or equivalent)
* No manual diagram editing for schema logic

### 4.2 Local-First

* Runs entirely on local filesystem
* No uploads, no SaaS dependency
* Works offline

### 4.3 Instant Feedback Loop

* File change -> diagram updates immediately
* No manual refresh/import

### 4.4 Separation of Concerns

* **Structure** -> defined in code
* **Layout** -> optionally defined or overridden visually

### 4.5 Extensibility

* Designed to grow into adjacent workflows over time
* Future integrations (e.g. dbt artifacts) are additive, not MVP requirements

---

## 5. Target Users

**Primary**

* Analytics Engineers
* Data Engineers designing warehouse schemas in Git

**Secondary**

* Platform Engineers
* Technical Architects

**Workflow Fit**

* AI-assisted development workflows where coding agents edit local schema files

---

## 6. Key Use Cases

### 6.1 Local Schema Design Loop

* Define relational schemas via SQL/DDL
* See relationships update instantly in the browser

### 6.2 Agent-Assisted Iteration

* Let an LLM or coding agent modify schema files
* Verify changes visually without leaving the local workflow

### 6.3 Design Review

* Use a local URL during design discussions
* Review changes quickly before committing or opening a PR

### 6.4 Documentation Sync

* Generate diagrams from the same files used for implementation
* Avoid stale screenshots and manually maintained diagrams

---

## 7. Core Features (MVP)

### 7.1 File-Based Schema Parsing

* Parse SQL/DDL files
* Extract:

  * Tables
  * Columns
  * Keys
  * Relationships

### 7.2 Live Dev Server

* `npm run dev`-style workflow
* Local server hosts diagram UI
* Watches filesystem for changes

### 7.3 Real-Time Updates

* File watcher detects changes
* Backend pushes updates via WebSockets
* Frontend re-renders instantly

### 7.4 Canvas-Based UI

* Interactive diagram canvas
* Zoom, pan, navigate
* Clean, modern layout

### 7.5 Auto Layout Engine

* Graph-based layout
* Sensible defaults for schema visualization
* Pluggable layout strategies over time

### 7.6 Manual Position Overrides

* Drag-and-drop nodes
* Persist layout separately (e.g. `.layout.json`)
* Reset to auto-layout option

### 7.7 Relationship Rendering

* Visual edges between entities
* Directional arrows
* Optional labeling

### 7.8 Search, Filter, and Focus

* Search tables by name
* Filter the graph to a subset of entities
* Focus on a table and its immediate neighbors

### 7.9 Export and Saved Views

* Export diagram as image or SVG
* Save named views for common subsets of the schema

### 7.10 Project Configuration

Example:

```yaml
# diagram.config.yaml
entry: ./schemas
layout: auto
views:
  - name: core
    include: ["users", "orders"]
  - name: analytics
    include: ["fact_*", "dim_*"]
```

---

## 8. Technical Architecture

### 8.1 Stack Overview

**Frontend**

* React
* TypeScript
* Vite (dev server + HMR-like DX)

**Backend**

* Node.js
* Lightweight server (native HTTP or minimal framework)
* WebSocket server for live updates

### 8.2 Backend Responsibilities

* Watch filesystem (schemas + config)
* Parse SQL/DDL into structured graph
* Maintain in-memory representation
* Broadcast updates via WebSockets
* Serve API endpoints:

  * `/graph`
  * `/layout`
  * `/config`

### 8.3 Frontend Responsibilities

* Render graph (nodes + edges)
* Handle layout (auto + manual)
* Manage UI interactions
* Persist layout overrides
* React to WebSocket updates

### 8.4 Diagram Engine

Likely built using:

* SVG or Canvas rendering
* Graph layout libraries

Conceptual model:

```ts
type Graph = {
  nodes: Table[]
  edges: Relationship[]
}
```

### 8.5 Dev Experience

```bash
npx erdac init
npx erdac dev
```

Then:

* Open `localhost:xxxx`
* Edit SQL files
* Watch diagram update live
* Use `erdac dev` as the primary local watch-mode command
* Keep the CLI verb-based rather than `run dev`-style

---

## 9. Distribution Strategy

### Primary

* **npm package** with CLI entrypoints
* Primary install/use path:

```bash
npx erdac init
npx erdac dev
```

* Optional global install:

```bash
npm install -g erdac
erdac init
erdac dev
```

### Secondary

* Standalone binary later if installation friction matters
* Editor integration later, but not required for MVP

---

## 10. Comparison to Existing Tools

### SQL Diagram Generators (e.g. sqldiagram)

* Local and file-based
* Typically generate static output
* Do not provide a persistent hot-reloading browser canvas

### Online or Editor-Based Diagram Tools

* Often require paste/import workflows or a custom DSL
* Can be strong for diagram editing
* Are weaker for repo-native SQL/DDL watching

### IDE / Database Tools

* Useful for reverse-engineering existing databases
* Often assume a live database connection
* Less suited to pre-implementation schema planning in a repo

### Transformation and Documentation Tools

* Strong for lineage and cataloging after models exist
* Not designed around a local SQL file watcher and live ERD loop

---

## 11. What Makes This Different

* Installable package with a local dev-server workflow
* Local filesystem watcher over repo files
* SQL/DDL as the source of truth
* Browser-based ERD canvas with hot reload
* Layout persisted separately from schema logic
* Works naturally with coding agents editing files on disk

---

## 12. Future Scope (Post-MVP)

### dbt and Lineage

* Parse `manifest.json`
* Visualize dbt lineage
* Overlay planned vs actual models
* Generate diagrams from compiled dbt output

### Modeling Semantics

* Dimensional-model-aware views
* Data Vault-aware conventions and styling
* Richer annotations beyond plain DDL structure

### Agent and Documentation Workflows

* Export structured graph context for LLMs
* Richer docs-site embedding
* PR review integrations

---

## 13. Design Considerations

### 13.1 Schema Definition Format

Options considered:

* SQL/DDL (chosen)
* Custom DSL (rejected for MVP complexity)
* YAML-based schema metadata (possible future companion layer)

### 13.2 Rendering Engine

Options:

* Build from scratch (preferred)
* Fork existing tools (rejected due to complexity)
* Use inspiration from node-based UIs without becoming a generic diagram editor

### 13.3 Backend Language

Options considered:

* Go -> great binaries, but split stack
* Python -> familiar, but weaker frontend integration
* **TypeScript (chosen)** -> unified stack

### 13.4 Framework Choices

* Avoid heavy frameworks (e.g. full SSR stacks)
* Prefer minimal + composable tools

### 13.5 Explicit Non-Goals (MVP)

* Not a generic visual diagram editor
* Not a live database introspection product first
* Not a dbt replacement
* Not multi-user collaboration software
* Not full SQL lineage inference across arbitrary transformations
* Not pattern-aware modeling for every paradigm in v1

---

## 14. Risks & Challenges

* SQL parsing complexity across dialects
* Relationship inference may be incomplete when constraints are missing
* Layout quality is a hard problem
* Balancing auto layout with manual overrides
* Avoiding over-engineering beyond the dev-server workflow
* Designing a config system that stays simple

---

## 15. MVP Scope Summary

**Included**

* SQL -> graph parsing
* Live dev server
* Interactive canvas
* Auto + manual layout
* Relationships
* Search/filter/focus
* Export and saved views

**Excluded**

* dbt integration
* SQL lineage inference
* Data Vault-specific semantics
* Multi-user collaboration
* Cloud hosting platform
* Advanced DSL

---

## 16. Why This Matters

This tool sits at the intersection of:

* Data engineering
* Developer tooling
* Visual reasoning
* AI-assisted local workflows

It turns:

> "a bunch of SQL files"
> into
> "a live local ERD you can iterate on while coding"

---

## 17. Closing Thought

This is not trying to replace every modeling or lineage product.

It is a **small, sharp development tool for watching schema code turn into a live ERD**.
