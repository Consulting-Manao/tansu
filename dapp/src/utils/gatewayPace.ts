/**
 * Pacing for the public IPFS gateway. It documents 200 requests a minute,
 * refuses bursts sooner, and answers 429 without CORS headers, so a page only
 * sees a failed fetch. Reads take turns well under that: 20 at once, then one a
 * second. The count lives in localStorage, so pages and tabs share it.
 */

const BURST = 20;
const INTERVAL_MS = 1_000;
const STORAGE_KEY = "tansu_ipfs_pace_v1";

/** When the whole burst is free again; the fallback without storage. */
let freeAt = 0;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function book(at: number): void {
  freeAt = at;
  try {
    localStorage.setItem(STORAGE_KEY, String(at));
  } catch {
    // This page still paces itself.
  }
}

/** Waits until the gateway may be asked once more. */
export async function takeGatewayTurn(): Promise<void> {
  for (;;) {
    const now = Date.now();
    let stored = 0;
    try {
      stored = Number(localStorage.getItem(STORAGE_KEY)) || 0;
    } catch {
      // Storage is unavailable.
    }
    // Never further ahead than a spent burst, e.g. after the clock moved back.
    const at = Math.min(
      Math.max(now, freeAt, stored),
      now + BURST * INTERVAL_MS,
    );
    const wait = at - now - (BURST - 1) * INTERVAL_MS;
    if (wait <= 0) return book(at + INTERVAL_MS);
    await sleep(wait);
  }
}

/** After a refusal nobody bursts: reads go on one at a time. */
export function spendGatewayBurst(): void {
  book(Date.now() + BURST * INTERVAL_MS);
}

/**
 * The random exponential wait after try number `tries`: between half and all of
 * 1, 2, 4, ... seconds, so that clients refused together do not return together.
 */
export const backOff = (tries: number) =>
  sleep(1_000 * 2 ** (tries - 1) * (0.5 + Math.random() / 2));
