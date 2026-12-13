export const DATABASE = {
  development: "openmed_cms",
  test: "openmed_isolated",
  maxPoolSize: 10,
  minPoolSize: 0,
  poolLimit: 100,
  timeoutMS: 10_000,
  minTimeoutMS: 1_000,
  maxTimeoutMS: 120_000,
} as const;
