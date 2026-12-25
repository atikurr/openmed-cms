import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";

import next from "next";

assert(process.connected && process.env.OPENMED_DISPOSABLE_UI === "1");
assert.equal(process.env.NODE_ENV, "development");
const app = next({
  dev: true,
  hostname: "localhost",
  port: 3000,
  dir: process.cwd(),
});
const handle = app.getRequestHandler();
const server = createServer((req, res) => {
  if (req.headers.host !== "localhost:3000") {
    res.writeHead(403).end();
    return;
  }
  return handle(req, res);
});

// A lost parent must never leave a usable review frontend behind.
process.once("disconnect", () => process.exit(1));
try {
  await app.prepare();
  server.listen(3000, "127.0.0.1");
  await once(server, "listening");
  const stop = once(process, "message");
  process.send("ready");
  const [command] = await stop;
  assert.equal(command, "stop");
} finally {
  server.close();
  server.closeAllConnections();
  await app.close();
}
process.exit(0);
