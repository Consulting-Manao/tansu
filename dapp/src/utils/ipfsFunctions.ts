/**
 * IPFS gateway and fetch helpers. One read path: `ipfsQuery` (CID + path) →
 * remembered misses → gateways, paced and retried.
 */

import { queryOptions } from "@tanstack/react-query";
import { parse } from "smol-toml";

import { isValidCid } from "./contentHashes";
import { DeadlineError, fetchWithin } from "./deadline";
import { backOff, spendGatewayBurst, takeGatewayTurn } from "./gatewayPace";
import {
  classifyIpfsFailure,
  clearIpfsMisses,
  findIpfsMiss,
  IpfsMissError,
  recordIpfsMiss,
  type IpfsMissScope,
} from "./ipfsMissCache";

const GATEWAYS: ReadonlyArray<{
  name: string;
  buildUrl: (cid: string, path: string) => string;
}> = [
  {
    name: "filebase",
    buildUrl: (cid, path) => `https://ipfs.filebase.io/ipfs/${cid}${path}`,
  },
];

// A file just uploaded can take the gateway several seconds to serve.
const DEFAULT_IPFS_TIMEOUT_MS = 10000;
const PER_ATTEMPT_MS = 10000;
// A file no gateway answered for is not asked for again for this long.
const STALL_MS = 60 * 60 * 1000;
// Tries of a read that is refused or fails for now: the waits between them add
// up to more than a minute, the span of the gateway's limit.
const READ_TRIES = 8;

type FetchFromIpfsOptions = {
  timeoutMs?: number;
};

function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

/**
 * Core IPFS fetch: CID + path, tried on each gateway in order, each try in its
 * turn (`gatewayPace`). A refusal (429, which reaches a page as a failed
 * fetch) or a server error is tried again after a random exponential backoff.
 * Read through `ipfsQuery`, which keeps the answers; this only remembers final
 * misses, and for an hour a file no gateway answered for within the deadline.
 */
export async function fetchFromIpfs(
  cid: string,
  path: string,
  options: FetchFromIpfsOptions = {},
): Promise<Response> {
  if (!isValidCid(cid)) {
    throw new Error("Invalid IPFS CID");
  }
  const pathNorm = normalizePath(path);
  const timeoutMs = options.timeoutMs ?? DEFAULT_IPFS_TIMEOUT_MS;

  const miss = findIpfsMiss(cid, pathNorm);
  if (miss) throw new IpfsMissError(cid, pathNorm, miss, true);

  const attemptMs = Math.min(timeoutMs, PER_ATTEMPT_MS);
  let lastError: unknown;
  // Final answers per gateway: a miss is only remembered when all agree.
  const misses: { scope: IpfsMissScope; status: number }[] = [];
  let stalls = 0;

  for (let i = 0; i < GATEWAYS.length; i++) {
    const gateway = GATEWAYS[i]!;
    for (let tries = 1; ; tries++) {
      // Outside the deadline: waiting for a turn is not the gateway's silence.
      await takeGatewayTurn();
      // A failed fetch is how a page sees a 429.
      let refused = true;
      try {
        const res = await fetchWithin(
          gateway.buildUrl(cid, pathNorm),
          {},
          attemptMs,
        );
        if (res.ok) return res;
        lastError = new Error(`HTTP ${res.status} from ${gateway.name}`);
        // Only a 504 body tells a dead CID from a slow one.
        const body = res.status === 504 ? await res.text() : "";
        const scope = classifyIpfsFailure(res.status, body);
        if (scope) {
          misses.push({ scope, status: res.status });
          break;
        }
        if (res.status !== 429 && res.status < 500) break;
        // A server error is one file's trouble: the others go on as before.
        refused = res.status === 429;
      } catch (err) {
        lastError = err;
        if (err instanceof DeadlineError) {
          stalls++;
          break;
        }
      }
      if (refused) spendGatewayBurst();
      if (tries === READ_TRIES) break;
      await backOff(tries);
    }
  }

  if (stalls && stalls + misses.length === GATEWAYS.length) {
    const stall = { scope: "path" as const, status: 0 };
    recordIpfsMiss(cid, pathNorm, stall.scope, stall.status, STALL_MS);
    throw new IpfsMissError(cid, pathNorm, stall, false);
  }
  if (misses.length === GATEWAYS.length) {
    const final = misses.find((m) => m.scope === "root") ?? misses[0]!;
    recordIpfsMiss(cid, pathNorm, final.scope, final.status);
    throw new IpfsMissError(cid, pathNorm, final, false);
  }
  throw lastError ?? new Error("IPFS fetch failed from all gateways");
}

/**
 * A file under a CID, as text. Content under a CID never changes, so it is
 * never refetched, and `null` (the gateway says the file is not there) is
 * final too. A dead CID, a stall or a temporary failure throws: the first two
 * are not cached, since a re-upload revives the CID, and the miss cache
 * already spares their requests. `fetchFromIpfs` retries, so the query does
 * not.
 */
export const ipfsQuery = (cid: string, path: string) =>
  queryOptions({
    queryKey: ["ipfs", cid, normalizePath(path)],
    queryFn: async () => {
      try {
        return await (await fetchFromIpfs(cid, path)).text();
      } catch (error) {
        // The gateway said the file is not there; a stall stays an error.
        if (
          error instanceof IpfsMissError &&
          error.scope === "path" &&
          error.status !== 0
        ) {
          return null;
        }
        throw error;
      }
    },
    staleTime: Infinity,
    retry: false,
  });

