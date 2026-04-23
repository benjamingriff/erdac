# ERDAC

ERDAC is a local-first schema relation explorer for SQL files. It watches a configured schema directory, parses a Postgres-first subset of `CREATE TABLE` DDL, and renders a live ERD with saved layout overrides.

## What Works

- `diagram.config.yaml` discovery from the current directory or a parent directory
- SQL file discovery from `entry`
- Postgres-first parsing for tables, columns, primary keys, and foreign keys
- Live rebuilds on local file changes
- Search, named views, focus mode, pan, zoom, fit-to-view, and SVG export
- Layout persistence to `.erdac/layout.json`
- `erdac init` and `erdac dev`

## Run From This Repo

Requirements:

- Node.js 20+
- npm

Commands:

```bash
npm install
npm run dev
```

That builds the workspace, copies the frontend into the CLI runtime, starts ERDAC, and serves the app on `http://localhost:3001`.

The repo includes a sample project config at [diagram.config.yaml](/Users/benjamingriffiths/repos/erdac/diagram.config.yaml:1) and SQL fixtures under [fixtures/schema](/Users/benjamingriffiths/repos/erdac/fixtures/schema).

## Run The Source UI Against Vite

If you want the frontend on the Vite dev server while still using the built local backend:

```bash
npm install
npm run dev:source
```

Then open `http://localhost:5173`.

## Start A New Project

From any empty directory:

```bash
node /absolute/path/to/erdac/packages/cli/dist/index.js init
node /absolute/path/to/erdac/packages/cli/dist/index.js dev
```

Inside a packaged install or future published package, the equivalent commands are:

```bash
erdac init
erdac dev
```

## Project Files

- `diagram.config.yaml`: project entry path and named views
- `.erdac/layout.json`: saved node positions
- `schema/*.sql` or another configured SQL directory: source of truth for structure
