import { startServer } from "./server.js";

const server = await startServer({
  cwd: process.cwd(),
});

console.log(`[server] listening on http://localhost:${server.port}`);
console.log(`[server] graph endpoint http://localhost:${server.port}/graph`);
