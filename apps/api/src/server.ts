
import app from "./app.js";
import { env } from "./config/env.js";

const server = app.listen(
  env.PORT,
  "127.0.0.1",
  () => {
    console.log("=================================");
    console.log("OpenMed Solutions API");
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`Server: http://localhost:${env.PORT}`);
    console.log(
      `Health: http://localhost:${env.PORT}/api/v1/health`,
    );
    console.log("=================================");
  },
);

server.on("error", () => {
  console.error("Failed to start API server");
  process.exit(1);
});

let isShuttingDown = false;

const shutdown = (signal: string): void => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down...`);

  const timeout = setTimeout(() => {
    console.error("Forced server shutdown");
    process.exit(1);
  }, 10000);

  timeout.unref();

  server.close((error) => {
    clearTimeout(timeout);

    if (error) {
      console.error("Server shutdown failed");
      process.exit(1);
    }

    console.log("Server closed successfully");
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
