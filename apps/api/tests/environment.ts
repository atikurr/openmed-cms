import { fileURLToPath } from "node:url";

// Load before importing the application, even when invoked outside Turbo.
Object.assign(process.env, {
  NODE_ENV: "test",
  DOTENV_CONFIG_PATH: fileURLToPath(import.meta.url) + ".missing",
  CLIENT_URL: "https://example.test",
  MONGODB_URI: "mongodb://127.0.0.1:1/openmed_isolated",
  PORT: "5000",
  LOG_LEVEL: "silent",
});
delete process.env.API_DOCS_ENABLED;
