/**
 * The upload worker and the IPFS gateway of the local network (make e2e): it
 * takes a CAR as the worker does, checks it with the worker's own `car.ts`,
 * keeps its blocks in memory and serves the files back by CID and path. It
 * checks no transaction, quota or rate: the worker's tests cover those.
 */
import { CarBlockIterator } from "@ipld/car/iterator";
import * as dagPb from "@ipld/dag-pb";
import { createServer, type ServerResponse } from "node:http";
import { extname } from "node:path";
import { verifiedRoot } from "../../workers/ipfs-delegation/src/car.ts";
import { E2E_IPFS_PORT } from "./env.ts";

const blocks = new Map<string, { code: number; bytes: Uint8Array }>();

const types: Record<string, string> = {
  ".json": "application/json",
  ".md": "text/markdown",
  ".toml": "text/plain",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};

/** A file's bytes: a raw block, or the chunks a DAG-PB file links in order. */
function content(cid: string): Uint8Array[] {
  const block = blocks.get(cid)!;
  if (block.code !== dagPb.code) return [block.bytes];
  return dagPb
    .decode(block.bytes)
    .Links.flatMap((link) => content(link.Hash.toString()));
}

function answer(
  response: ServerResponse,
  status: number,
  body: string | Uint8Array,
  type = "text/plain",
) {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": type,
  });
  response.end(body);
}

createServer(async (request, response) => {
  const url = new URL(request.url!, "http://localhost");
  if (request.method === "OPTIONS") return answer(response, 204, "");
  if (url.pathname === "/health") return answer(response, 200, "ok");

  if (request.method === "POST") {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const { cid, car } = JSON.parse(Buffer.concat(chunks).toString()) as {
      cid: string;
      car: string;
    };
    const bytes = new Uint8Array(Buffer.from(car, "base64"));
    const root = await verifiedRoot(bytes).catch((error: Error) => error);
    if (root !== cid) {
      return answer(response, 400, JSON.stringify({ error: String(root) }));
    }
    // Kept all at once: a read never finds a directory without its files.
    const received = [];
    for await (const block of await CarBlockIterator.fromBytes(bytes)) {
      received.push(block);
    }
    for (const block of received) {
      blocks.set(block.cid.toString(), {
        code: block.cid.code,
        bytes: block.bytes,
      });
    }
    return answer(
      response,
      200,
      JSON.stringify({ success: true, cid }),
      "application/json",
    );
  }

  // GET /ipfs/<cid>/<path>: follow the directory links by name.
  const [, , root, ...path] = url.pathname.split("/");
  let cid = root!;
  for (const name of path.map(decodeURIComponent)) {
    const block = blocks.get(cid);
    const link =
      block?.code === dagPb.code &&
      dagPb.decode(block.bytes).Links.find((entry) => entry.Name === name);
    if (!link) return answer(response, 404, "not found");
    cid = link.Hash.toString();
  }
  if (!blocks.has(cid)) return answer(response, 404, "not found");
  answer(
    response,
    200,
    Buffer.concat(content(cid)),
    types[extname(url.pathname)] ?? "application/octet-stream",
  );
}).listen(E2E_IPFS_PORT);
