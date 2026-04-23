import { useEffect, useRef, useState } from "react";
import type {
  Graph,
  LayoutState,
  Position,
  ProjectConfig,
  RelationshipEdge,
  ServerEvent,
  TableNode,
} from "@erdac/core";
import {
  filterTablesByPatterns,
  tableDisplayName,
} from "@erdac/core";
import "./App.css";

type Viewport = {
  x: number;
  y: number;
  zoom: number;
};

type Theme = "dark" | "light";

const NODE_WIDTH = 340;
const NODE_HEADER_HEIGHT = 72;
const NODE_ROW_HEIGHT = 38;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.8;
const DEFAULT_VIEWPORT: Viewport = { x: 120, y: 80, zoom: 1 };
const THEME_STORAGE_KEY = "erdac-theme";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function App() {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [config, setConfig] = useState<ProjectConfig | null>(null);
  const [layout, setLayout] = useState<LayoutState | null>(null);
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT);
  const [connectionState, setConnectionState] = useState<"connecting" | "connected" | "disconnected">(
    "connecting",
  );
  const [statusMessage, setStatusMessage] = useState("Loading project...");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeView, setActiveView] = useState<string>("all");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [focusTableId, setFocusTableId] = useState<string | null>(null);
  const [isSavingLayout, setIsSavingLayout] = useState(false);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const hasAutoFitted = useRef(false);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef<LayoutState | null>(null);
  const selectedTableIdRef = useRef<string | null>(null);
  const focusTableIdRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const diagnosticsRef = useRef<HTMLDivElement | null>(null);
  const drawerBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    selectedTableIdRef.current = selectedTableId;
  }, [selectedTableId]);

  useEffect(() => {
    focusTableIdRef.current = focusTableId;
  }, [focusTableId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (window.localStorage.getItem(THEME_STORAGE_KEY)) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const handler = (event: MediaQueryListEvent) => {
      setTheme(event.matches ? "light" : "dark");
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (selectedTableId) {
      setRightOpen(true);
    }
  }, [selectedTableId]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (event.key === "Escape") {
        if (leftOpen) {
          setLeftOpen(false);
        } else if (rightOpen) {
          setRightOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [leftOpen, rightOpen]);

  useEffect(() => {
    let cancelled = false;

    const loadSnapshot = async () => {
      try {
        const [graphResponse, configResponse, layoutResponse] = await Promise.all([
          fetch("/graph"),
          fetch("/config"),
          fetch("/layout"),
        ]);

        if (!graphResponse.ok || !configResponse.ok || !layoutResponse.ok) {
          throw new Error("Failed to load ERDAC project state.");
        }

        const [graphData, configData, layoutData] = (await Promise.all([
          graphResponse.json(),
          configResponse.json(),
          layoutResponse.json(),
        ])) as [Graph, ProjectConfig, LayoutState];

        if (cancelled) {
          return;
        }

        setGraph(graphData);
        setConfig(configData);
        setLayout(layoutData);
        setConnectionState("connected");
        setStatusMessage(
          graphData.diagnostics.some((diagnostic) => diagnostic.level === "error")
            ? "Loaded with diagnostics"
            : "Live schema ready",
        );

        if (
          selectedTableIdRef.current &&
          !graphData.tables.some((table) => table.id === selectedTableIdRef.current)
        ) {
          setSelectedTableId(null);
        }

        if (
          focusTableIdRef.current &&
          !graphData.tables.some((table) => table.id === focusTableIdRef.current)
        ) {
          setFocusTableId(null);
        }
      } catch (error) {
        if (!cancelled) {
          setConnectionState("disconnected");
          setStatusMessage(
            error instanceof Error ? error.message : "Failed to load ERDAC project state.",
          );
        }
      }
    };

    const connect = () => {
      setConnectionState("connecting");
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const socket = new WebSocket(`${protocol}://${window.location.host}/ws`);

      socket.addEventListener("open", () => {
        setConnectionState("connected");
      });

      socket.addEventListener("message", (event) => {
        const message = JSON.parse(event.data) as ServerEvent;

        if (message.type === "graph:error") {
          setStatusMessage(message.error);
          return;
        }

        void loadSnapshot();
      });

      socket.addEventListener("close", () => {
        if (!cancelled) {
          setConnectionState("disconnected");
          setStatusMessage("Reconnecting to local ERDAC server...");
          window.setTimeout(connect, 1000);
        }
      });
    };

    void loadSnapshot();
    connect();

    return () => {
      cancelled = true;
    };
  }, []);

  const tables = graph?.tables ?? [];
  const relationships = graph?.relationships ?? [];
  const activePatterns =
    activeView === "all"
      ? []
      : config?.views?.find((view) => view.name === activeView)?.include ?? [];
  const viewFilteredTables = filterTablesByPatterns(tables, activePatterns);
  const searchFilteredTables = searchQuery
    ? viewFilteredTables.filter((table) =>
        tableDisplayName(table).toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : viewFilteredTables;

  const visibleTableIds = new Set(
    (focusTableId
      ? findFocusedTableIds(viewFilteredTables, relationships, focusTableId)
      : searchFilteredTables.map((table) => table.id)
    ).filter((tableId) => {
      if (!searchQuery || focusTableId) {
        return true;
      }

      return searchFilteredTables.some((table) => table.id === tableId);
    }),
  );

  const visibleTables = viewFilteredTables.filter((table) => visibleTableIds.has(table.id));
  const visibleEdges = relationships.filter(
    (edge) => visibleTableIds.has(edge.fromTable) && visibleTableIds.has(edge.toTable),
  );
  const selectedTable = tables.find((table) => table.id === selectedTableId) ?? null;
  const diagnostics = graph?.diagnostics ?? [];
  const hasErrors = diagnostics.some((d) => d.level === "error");

  useEffect(() => {
    if (!layout || visibleTables.length === 0 || hasAutoFitted.current) {
      return;
    }

    setViewport(fitViewportForTables(visibleTables, layout.positions, canvasRef.current));
    hasAutoFitted.current = true;
  }, [layout, visibleTables]);

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const direction = event.deltaY < 0 ? 1.08 : 0.92;
    setViewport((current) => ({
      ...current,
      zoom: clamp(current.zoom * direction, MIN_ZOOM, MAX_ZOOM),
    }));
  };

  const handleCanvasPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) {
      return;
    }

    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const initialViewport = viewport;

    const handleMove = (moveEvent: PointerEvent) => {
      setViewport({
        ...initialViewport,
        x: initialViewport.x + (moveEvent.clientX - startX),
        y: initialViewport.y + (moveEvent.clientY - startY),
      });
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const saveLayout = async (nextLayout: LayoutState) => {
    setLayout(nextLayout);
    layoutRef.current = nextLayout;
    setIsSavingLayout(true);

    try {
      const response = await fetch("/layout", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(nextLayout),
      });

      if (!response.ok) {
        throw new Error("Failed to save layout");
      }

      const savedLayout = (await response.json()) as LayoutState;
      setLayout(savedLayout);
      layoutRef.current = savedLayout;
      setStatusMessage("Layout saved");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Failed to save layout");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleDragStart = (
    event: React.PointerEvent<HTMLButtonElement>,
    tableId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (!layoutRef.current) {
      return;
    }

    const startPosition = layoutRef.current.positions[tableId];

    if (!startPosition) {
      return;
    }

    const startX = event.clientX;
    const startY = event.clientY;

    const handleMove = (moveEvent: PointerEvent) => {
      const deltaX = (moveEvent.clientX - startX) / viewport.zoom;
      const deltaY = (moveEvent.clientY - startY) / viewport.zoom;
      const nextLayout: LayoutState = {
        positions: {
          ...layoutRef.current?.positions,
          [tableId]: {
            x: startPosition.x + deltaX,
            y: startPosition.y + deltaY,
          },
        },
        pinned: Array.from(
          new Set([...(layoutRef.current?.pinned ?? []), tableId]),
        ),
      };

      setLayout(nextLayout);
      layoutRef.current = nextLayout;
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);

      if (layoutRef.current) {
        void saveLayout(layoutRef.current);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const resetLayout = async () => {
    hasAutoFitted.current = false;
    await saveLayout({
      positions: {},
      pinned: [],
    });
  };

  const exportSvg = () => {
    if (!layout || visibleTables.length === 0) {
      return;
    }

    const svg = buildSvgExport(visibleTables, visibleEdges, layout.positions);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `erdac-${activeView === "all" ? "full" : activeView}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleTheme = () => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  };

  const fitView = () => {
    setViewport(
      fitViewportForTables(visibleTables, layout?.positions ?? {}, canvasRef.current),
    );
  };

  const zoomBy = (factor: number) => {
    setViewport((current) => ({
      ...current,
      zoom: clamp(current.zoom * factor, MIN_ZOOM, MAX_ZOOM),
    }));
  };

  const openDiagnostics = () => {
    setLeftOpen(true);
    requestAnimationFrame(() => {
      diagnosticsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">ERDAC</span>
          <span className="brand-title hide-tablet">Schema Relation Explorer</span>
        </div>

        <button
          type="button"
          className={`icon-btn ${leftOpen ? "is-active" : ""}`}
          onClick={() => setLeftOpen((value) => !value)}
          aria-label="Toggle tables panel"
          title="Tables (toggles left panel)"
        >
          <IconLayers />
          <span className="hide-mobile">Tables</span>
          {visibleTables.length > 0 && (
            <span className="badge">{visibleTables.length}</span>
          )}
        </button>

        <span className="topbar-divider hide-mobile" />

        <span className="topbar-select hide-tablet">
          <span className="topbar-select-label">View</span>
          <select
            value={activeView}
            onChange={(event) => {
              setActiveView(event.target.value);
              setFocusTableId(null);
              hasAutoFitted.current = false;
            }}
          >
            <option value="all">All tables</option>
            {(config?.views ?? []).map((view) => (
              <option key={view.name} value={view.name}>
                {view.name}
              </option>
            ))}
          </select>
        </span>

        <label className="topbar-search">
          <IconSearch />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search tables… users, mart_*"
            spellCheck={false}
          />
          <span className="kbd hide-mobile">⌘K</span>
        </label>

        <span className="topbar-spacer" />

        <span
          className={`status-pill status-${connectionState} hide-tablet`}
          title={statusMessage}
        >
          <span className="status-dot" />
          <span className="status-text">{statusMessage}</span>
        </span>

        {diagnostics.length > 0 && (
          <button
            type="button"
            className="icon-btn"
            onClick={openDiagnostics}
            aria-label="Open diagnostics"
            title="Diagnostics"
          >
            <IconAlert />
            <span className={`badge ${hasErrors ? "is-bad" : "is-warn"}`}>
              {diagnostics.length}
            </span>
          </button>
        )}

        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? <IconSun /> : <IconMoon />}
        </button>
      </header>

      <div className="stage">
        <div
          ref={canvasRef}
          className="canvas"
          onWheel={handleWheel}
          onPointerDown={handleCanvasPan}
        >
          {visibleTables.length === 0 ? (
            <div className="empty-state">
              <h2>No tables in the current view</h2>
              <p>
                Check your filters, focus mode, or parser diagnostics for the local
                project.
              </p>
            </div>
          ) : (
            <div
              className="scene"
              style={{
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              }}
            >
              <svg className="edge-layer">
                {visibleEdges.map((edge) => {
                  const path = buildEdgePath(edge, layout?.positions ?? {});

                  if (!path) {
                    return null;
                  }

                  return (
                    <g key={edge.id}>
                      <path d={path.d} className="edge-path" />
                      <path d={path.d} className="edge-hit" />
                      <text x={path.label.x} y={path.label.y} className="edge-label">
                        {edge.label ?? edge.fromColumns?.join(", ")}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {visibleTables.map((table) => {
                const position = layout?.positions[table.id] ?? { x: 0, y: 0 };

                return (
                  <article
                    key={table.id}
                    className={`table-card ${table.id === selectedTableId ? "is-selected" : ""}`}
                    style={{
                      transform: `translate(${position.x}px, ${position.y}px)`,
                    }}
                    onClick={() => setSelectedTableId(table.id)}
                  >
                    <div className={`table-accent accent-${accentIndex(table.id)}`} />
                    <button
                      type="button"
                      className="drag-handle"
                      aria-label="Drag table"
                      onPointerDown={(event) => handleDragStart(event, table.id)}
                      onClick={(event) => event.stopPropagation()}
                    />
                    <header>
                      <p>{table.schema ? `${table.schema}.db.schema` : "local.db.schema"}</p>
                      <h2>{table.name}</h2>
                    </header>
                    <ul>
                      {table.columns.map((column) => (
                        <li key={column.name}>
                          <span className="column-marker" />
                          <div>
                            <strong>{column.name}</strong>
                            <small>{column.type}</small>
                          </div>
                          <span className="column-meta">
                            {column.primaryKey ? "PK" : column.nullable ? "NULL" : "REQ"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <aside
          className="drawer drawer-left"
          data-open={leftOpen}
          aria-hidden={!leftOpen}
        >
          <div className="drawer-head">
            <h2>Workspace</h2>
            <button
              type="button"
              className="drawer-close"
              onClick={() => setLeftOpen(false)}
              aria-label="Close panel"
            >
              <IconClose />
            </button>
          </div>
          <div className="drawer-body" ref={drawerBodyRef}>
            <div className="panel">
              <div className="panel-head">
                <h3>Tables</h3>
                <span className="count">{visibleTables.length} visible</span>
              </div>
              {visibleTables.length === 0 ? (
                <p className="subtle">No tables match the current filters.</p>
              ) : (
                <ul className="table-list">
                  {visibleTables.map((table) => (
                    <li key={table.id}>
                      <button
                        type="button"
                        className={table.id === selectedTableId ? "is-active" : ""}
                        onClick={() => setSelectedTableId(table.id)}
                      >
                        {tableDisplayName(table)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="panel" ref={diagnosticsRef}>
              <div className="panel-head">
                <h3>Diagnostics</h3>
                {diagnostics.length > 0 && (
                  <span className="count">{diagnostics.length}</span>
                )}
              </div>
              {diagnostics.length === 0 ? (
                <p className="subtle">No parser or config diagnostics.</p>
              ) : (
                <ul className="diagnostic-list">
                  {diagnostics.map((diagnostic, index) => (
                    <li
                      key={`${diagnostic.message}-${index}`}
                      data-level={diagnostic.level}
                    >
                      <strong>{diagnostic.level}</strong>
                      <span>{diagnostic.message}</span>
                      {diagnostic.file ? <em>{diagnostic.file}</em> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="panel">
              <div className="panel-head">
                <h3>Project</h3>
              </div>
              <ul className="meta-list">
                <li>
                  <span>Layout</span>
                  <strong>{isSavingLayout ? "Saving…" : "Ready"}</strong>
                </li>
                <li>
                  <span>Tables</span>
                  <strong>{tables.length}</strong>
                </li>
                <li>
                  <span>Relationships</span>
                  <strong>{relationships.length}</strong>
                </li>
              </ul>
              <p className="subtle" style={{ marginTop: 8 }}>
                Layout persists in <code>.erdac/layout.json</code>.
              </p>
            </div>
          </div>
        </aside>

        <aside
          className="drawer drawer-right"
          data-open={rightOpen}
          aria-hidden={!rightOpen}
        >
          <div className="drawer-head">
            <h2>Inspector</h2>
            <button
              type="button"
              className="drawer-close"
              onClick={() => setRightOpen(false)}
              aria-label="Close inspector"
            >
              <IconClose />
            </button>
          </div>
          <div className="drawer-body">
            {!selectedTable ? (
              <p className="subtle">
                Select a table on the canvas to inspect its columns and relationships.
              </p>
            ) : (
              <div className="panel">
                <div className="detail-header">
                  <div>
                    <p>{selectedTable.schema ?? "default schema"}</p>
                    <h3>{tableDisplayName(selectedTable)}</h3>
                  </div>
                  <div className="detail-actions">
                    <button
                      type="button"
                      onClick={() =>
                        setFocusTableId((current) =>
                          current === selectedTable.id ? null : selectedTable.id,
                        )
                      }
                    >
                      {focusTableId === selectedTable.id ? "Clear focus" : "Focus"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setViewport(
                          fitViewportForTables(
                            [selectedTable],
                            layout?.positions ?? {},
                            canvasRef.current,
                          ),
                        )
                      }
                    >
                      Reveal
                    </button>
                  </div>
                </div>

                <div className="panel-head">
                  <h3>Columns</h3>
                  <span className="count">{selectedTable.columns.length}</span>
                </div>
                <ul className="detail-list">
                  {selectedTable.columns.map((column) => (
                    <li key={column.name}>
                      <strong>{column.name}</strong>
                      <span>{column.type}</span>
                    </li>
                  ))}
                </ul>

                <div className="relation-summary">
                  <div className="panel-head">
                    <h3>Relationships</h3>
                    <span className="count">
                      {
                        relationships.filter(
                          (edge) =>
                            edge.fromTable === selectedTable.id ||
                            edge.toTable === selectedTable.id,
                        ).length
                      }
                    </span>
                  </div>
                  <ul className="detail-list">
                    {relationships
                      .filter(
                        (edge) =>
                          edge.fromTable === selectedTable.id ||
                          edge.toTable === selectedTable.id,
                      )
                      .map((edge) => (
                        <li key={edge.id}>
                          <strong>
                            {edge.fromTable === selectedTable.id
                              ? edge.toTable
                              : edge.fromTable}
                          </strong>
                          <span>{edge.label ?? edge.fromColumns?.join(", ")}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </aside>

        <div className="floating floating-zoom" aria-label="Zoom controls">
          <button
            type="button"
            onClick={() => zoomBy(1.15)}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <IconPlus />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1 / 1.15)}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <IconMinus />
          </button>
          <div className="divider" />
          <button
            type="button"
            onClick={fitView}
            aria-label="Fit to view"
            title="Fit to view"
          >
            <IconFit />
          </button>
          <div className="zoom-readout">{Math.round(viewport.zoom * 100)}%</div>
        </div>

        <div className="floating floating-actions" aria-label="Diagram actions">
          <button type="button" onClick={() => setViewport(DEFAULT_VIEWPORT)}>
            Reset view
          </button>
          <button type="button" onClick={() => void resetLayout()}>
            Reset layout
          </button>
          <div className="divider" />
          <button type="button" onClick={exportSvg}>
            <IconDownload />
            <span>Export SVG</span>
          </button>
        </div>
      </div>
    </main>
  );
}

/* ============================================================
   ICONS
   ============================================================ */
function IconSearch() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L13.5 13.5" strokeLinecap="round" />
    </svg>
  );
}

function IconLayers() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M8 1.5L14 4.5L8 7.5L2 4.5L8 1.5Z" />
      <path d="M2 8L8 11L14 8" />
      <path d="M2 11.5L8 14.5L14 11.5" />
    </svg>
  );
}

function IconAlert() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M8 2L14.5 13.5H1.5L8 2Z" strokeLinejoin="round" />
      <path d="M8 6.5V9.5" />
      <circle cx="8" cy="11.5" r="0.5" fill="currentColor" />
    </svg>
  );
}

function IconSun() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5V3M8 13V14.5M14.5 8H13M3 8H1.5M12.6 3.4L11.5 4.5M4.5 11.5L3.4 12.6M12.6 12.6L11.5 11.5M4.5 4.5L3.4 3.4" />
    </svg>
  );
}

function IconMoon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M13.5 9.5C12.7 11.6 10.6 13 8.3 13C5.4 13 3 10.6 3 7.7C3 5.4 4.4 3.3 6.5 2.5C6.2 3.3 6 4.1 6 5C6 8 8.5 10.5 11.5 10.5C12.4 10.5 13.2 10.3 14 10C13.9 9.8 13.7 9.6 13.5 9.5Z" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M8 3V13M3 8H13" />
    </svg>
  );
}

function IconMinus() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M3 8H13" />
    </svg>
  );
}

function IconFit() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 5V2H5M11 2H14V5M14 11V14H11M5 14H2V11" />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2V10M4.5 7L8 10.5L11.5 7M2.5 13.5H13.5" />
    </svg>
  );
}

/* ============================================================
   HELPERS
   ============================================================ */
function findFocusedTableIds(
  tables: TableNode[],
  relationships: RelationshipEdge[],
  focusTableId: string,
): string[] {
  const tableIds = new Set<string>([focusTableId]);

  for (const edge of relationships) {
    if (edge.fromTable === focusTableId) {
      tableIds.add(edge.toTable);
    }

    if (edge.toTable === focusTableId) {
      tableIds.add(edge.fromTable);
    }
  }

  return tables.filter((table) => tableIds.has(table.id)).map((table) => table.id);
}

function fitViewportForTables(
  tables: TableNode[],
  positions: Record<string, Position>,
  container: HTMLDivElement | null,
): Viewport {
  if (!container || tables.length === 0) {
    return DEFAULT_VIEWPORT;
  }

  const bounds = calculateBounds(tables, positions);
  const padding = 120;
  const availableWidth = Math.max(container.clientWidth - padding * 2, 100);
  const availableHeight = Math.max(container.clientHeight - padding * 2, 100);
  const width = Math.max(bounds.width, 1);
  const height = Math.max(bounds.height, 1);
  const zoom = clamp(
    Math.min(availableWidth / width, availableHeight / height, 1.1),
    MIN_ZOOM,
    MAX_ZOOM,
  );

  return {
    zoom,
    x: padding - bounds.minX * zoom + (availableWidth - width * zoom) / 2,
    y: padding - bounds.minY * zoom + (availableHeight - height * zoom) / 2,
  };
}

function calculateBounds(
  tables: TableNode[],
  positions: Record<string, Position>,
): {
  minX: number;
  minY: number;
  width: number;
  height: number;
} {
  const boxes = tables.map((table) => {
    const position = positions[table.id] ?? { x: 0, y: 0 };
    return {
      minX: position.x,
      minY: position.y,
      maxX: position.x + NODE_WIDTH,
      maxY: position.y + NODE_HEADER_HEIGHT + table.columns.length * NODE_ROW_HEIGHT,
    };
  });
  const minX = Math.min(...boxes.map((box) => box.minX));
  const minY = Math.min(...boxes.map((box) => box.minY));
  const maxX = Math.max(...boxes.map((box) => box.maxX));
  const maxY = Math.max(...boxes.map((box) => box.maxY));

  return {
    minX,
    minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function buildEdgePath(
  edge: RelationshipEdge,
  positions: Record<string, Position>,
):
  | {
      d: string;
      label: Position;
    }
  | null {
  const from = positions[edge.fromTable];
  const to = positions[edge.toTable];

  if (!from || !to) {
    return null;
  }

  const startX = from.x + NODE_WIDTH;
  const startY = from.y + NODE_HEADER_HEIGHT + 24;
  const endX = to.x;
  const endY = to.y + NODE_HEADER_HEIGHT + 24;
  const midX = startX + (endX - startX) / 2;
  const d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;

  return {
    d,
    label: {
      x: midX,
      y: startY + (endY - startY) / 2 - 10,
    },
  };
}

function readToken(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = styles.getPropertyValue(name).trim();
  return value || fallback;
}

function buildSvgExport(
  tables: TableNode[],
  relationships: RelationshipEdge[],
  positions: Record<string, Position>,
): string {
  const styles = getComputedStyle(document.documentElement);
  const tokens = {
    bg: readToken(styles, "--bg", "#0b0d13"),
    edge: readToken(styles, "--edge", "#8d95da"),
    edgeLabel: readToken(styles, "--edge-label", "#dbe2ff"),
    cardBg: readToken(styles, "--bg-elev-2", "#161922"),
    cardBorder: readToken(styles, "--border-card", "#262d42"),
    rowBg: readToken(styles, "--bg-row", "#111833"),
    rowBorder: readToken(styles, "--border-row", "#2c344e"),
    columnMarker: readToken(styles, "--column-marker", "#b9c0d6"),
    ink: readToken(styles, "--ink", "#f4f6ff"),
    inkDim: readToken(styles, "--ink-dim", "#8f96b4"),
    gridDot: readToken(styles, "--grid-dot", "rgba(130,138,172,0.18)"),
  };

  const bounds = calculateBounds(tables, positions);
  const width = bounds.width + 200;
  const height = bounds.height + 200;
  const offsetX = 100 - bounds.minX;
  const offsetY = 100 - bounds.minY;
  const edges = relationships
    .map((edge) => {
      const from = positions[edge.fromTable];
      const to = positions[edge.toTable];

      if (!from || !to) {
        return "";
      }

      const startX = from.x + NODE_WIDTH + offsetX;
      const startY = from.y + NODE_HEADER_HEIGHT + offsetY + 24;
      const endX = to.x + offsetX;
      const endY = to.y + NODE_HEADER_HEIGHT + offsetY + 24;
      const midX = startX + (endX - startX) / 2;
      return `<path d="M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}" stroke="${tokens.edge}" stroke-width="2" fill="none" />
<text x="${midX}" y="${startY + (endY - startY) / 2 - 10}" fill="${tokens.edgeLabel}" font-size="13" font-family="IBM Plex Mono, monospace" text-anchor="middle">${escapeXml(
        edge.label ?? edge.fromColumns?.join(", ") ?? "",
      )}</text>`;
    })
    .join("\n");

  const tableMarkup = tables
    .map((table) => {
      const position = positions[table.id] ?? { x: 0, y: 0 };
      const x = position.x + offsetX;
      const y = position.y + offsetY;
      const cardHeight = NODE_HEADER_HEIGHT + table.columns.length * NODE_ROW_HEIGHT;
      const rows = table.columns
        .map(
          (column, index) =>
            `<g transform="translate(${x}, ${y + NODE_HEADER_HEIGHT + index * NODE_ROW_HEIGHT})">
  <rect width="${NODE_WIDTH}" height="${NODE_ROW_HEIGHT}" fill="${tokens.cardBg}" stroke="${tokens.rowBorder}" stroke-width="0.5" />
  <circle cx="22" cy="${NODE_ROW_HEIGHT / 2}" r="3.5" fill="${tokens.columnMarker}" />
  <text x="36" y="${NODE_ROW_HEIGHT / 2 + 4}" fill="${tokens.ink}" font-size="13" font-family="IBM Plex Mono, monospace">${escapeXml(column.name)}</text>
  <text x="${NODE_WIDTH - 18}" y="${NODE_ROW_HEIGHT / 2 + 4}" fill="${tokens.inkDim}" font-size="11" font-family="IBM Plex Mono, monospace" text-anchor="end">${escapeXml(column.type)}</text>
</g>`,
        )
        .join("\n");

      return `<g transform="translate(${x}, ${y})">
  <rect width="${NODE_WIDTH}" height="${cardHeight}" rx="12" fill="${tokens.cardBg}" stroke="${tokens.cardBorder}" />
  <rect width="${NODE_WIDTH}" height="4" fill="${accentColor(table.id)}" />
  <text x="18" y="32" fill="${tokens.inkDim}" font-size="10" font-family="IBM Plex Mono, monospace" letter-spacing="1">${escapeXml(
    (table.schema ? `${table.schema}.db.schema` : "local.db.schema").toUpperCase(),
  )}</text>
  <text x="18" y="58" fill="${tokens.ink}" font-size="20" font-weight="600" letter-spacing="-0.2">${escapeXml(
    table.name,
  )}</text>
  ${rows}
</g>`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="${tokens.gridDot}" />
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="${tokens.bg}" />
  <rect width="100%" height="100%" fill="url(#grid)" />
  ${edges}
  ${tableMarkup}
</svg>`;
}

function accentIndex(value: string): number {
  return value
    .split("")
    .reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5;
}

function accentColor(value: string): string {
  const colors = [
    "#4d78ff",
    "#dfa51d",
    "#22c8b8",
    "#b257ff",
    "#f07184",
  ] as const;
  return colors[accentIndex(value)] ?? "#4d78ff";
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export default App;
