import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

type Env = Record<
  | "PUBLIC_SOROBAN_NETWORK_PASSPHRASE"
  | "PUBLIC_SOROBAN_RPC_URL"
  | "PUBLIC_STELLAR_REGISTRY_CONTRACT_ID"
  | "PUBLIC_HORIZON_URL"
  | "PUBLIC_TANSU_CONTRACT_ID"
  | "PUBLIC_TANSU_OWNER_ID"
  | "PUBLIC_DELEGATION_API_URL",
  string
>;

const read = (file: URL) => parseEnv(readFileSync(file, "utf8"));

/**
 * What the app is built with for e2e: the documented configuration, with the
 * local network that `make e2e` started and deployed this branch's contracts
 * on (`tests/.env.e2e`, written by `tests/deploy.sh`).
 */
export const E2E_ENV = {
  ...read(new URL("../../.env.example", import.meta.url)),
  ...read(new URL("../.env.e2e", import.meta.url)),
} as Env;

// The port the production build is served on.
export const E2E_PORT = 4321;

// The local upload worker and IPFS gateway (helpers/ipfs.ts).
export const E2E_IPFS_PORT = 8787;
export const E2E_IPFS_URL = `http://localhost:${E2E_IPFS_PORT}`;
