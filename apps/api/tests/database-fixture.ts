import type mongoose from "mongoose";

// Every mode uses a synthetic loopback target, including production-mode probes.
export function databaseFixture(mode: string, marker = "") {
  const name =
    mode === "production"
      ? "openmed_cms_production"
      : mode === "test"
        ? "openmed_isolated"
        : "openmed_cms";
  const auth = mode !== "test" && marker ? "user:" + marker + "@" : "";
  return {
    MONGODB_URI: "mongodb://" + auth + "127.0.0.1:1/" + name,
    MONGODB_DB_NAME: name,
    MONGODB_MIN_POOL_SIZE: "0",
    MONGODB_MAX_POOL_SIZE: "10",
    MONGODB_SERVER_SELECTION_TIMEOUT_MS: "10000",
    MONGODB_CONNECT_TIMEOUT_MS: "10000",
  };
}

// Process-local handle for forked startup tests. Never open a database socket.
export function simulateConnected(driver: typeof mongoose) {
  const name = process.env.MONGODB_DB_NAME;
  Object.defineProperty(driver, "connection", {
    configurable: true,
    value: { readyState: 1, name, db: { databaseName: name } },
  });
  return driver;
}
