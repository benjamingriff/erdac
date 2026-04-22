import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket, WebSocketServer } from "ws";
import type { Graph, ProjectConfig, ServerEvent } from "@erdac/core";
import { placeholderGraph } from "./placeholderGraph.js";

export type StartedServer = {
  port: number;
  close: () => Promise<void>;
  notifyGraphUpdated: (graph?: Graph) => void;
};

const config: ProjectConfig = {
  entry: "./fixtures/schemas",
  layout: "auto",
};

export async function startServer(port = 3001): Promise<StartedServer> {
  const httpServer = createServer((req, res) => {
    if (!req.url) {
      res.writeHead(400);
      res.end("Missing URL");
      return;
    }

    if (req.url === "/graph") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(placeholderGraph));
      return;
    }

    if (req.url === "/config") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(config));
      return;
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

  await new Promise<void>((resolve) => {
    httpServer.listen(port, resolve);
  });

  return {
    port: (httpServer.address() as AddressInfo).port,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        wss.close((wsErr) => {
          if (wsErr) {
            reject(wsErr);
            return;
          }

          httpServer.close((httpErr) => {
            if (httpErr) {
              reject(httpErr);
              return;
            }

            resolve();
          });
        });
      });
    },
    notifyGraphUpdated: (graph = placeholderGraph) => {
      broadcast({
        type: "graph:updated",
        graph,
      });
    },
  };
}
