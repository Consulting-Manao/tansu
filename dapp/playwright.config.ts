import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { E2E_ENV, E2E_IPFS_URL, E2E_PORT } from "./tests/helpers/env";

const chromiumExecutablePath = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  process.env.CHROMIUM_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((candidate) => candidate && existsSync(candidate));

/**
 * The tests walk through the production build, served from dist/, against
 * the local network `make e2e` starts, with this branch's Tansu contract:
 * Soroban RPC, Horizon and friendbot are its own, the upload worker and the
 * IPFS gateway a stub (tests/helpers/ipfs.ts); git hosts are real. The
 * GHOSTSIG wallet signs with friendbot-funded test accounts (tests/helpers).
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  // Real transactions: a ledger closes every few seconds.
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: true,
  retries: 0,
  // The journeys mostly wait on the network: they run side by side.
  workers: 4,
  reporter: [["line"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${E2E_PORT}`,
    serviceWorkers: "block",
    trace: "retain-on-failure",
    launchOptions: {
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
      ...(chromiumExecutablePath
        ? { executablePath: chromiumExecutablePath }
        : {}),
    },
  },
  webServer: [
    {
      command: "bun tests/helpers/ipfs.ts",
      url: `${E2E_IPFS_URL}/health`,
      reuseExistingServer: false,
    },
    {
      command: "bun run build && bun tests/helpers/serve.ts",
      env: {
        ...(Object.fromEntries(
          Object.entries(process.env).filter(
            ([, value]) => value !== undefined,
          ),
        ) as Record<string, string>),
        ...E2E_ENV,
        // As on Netlify, whose adapter stamps the deploy's ID into the imports.
        DEPLOY_ID: "e2e-1",
        E2E_PORT: String(E2E_PORT),
      },
      url: `http://localhost:${E2E_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
