/**
 * Serves the production build to Playwright the way Netlify does: directory
 * indexes, and the query string left to the page. `astro preview` cannot: the
 * Netlify adapter does not support it.
 *
 * Like the CDN in front of Netlify, an /_astro/ file is immutable: the first
 * answer for a URL is kept. With ?dpl= that is the deploy asked for. Without
 * it, a rebuild leaves the plain URL on the deploy that first served it.
 *
 * The cache headers are the ones browsers get in production. Pages, sw.js
 * and version.json must be asked for again each time: Cloudflare in front of
 * Netlify once raised their max-age to a day, and a tab that had pressed
 * Reload then met the old version again on the other pages it had seen.
 */
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

// update.spec.ts serves its own copy, which its deploy replaces.
const dist = join(
  process.env.E2E_DIST ??
    fileURLToPath(new URL("../../dist/", import.meta.url)),
  "/",
);
const types: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".js": "text/javascript",
  ".json": "application/json",
  ".md": "text/markdown",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
};

const edge = new Map<string, Buffer>();

async function isFile(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isFile() ?? false;
}

createServer(async (request, response) => {
  const path = normalize(
    decodeURIComponent(new URL(request.url ?? "/", "http://e2e").pathname),
  );
  for (const candidate of [path, join(path, "index.html")]) {
    const file = join(dist, candidate);
    if (file.startsWith(dist) && (await isFile(file))) {
      response.setHeader(
        "content-type",
        types[extname(file)] ?? "application/octet-stream",
      );
      if (path.startsWith("/_astro/")) {
        response.setHeader(
          "cache-control",
          "public, max-age=31536000, immutable",
        );
        const key = request.url ?? path;
        if (!edge.has(key)) edge.set(key, await readFile(file));
        response.end(edge.get(key));
        return;
      }
      response.setHeader("cache-control", "public,max-age=0,must-revalidate");
      createReadStream(file).pipe(response);
      return;
    }
  }
  response.writeHead(404).end("Not found");
}).listen(Number(process.env.E2E_PORT));
