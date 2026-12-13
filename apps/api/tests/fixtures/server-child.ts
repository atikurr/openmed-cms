import "../environment.js";
import { mock } from "node:test";

import mongoose from "mongoose";

import { simulateConnected } from "../database-fixture.js";
import app from "../../src/app.js";
import { env } from "../../src/config/env.js";

// Only this fork may request an OS-assigned port. Production validation stays intact.
env.PORT = 0;
const listen = app.listen.bind(app);
let closed = false;
mock.method(app, "listen", () => {
  const server = listen(env.PORT, "127.0.0.1");
  server.once("listening", () => {
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Missing port");
    }
    process.send?.(address.port);
  });
  server.once("close", () => {
    closed = true;
  });
  return server;
});
mock.method(mongoose, "connect", async () => simulateConnected(mongoose));
const disconnect = mongoose.disconnect.bind(mongoose);
mock.method(mongoose, "disconnect", async () => {
  Reflect.deleteProperty(mongoose, "connection");
  await disconnect();
  process.send?.({
    closed,
    disconnected: mongoose.connection.readyState === 0,
  });
  process.disconnect();
});

// Windows does not deliver SIGTERM to Node as a catchable OS signal.
if (process.platform === "win32") {
  process.once("message", (message) => {
    if (message === "shutdown") process.emit("SIGTERM");
  });
}
await import("../../src/server.js");
