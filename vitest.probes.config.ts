import { defineConfig } from "vitest/config";

/**
 * ق-358 — probes of REAL infrastructure (the production database, the development database, the
 * product image bucket) with real secrets. Run by hand only (`pnpm probes:production`); they
 * live outside the tests folder so that no test run can pick them up by accident.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["scripts/production-probes/*.probe.ts"],
  },
});