/** A tansu.toml's data; `undefined` when missing or not a Tansu file. */
export function parseTansuToml(text: string | null): any | undefined {
  if (!text?.trim()) return undefined;
  try {
    const data = parse(text);
    return data?.DOCUMENTATION || data?.ACCOUNTS ? data : undefined;
  } catch {
    return undefined;
  }
}

// --- URL helpers (display only; do not use for fetch) ---

export const getIpfsBasicLink = (cid: string): string => {
  if (!isValidCid(cid)) return "";
  return GATEWAYS[0]!.buildUrl(cid, "");
};

/** Build gateway URL for CID and optional path (e.g. for links). */
export function getIpfsUrl(cid: string, path: string = ""): string {
  if (!isValidCid(cid)) return "";
  const pathNorm = path ? normalizePath(path) : "";
  return GATEWAYS[0]!.buildUrl(cid, pathNorm);
}

export const getProposalLinkFromIpfs = (cid: string): string =>
  getIpfsUrl(cid, "/proposal.md");

export const getOutcomeLinkFromIpfs = (cid: string): string =>
  getIpfsUrl(cid, "/outcomes.json");

export interface CarPackResult {
  cid: string;
  carBlob: Blob;
}

/**
 * Pack files into a CAR so the same payload can be reused for upload.
 */
export async function packFilesToCar(files: File[]): Promise<CarPackResult> {
  const { createDirectoryEncoderStream, CAREncoderStream } =
    await import("ipfs-car");

  const stream = createDirectoryEncoderStream(files);
  let rootCID: string | undefined;
  const blocks: any[] = [];

  await stream.pipeTo(
    new WritableStream({
      write(block) {
        blocks.push(block);
        rootCID = block.cid.toString();
      },
    }),
  );

  if (!rootCID) throw new Error("Failed to generate CID");

  const carEncoder = new CAREncoderStream([blocks[blocks.length - 1]!.cid]);
  const chunks: BlobPart[] = [];

  await new ReadableStream({
    pull(controller) {
      if (blocks.length > 0) {
        controller.enqueue(blocks.shift());
      } else {
        controller.close();
      }
    },
  })
    .pipeThrough(carEncoder)
    .pipeTo(
      new WritableStream({
        write(chunk) {
          chunks.push(new Uint8Array(chunk));
        },
      }),
    );

  return {
    cid: rootCID,
    carBlob: new Blob(chunks, { type: "application/vnd.ipld.car" }),
  };
}

interface UploadToIpfsProxyResponse {
  cid?: string;
  success?: boolean;
  error?: string;
}

/**
 * Whether the upload service, and the storage behind it, answers. Asked
 * before anyone signs: a transaction is sent before its files are uploaded.
 */
export async function checkIpfsService(): Promise<void> {
  const notReachable = new Error(
    "The IPFS service is not reachable right now. Nothing was signed or sent: try again in a moment.",
  );
  const response = await fetchWithin(
    new URL("/health", import.meta.env.PUBLIC_DELEGATION_API_URL).toString(),
    {},
    8_000,
  ).catch(() => {
    throw notReachable;
  });
  if (!response.ok) throw notReachable;
}

/** Tries of an upload, a random exponential backoff apart. */
export const UPLOAD_TRIES = 5;

/**
 * Upload a CAR through the delegation worker, once the transaction that
 * records its CID landed: the worker takes that transaction's hash as proof.
 * Tried several times; the last error is thrown.
 */
export async function uploadToIpfsProxy(params: {
  cid: string;
  carBlob: Blob;
  txHash: string;
}): Promise<string> {
  const { cid, carBlob, txHash } = params;

  if (!cid) {
    throw new Error("Missing expected CID for IPFS upload");
  }

  if (!txHash) {
    throw new Error("Missing transaction hash for IPFS upload");
  }

  if (!(carBlob instanceof Blob) || carBlob.size === 0) {
    throw new Error("Invalid CAR blob for IPFS upload");
  }

  const bytes = new Uint8Array(await carBlob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  const car = btoa(binary);

  async function uploadOnce(): Promise<string> {
    const response = await fetchWithin(
      import.meta.env.PUBLIC_DELEGATION_API_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cid, txHash, car }),
      },
      120_000,
    );

    if (!response.ok) {
      let errorMessage = "IPFS upload failed";
      try {
        const contentType = response.headers.get("content-type") ?? "";
        if (contentType.includes("application/json")) {
          const data = (await response.json()) as UploadToIpfsProxyResponse;
          errorMessage = data.error ?? errorMessage;
        } else {
          errorMessage = (await response.text()) || errorMessage;
        }
      } catch {
        // Keep the default message if parsing fails.
      }
      throw new Error(`${errorMessage} (${response.status})`);
    }

    const result = (await response.json()) as UploadToIpfsProxyResponse;
    if (!result.cid) {
      throw new Error("Upload response missing CID");
    }
    if (result.cid !== cid) {
      throw new Error(
        `Critical CID mismatch: expected ${cid}, got ${result.cid}`,
      );
    }
    if (!result.success) {
      throw new Error(result.error ?? "IPFS upload failed");
    }
    if (result.error) {
      console.warn("[IPFS] Upload partially succeeded:", result.error);
    }
    // Reads right after this write must not hit a miss remembered earlier.
    clearIpfsMisses(cid);
    return result.cid;
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await uploadOnce();
    } catch (error) {
      if (attempt === UPLOAD_TRIES) throw error;
      await backOff(attempt);
    }
  }
}
