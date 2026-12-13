import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import SwaggerParser from "@apidevtools/swagger-parser";

import { assertRecord } from "../tests/assert-record.js";
import { databaseFixture } from "../tests/database-fixture.js";

import type { OpenAPIV3 } from "openapi-types";

const paths = [
  "/docs",
  "/openapi.json",
  "/docs/init.js",
  "/docs/swagger-ui.css",
  "/docs/swagger-ui-bundle.js",
];
const marker = "PRIVATE_DOCS_TEST";
const script = fileURLToPath(import.meta.url);

async function check(enabled: boolean) {
  const { default: app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const base = "http://127.0.0.1:" + address.port + "/api/v1";
    async function get(
      path: string,
      status: number,
      headers?: RequestInit["headers"],
    ) {
      const res = await fetch(base + path, { headers });
      assert.equal(res.status, status, path);
      assert.match(res.headers.get("x-request-id") ?? "", /^[a-f0-9-]{36}$/);
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      const policy = res.headers.get("content-security-policy") ?? "";
      assert.match(policy, /default-src 'none'/);
      if (path === "/docs" && status === 200) {
        assert.match(policy, /script-src 'self'/);
        assert.match(policy, /connect-src 'self'/);
        assert.doesNotMatch(policy, /unsafe-|https?:|\*/);
      } else {
        assert.match(policy, /script-src 'none'/);
        assert.match(policy, /style-src 'none'/);
      }
      return res;
    }

    const health = await (await get("/health", 200)).json();
    assertRecord(health);
    assertRecord(health.data);
    assert.equal(health.data.status, "healthy");
    if (!enabled) {
      for (const path of paths) {
        const body = await (await get(path, 404)).json();
        assertRecord(body);
        assertRecord(body.error);
        assert.equal(body.error.code, "NOT_FOUND");
      }
      return;
    }

    const html = await (await get("/docs", 200)).text();
    assert.match(html, /id="swagger-ui"/);
    assert.doesNotMatch(html, /https?:|<script>/);
    for (const path of paths.slice(2)) {
      assert.ok(html.includes('"/api/v1' + path + '"'));
      const asset = await get(path, 200);
      assert.match(
        asset.headers.get("content-type") ?? "",
        path.endsWith(".css") ? /css/ : /javascript/,
      );
      const source = await asset.text();
      assert.ok(source.length > 100);
      if (path.endsWith("init.js")) {
        assert.match(source, /validatorUrl: null/);
        assert.match(source, /queryConfigEnabled: false/);
        assert.ok(source.includes("/api/v1/openapi.json"));
      }
    }
    await (await get("/docs/package.json", 404)).text();
    await (await get("/docs", 403, { Origin: "https://denied.test" })).text();
    const spec = await get("/openapi.json", 200);
    assert.match(spec.headers.get("content-type") ?? "", /application\/json/);
    const raw = await spec.text();
    assert.doesNotMatch(
      raw,
      /mongodb|PRIVATE_DOCS_TEST|localhost|127\.0\.0\.1|https?:|password|authorization/i,
    );
    const specification = JSON.parse(raw);
    assert.deepEqual(Object.keys(specification.paths).sort(), [
      "/api/v1/health",
      "/api/v1/health/ready",
    ]);
    assert.equal(specification.info.version, "v1");
    assert.equal(specification.openapi, "3.0.4");
    for (const path of Object.keys(specification.paths)) {
      assert.deepEqual(Object.keys(specification.paths[path]), ["get"]);
      const responses = specification.paths[path].get.responses;
      for (const status of [200, 400, 403, 413, 415, 429, 500])
        assert.ok(responses[status]);
    }
    assert.ok(specification.paths["/api/v1/health/ready"].get.responses[503]);
    for (const response of Object.values(
      specification.components.responses,
    ) as OpenAPIV3.ResponseObject[]) {
      assert.ok(response.headers?.["X-Request-ID"]);
    }
    for (const name of [
      "Success",
      "Error",
      "ValidationIssue",
      "Pagination",
      "PaginatedSuccess",
    ]) {
      assert.ok(specification.components.schemas[name]);
    }
    await SwaggerParser.validate(specification, {
      resolve: { external: false },
    });
    const ready = await (await get("/health/ready", 503)).json();
    assertRecord(ready);
    assertRecord(ready.error);
    assert.equal(ready.error.code, "SERVICE_UNAVAILABLE");
  } finally {
    server.close();
  }
}

if (process.argv[2]) {
  await check(process.argv[2] === "enabled");
} else {
  function run(mode: string, flag: string | undefined, enabled: boolean) {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", script, enabled ? "enabled" : "disabled"],
      {
        encoding: "utf8",
        timeout: 20000,
        env: {
          ...process.env,
          NODE_ENV: mode,
          API_DOCS_ENABLED: flag,
          DOTENV_CONFIG_PATH: script + ".missing",
          LOG_LEVEL: "info",
          PORT: "5000",
          CLIENT_URL: "https://example.test",
          ...databaseFixture(mode, marker),
        },
      },
    );
    if (result.error) throw result.error;
    assert.ok(!(result.stdout + result.stderr).includes(marker));
    if (flag === "invalid") {
      assert.equal(result.status, 1);
      assert.deepEqual(JSON.parse(result.stderr).fields, ["API_DOCS_ENABLED"]);
    } else {
      assert.equal(result.status, 0, result.stderr);
      if (mode === "production" && enabled) {
        const logs = result.stdout
          .trim()
          .split(/\r?\n/)
          .map((line) => JSON.parse(line));
        for (const path of paths) {
          assert.ok(
            logs.some(
              (row) => row.route === "/api/v1" + path && row.statusCode === 200,
            ),
          );
        }
      }
    }
    console.log("[PASS]", mode, flag ?? "default");
  }
  run("development", undefined, true);
  run("development", "false", false);
  run("test", undefined, false);
  run("production", undefined, false);
  run("production", "true", true);
  run("production", "invalid", false);
}
