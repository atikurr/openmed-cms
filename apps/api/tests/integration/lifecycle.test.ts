
import { fork } from "node:child_process";
import { once } from "node:events";

import { describe, expect, it } from "vitest";

describe("HTTP server lifecycle", () => {
  it("starts the actual HTTP server in a fork and closes it before disconnect and exit", async () => {
    const child = fork(
      new URL("../fixtures/server-child.ts", import.meta.url),
      {
        execArgv: ["--import", "tsx"],
        windowsHide: true,
        env: {
          ...process.env,
          NODE_V8_COVERAGE: undefined,

          // Development authentication must never be inherited
          // by the isolated test server.
          OPENMED_DEV_AUTH_ENABLED: "false",

          LOG_LEVEL: "silent",
        },
      },
    );

    const exited = once(child, "exit");

    const nextMessage = () =>
      Promise.race([
        once(child, "message").then(([value]) => value),
        exited.then(([code, signal]) => {
          throw new Error(
            `Server exited before lifecycle event. Code: ${code}, Signal: ${signal}`,
          );
        }),
      ]);

    try {
      // Receive the dynamically assigned HTTP port.
      const port = await nextMessage();

      expect(
        Number.isInteger(port) && Number(port) > 0,
      ).toBe(true);

      const url = `http://127.0.0.1:${port}/api/v1/health`;

      // Verify the actual HTTP server.
      const response = await fetch(url);

      expect(response.status).toBe(200);

      expect(await response.json()).toMatchObject({
        data: {
          status: "healthy",
        },
      });

      // Wait for the graceful shutdown confirmation.
      const stopped = nextMessage();

      if (process.platform === "win32") {
        child.send("shutdown");
      } else {
        child.kill("SIGTERM");
      }

      expect(await stopped).toEqual({
        closed: true,
        disconnected: true,
      });

      expect(await exited).toEqual([0, null]);

      // Server must no longer accept connections.
      await expect(fetch(url)).rejects.toThrow();
    } finally {
      if (
        child.exitCode === null &&
        child.signalCode === null
      ) {
        child.kill("SIGKILL");
      }
    }
  }, 15000);
});
