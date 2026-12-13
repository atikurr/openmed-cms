import { describe, expect, it } from "vitest";

import { env, envSchema } from "../../src/config/env.js";

const development = {
  MONGODB_URI:
    "mongodb+srv://cluster.example.test/openmed_cms?retryWrites=true&w=majority",
};

const production = {
  NODE_ENV: "production",
  CLIENT_URL: "https://example.test",
  MONGODB_URI: "mongodb://127.0.0.1:1",
  MONGODB_DB_NAME: "openmed_cms_production",
};

describe("database identity", () => {
  it("preserves the development name and connection defaults with an existing SRV URI", () => {
    expect(envSchema.parse(development)).toMatchObject({
      MONGODB_DB_NAME: "openmed_cms",
      MONGODB_MAX_POOL_SIZE: 10,
      MONGODB_MIN_POOL_SIZE: 0,
      MONGODB_CONNECT_TIMEOUT_MS: 10000,
      MONGODB_SERVER_SELECTION_TIMEOUT_MS: 10000,
    });
    expect(
      envSchema.parse({ MONGODB_URI: "mongodb://localhost" }).MONGODB_DB_NAME,
    ).toBe("openmed_cms");
  });

  it("accepts an explicit name with a matching path or no path", () => {
    expect(envSchema.parse(production).MONGODB_DB_NAME).toBe(
      production.MONGODB_DB_NAME,
    );
    expect(
      envSchema.parse({
        ...production,
        MONGODB_URI:
          production.MONGODB_URI + "/openmed_cms_production?tls=true",
      }).MONGODB_DB_NAME,
    ).toBe(production.MONGODB_DB_NAME);
    expect(
      envSchema.parse({ ...development, MONGODB_DB_NAME: "openmed_cms" })
        .NODE_ENV,
    ).toBe("development");
  });

  const invalidProductionNames = [
    undefined,
    "",
    "openmed_cms",
    "OPENMED_CMS",
    "openmed_dev",
    "openmed-test",
    "openmed_staging",
    "openmed_isolated",
    "admin",
    "local",
    "config",
    "a/b",
    " white",
    "a".repeat(64),
  ];

  it.each(invalidProductionNames)(
    "rejects missing or incompatible production name %#",
    (name) => {
      expect(
        envSchema.safeParse({ ...production, MONGODB_DB_NAME: name }).success,
      ).toBe(false);
    },
  );

  const invalidDevelopmentNames = [
    "openmed_cms_production",
    "OPENMED-PROD",
    "openmed_live",
    "openmed_staging",
    "openmed_isolated",
  ];

  it.each(invalidDevelopmentNames)(
    "rejects mismatched development name %#",
    (name) => {
      expect(
        envSchema.safeParse({
          MONGODB_URI: "mongodb://localhost",
          MONGODB_DB_NAME: name,
        }).success,
      ).toBe(false);
    },
  );

  it("does not infer production identity from a URI", () => {
    expect(
      envSchema.safeParse({
        ...production,
        MONGODB_DB_NAME: undefined,
        MONGODB_URI: production.MONGODB_URI + "/openmed_cms_production",
      }).success,
    ).toBe(false);
  });

  it("permits only the isolated local fixture in test mode", () => {
    expect(env.MONGODB_DB_NAME).toBe("openmed_isolated");
    expect(
      envSchema.parse({ NODE_ENV: "test", MONGODB_URI: env.MONGODB_URI })
        .MONGODB_DB_NAME,
    ).toBe("openmed_isolated");
    for (const uri of [
      development.MONGODB_URI,
      "mongodb+srv://cluster.example.test/openmed_isolated",
      "mongodb://other.test/openmed_isolated",
      env.MONGODB_URI + "?replicaSet=remote",
    ]) {
      expect(
        envSchema.safeParse({ NODE_ENV: "test", MONGODB_URI: uri }).success,
      ).toBe(false);
    }
  });
});

describe("database URI and TLS", () => {
  it("rejects global certificate bypass and SRV TLS downgrade", () => {
    expect(
      envSchema.safeParse({ ...production, NODE_TLS_REJECT_UNAUTHORIZED: "0" })
        .success,
    ).toBe(false);
    expect(
      envSchema.safeParse({
        MONGODB_URI: development.MONGODB_URI + "&tls=false",
      }).success,
    ).toBe(false);
  });

  const invalidDatabaseTargets = [
    "mongodb://",
    "mongodb://:1234",
    "mongodb://host:invalid",
    "mongodb+srv://host:1234",
    "mongodb://a/other",
    "mongodb://host/a/b",
    "mongodb://host/#fragment",
    "mongodb://host/?dbName=other",
    "mongodb://host/%XX",
    "mongodb://bad host",
  ];

  it.each(invalidDatabaseTargets)(
    "rejects malformed or conflicting target %#",
    (uri) => {
      expect(envSchema.safeParse({ MONGODB_URI: uri }).success).toBe(false);
    },
  );

  const unsafeTlsOverrides = [
    "tls=false",
    "SSL=false",
    "TlSInsecure=true",
    "tlsAllowInvalidCertificates=true",
    "tlsAllowInvalidHostnames=true",
    "tlsDisableCertificateRevocationCheck=true",
    "tlsDisableOCSPEndpointCheck=true",
    "tls=true&TLS=false",
    "tls%49nsecure=true",
    "rejectUnauthorized=false",
  ];

  it.each(unsafeTlsOverrides)(
    "rejects unsafe production override %#",
    (option) => {
      expect(
        envSchema.safeParse({
          ...production,
          MONGODB_URI: production.MONGODB_URI + "/?" + option,
        }).success,
      ).toBe(false);
    },
  );
});

describe("database tuning", () => {
  const invalidConnectionLimits = [
    { MONGODB_MIN_POOL_SIZE: "-1" },
    { MONGODB_MAX_POOL_SIZE: "0" },
    { MONGODB_MAX_POOL_SIZE: "101" },
    { MONGODB_MIN_POOL_SIZE: "11" },
    { MONGODB_MAX_POOL_SIZE: "1.5" },
    { MONGODB_MIN_POOL_SIZE: "" },
    { MONGODB_SERVER_SELECTION_TIMEOUT_MS: "999" },
    { MONGODB_CONNECT_TIMEOUT_MS: "120001" },
    { MONGODB_CONNECT_TIMEOUT_MS: "NaN" },
    { MONGODB_CONNECT_TIMEOUT_MS: "1e4" },
  ];

  it.each(invalidConnectionLimits)("rejects invalid limits %#", (values) => {
    expect(envSchema.safeParse({ ...development, ...values }).success).toBe(
      false,
    );
  });

  it("converts bounded values and accepts equal pool sizes", () => {
    expect(
      envSchema.parse({
        ...development,
        MONGODB_MIN_POOL_SIZE: "2",
        MONGODB_MAX_POOL_SIZE: "2",
        MONGODB_CONNECT_TIMEOUT_MS: "1000",
        MONGODB_SERVER_SELECTION_TIMEOUT_MS: "120000",
      }),
    ).toMatchObject({
      MONGODB_MIN_POOL_SIZE: 2,
      MONGODB_MAX_POOL_SIZE: 2,
      MONGODB_CONNECT_TIMEOUT_MS: 1000,
      MONGODB_SERVER_SELECTION_TIMEOUT_MS: 120000,
    });
  });
});
