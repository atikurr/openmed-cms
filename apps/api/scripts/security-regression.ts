
import assert from "node:assert/strict";
import "../tests/environment.js";
import { assertRecord } from "../tests/assert-record.js";

import app from "../src/app.js";

import { securityConfig } from "../src/config/security.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let passed = 0;
let failed = 0;

const requestIds = new Set<string>();

const server = app.listen(
  0,
  "127.0.0.1",
  async () => {
    try {
      const address = server.address();

      if (!address || typeof address === "string") {
        throw new Error("Test server failed to start.");
      }

      const baseUrl =
        `http://127.0.0.1:${address.port}/api/v1`;

      const test = async (
        name: string,
        callback: () => Promise<void>,
      ): Promise<void> => {
        try {
          await callback();

          passed += 1;

          console.log(`[PASS] ${name}`);
        } catch (error) {
          failed += 1;

          console.error(`[FAIL] ${name}`, error);
        }
      };

      const request = async (
        path: string,
        options?: RequestInit,
      ): Promise<Response> => {
        const response = await fetch(
          `${baseUrl}${path}`,
          options,
        );

        const requestId =
          response.headers.get("x-request-id");

        assert.ok(requestId);

        assert.match(requestId, UUID_PATTERN);

        assert.ok(!requestIds.has(requestId));

        requestIds.add(requestId);

        return response;
      };

      const expectError = async (
        response: Response,
        status: number,
        code: string,
      ): Promise<void> => {
        assert.equal(response.status, status);

        assert.equal(
          response.headers.get("cache-control"),
          "no-store",
        );

        const body = await response.json();
        assertRecord(body);
        assertRecord(body.error);

        assert.equal(body.success, false);
        assert.equal(body.error.code, code);
        assert.equal(typeof body.error.message, "string");

        assert.equal(body.error.stack, undefined);
        assert.equal(body.stack, undefined);
      };

      console.log(
        "\nOpenMed API Security Regression Tests\n",
      );

      // 01. Health endpoint

      await test("API health", async () => {
        const response = await request("/health");

        assert.equal(response.status, 200);

        const body = await response.json();
        assertRecord(body);
        assertRecord(body.data);

        assert.equal(body.success, true);
        assert.equal(body.data.status, "healthy");
      });

      // 02. Security headers

      await test("Helmet security headers", async () => {
        const response = await request("/health");

        assert.equal(
          response.headers.get("x-frame-options"),
          "DENY",
        );

        assert.equal(
          response.headers.get("x-content-type-options"),
          "nosniff",
        );

        assert.equal(
          response.headers.get("referrer-policy"),
          "no-referrer",
        );

        assert.ok(
          response.headers.get("content-security-policy"),
        );

        assert.equal(
          response.headers.get("x-powered-by"),
          null,
        );

        await response.text();
      });

      // 03. Allowed CORS

      await test("Allowed CORS origin", async () => {
        const origin =
          securityConfig.cors.allowedOrigins[0];

        assert.ok(origin);

        const response = await request("/health", {
          headers: {
            Origin: origin,
          },
        });

        assert.equal(response.status, 200);

        assert.equal(
          response.headers.get(
            "access-control-allow-origin",
          ),
          origin,
        );

        assert.equal(
          response.headers.get(
            "access-control-allow-credentials",
          ),
          "true",
        );

        await response.text();
      });

      // 04. Blocked CORS

      await test("Blocked CORS origin", async () => {
        const response = await request("/health", {
          headers: {
            Origin: "https://untrusted.example",
          },
        });

        await expectError(
          response,
          403,
          "FORBIDDEN",
        );
      });

      // 05. CORS preflight

      await test("CORS preflight", async () => {
        const origin =
          securityConfig.cors.allowedOrigins[0];

        assert.ok(origin);

        const response = await request("/health", {
          method: "OPTIONS",
          headers: {
            Origin: origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers":
              "content-type",
          },
        });

        assert.equal(response.status, 204);

        assert.equal(
          response.headers.get(
            "access-control-allow-origin",
          ),
          origin,
        );
      });

      // 06. Request ID

      await test("Unique request IDs", async () => {
        const first = await request("/health");
        const second = await request("/health");

        assert.notEqual(
          first.headers.get("x-request-id"),
          second.headers.get("x-request-id"),
        );

        await first.text();
        await second.text();
      });

      // 07. Client-supplied Request ID

      await test("Trusted server request ID", async () => {
        const response = await request("/health", {
          headers: {
            "X-Request-ID": "client-test-id",
          },
        });

        assert.notEqual(
          response.headers.get("x-request-id"),
          "client-test-id",
        );

        await response.text();
      });

      // 08. Unknown route

      await test("Standard 404 response", async () => {
        const response = await request("/unknown");

        await expectError(
          response,
          404,
          "NOT_FOUND",
        );
      });

      // 09. Unsupported content type

      await test("Unsupported content type", async () => {
        const response = await request("/health", {
          method: "POST",
          headers: {
            "Content-Type": "text/plain",
          },
          body: "test",
        });

        await expectError(
          response,
          415,
          "UNSUPPORTED_MEDIA_TYPE",
        );
      });

      // 10. Malformed JSON

      await test("Malformed JSON rejection", async () => {
        const response = await request("/health", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: "{invalid}",
        });

        await expectError(
          response,
          400,
          "BAD_REQUEST",
        );
      });

      // 11. Oversized JSON

      await test("Request body size limit", async () => {
        const response = await request("/health", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            data: "x".repeat(110 * 1024),
          }),
        });

        await expectError(
          response,
          413,
          "PAYLOAD_TOO_LARGE",
        );
      });

      // 12. Unsupported encoding

      await test("Unsupported encoding", async () => {
        const response = await request("/health", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
          },
          body: "{}",
        });

        await expectError(
          response,
          415,
          "UNSUPPORTED_MEDIA_TYPE",
        );
      });

      // 13. Valid JSON

      await test("Valid JSON parsing", async () => {
        const response = await request("/health", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: "{}",
        });

        await expectError(
          response,
          404,
          "NOT_FOUND",
        );
      });

      // 14. Rate limit headers

      await test("Rate limit headers", async () => {
        const response = await request("/health");

        assert.ok(
          response.headers.get("ratelimit"),
        );

        assert.ok(
          response.headers.get("ratelimit-policy"),
        );

        await response.text();
      });

      console.log("\n==============================");
      console.log(`Passed: ${passed}`);
      console.log(`Failed: ${failed}`);
      console.log(`Total:  ${passed + failed}`);
      console.log("==============================\n");

      if (failed > 0) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error("Regression test failed.", error);

      process.exitCode = 1;
    } finally {
      server.close();
    }
  },
);
