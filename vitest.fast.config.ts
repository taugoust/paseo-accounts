import { defineConfig } from "vitest/config";
import config from "./vitest.config";

// These suites need only npm dependencies, not the pinned Paseo compiler/shared helpers.
// Keep the full suite in releaseChecks as an integration check against that compiler.
export default defineConfig({
  ...config,
  test: {
    ...config.test,
    include: [
      "test/projects-tab.test.ts",
      "server/activity.test.ts",
      "server/alerts.test.ts",
      "server/claude-bridge-routes.test.ts",
      "server/claude-process.test.ts",
      "server/codex-process.test.ts",
      "server/copilot.test.ts",
      "server/failover.test.ts",
      "server/folders.test.ts",
      "server/history.test.ts",
      "server/homes.test.ts",
      "server/kimi.test.ts",
      "server/limits.test.ts",
      "server/machine.test.ts",
      "server/modes.test.ts",
      "server/omp.test.ts",
      "server/opencode.test.ts",
      "server/parsers.test.ts",
      "server/paths.test.ts",
      "server/pi-native.test.ts",
      "server/pi.test.ts",
      "server/process.test.ts",
      "server/reopen.test.ts",
      "server/resets.test.ts",
      "server/routing.test.ts",
      "server/state.test.ts",
      "server/subagent-routing.test.ts",
      "server/usage.test.ts",
      "shared/preferences.test.ts",
    ],
  },
});
