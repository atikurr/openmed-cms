import "./environment.js";
import mongoose from "mongoose";
import { afterEach, vi } from "vitest";

// A connection attempt is a test failure, even with the synthetic URI.
vi.spyOn(mongoose, "connect").mockImplementation(() => {
  throw new Error("Live database access is disabled in tests");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
