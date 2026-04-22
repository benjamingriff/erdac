import { startServer } from "@erdac/server";

const command = process.argv[2];

if (command !== "dev") {
  console.error("Usage: erdac dev");
  process.exit(1);
}

const server = await startServer();

console.log(`[erdac] backend running at http://localhost:${server.port}`);
console.log("[erdac] start the frontend with: npm run dev -w @erdac/web");
console.log("[erdac] or from the repo root use: npm run dev");

setInterval(() => {
  server.notifyGraphUpdated();
}, 15000);
