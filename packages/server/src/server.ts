import { promises as fs } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { watch } from "node:fs";
import { WebSocket, WebSocketServer } from "ws";
import type { Graph, LayoutState, ProjectConfig, ServerEvent } from "@erdac/core";
import { createMergedLayout, writeLayout } from "./layout.js";
import { loadProjectSnapshot } from "./project.js";

type StartServerOptions = {
  cwd?: string;
  port?: number;
  staticDir?: string | null;
};

type State = {
  config: ProjectConfig;
  graph: Graph;
  layout: LayoutState;
  layoutPath: string;
  projectRoot: string;
};

export type StartedServer = {
  port: number;
  close: () => Promise<void>;
  notifyGraphUpdated: (graph?: Graph) => void;
};

const JSON_HEADERS = { "Content-Type": "application/json" };

export async function startServer(
  options: StartServerOptions = {},
): Promise<StartedServer> {
  const port = options.port ?? 3001;
  const workingDirectory = path.resolve(options.cwd ?? process.cwd());
  const staticDir = options.staticDir ? path.resolve(options.staticDir) : null;
  let state = await loadProjectSnapshot(workingDirectory);

  const httpServer = createServer(async (req, res) => {
    if (!req.url) {
      res.writeHead(400);
      res.end("Missing URL");
      return;
    }

    const url = new URL(req.url, "http://localhost");

    if (req.method === "GET" && url.pathname === "/graph") {
      res.writeHead(200, JSON_HEADERS);
      res.end(JSON.stringify(state.graph));
      return;
    }

    if (req.method === "GET" && url.pathname === "/config") {
      res.writeHead(200, JSON_HEADERS);
      res.end(JSON.stringify(state.config));
      return;
    }

    if (req.method === "GET" && url.pathname === "/layout") {
      res.writeHead(200, JSON_HEADERS);
      res.end(JSON.stringify(state.layout));
      return;
    }

    if (req.method === "PUT" && url.pathname === "/layout") {
      try {
        const body = await readJsonBody(req);
        const savedLayout = await writeLayout(
          state.layoutPath,
          state.graph,
          body as LayoutState,
        );
        state.layout = createMergedLayout(state.graph, savedLayout);
        res.writeHead(200, JSON_HEADERS);
        res.end(JSON.stringify(state.layout));
      } catch (error) {
        res.writeHead(400, JSON_HEADERS);
        res.end(
          JSON.stringify({
            error: error instanceof Error ? error.message : "Invalid layout",
          }),
        );
      }
      return;
    }

    if (staticDir) {
      const served = await tryServeStaticAsset(staticDir, url.pathname, res);

      if (served) {
        return;
      }
    }

    res.writeHead(404);
    res.end("Not found");
  });

  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  const broadcast = (event: ServerEvent) => {
    const message = JSON.stringify(event);

    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  const reloadSnapshot = async () => {
    const nextState = await loadProjectSnapshot(workingDirectory);
    state = nextState;
    broadcast({ type: "config:updated", config: state.config });
    broadcast({ type: "graph:updated", graph: state.graph });
  };

  let reloadTimer: NodeJS.Timeout | null = null;
  const watcher = watch(
    workingDirectory,
    { recursive: true },
    (_eventType, fileName) => {
      const normalized = typeof fileName === "string" ? fileName : "";

      if (
        normalized &&
        !normalized.endsWith(".sql") &&
        !normalized.endsWith(".yaml") &&
        !normalized.endsWith(".yml") &&
        normalized !== ".erdac/layout.json"
      ) {
        return;
      }

      if (reloadTimer) {
        clearTimeout(reloadTimer);
      }

      reloadTimer = setTimeout(() => {
        void reloadSnapshot().catch((error) => {
          broadcast({
            type: "graph:error",
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }, 120);
    },
  );

  await new Promise<void>((resolve) => {
    httpServer.listen(port, resolve);
  });

  return {
    port: (httpServer.address() as AddressInfo).port,
    close: async () => {
      watcher.close();

      if (reloadTimer) {
        clearTimeout(reloadTimer);
      }

      await new Promise<void>((resolve, reject) => {
        wss.close((wsError) => {
          if (wsError) {
            reject(wsError);
            return;
          }

          httpServer.close((httpError) => {
            if (httpError) {
              reject(httpError);
              return;
            }

            resolve();
          });
        });
      });
    },
    notifyGraphUpdated: (graph = state.graph) => {
      broadcast({
        type: "graph:updated",
        graph,
      });
    },
  };
}

async function readJsonBody(
  request: IncomingMessage,
): Promise<unknown> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function tryServeStaticAsset(
  staticDir: string,
  pathname: string,
  response: ServerResponse<IncomingMessage>,
): Promise<boolean> {
  const assetPath =
    pathname === "/"
      ? path.join(staticDir, "index.html")
      : path.join(staticDir, pathname.replace(/^\//, ""));

  const normalizedPath = path.normalize(assetPath);

  if (!normalizedPath.startsWith(path.normalize(staticDir))) {
    response.writeHead(403);
    response.end("Forbidden");
    return true;
  }

  try {
    const stats = await fs.stat(normalizedPath);
    const filePath = stats.isDirectory()
      ? path.join(normalizedPath, "index.html")
      : normalizedPath;
    const file = await fs.readFile(filePath);

    response.writeHead(200, {
      "Content-Type": getContentType(filePath),
    });
    response.end(file);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code === "ENOENT") {
      if (pathname.startsWith("/assets/")) {
        return false;
      }

      const indexPath = path.join(staticDir, "index.html");
      const file = await fs.readFile(indexPath);
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(file);
      return true;
    }

    response.writeHead(500);
    response.end("Failed to serve static assets");
    return true;
  }
}

function getContentType(filePath: string): string {
  if (filePath.endsWith(".html")) {
    return "text/html; charset=utf-8";
  }

  if (filePath.endsWith(".css")) {
    return "text/css; charset=utf-8";
  }

  if (filePath.endsWith(".js")) {
    return "application/javascript; charset=utf-8";
  }

  if (filePath.endsWith(".svg")) {
    return "image/svg+xml";
  }

  if (filePath.endsWith(".json")) {
    return "application/json; charset=utf-8";
  }

  return "application/octet-stream";
}
