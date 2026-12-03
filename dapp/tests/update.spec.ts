import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BrowserContext, Page } from "@playwright/test";
import { acceptTermsIn, expect, routeIpfs, test } from "./helpers/app";
import { E2E_ENV } from "./helpers/env";

// Its own copy of the build, on its own port: the deploy below replaces that
// copy, so this file runs beside the flows instead of after them.
const PORT = 4322;
const site = mkdtempSync(join(tmpdir(), "tansu-update-"));
let server: ChildProcess;

test.use({ baseURL: `http://localhost:${PORT}`, serviceWorkers: "allow" });

test.beforeAll(async () => {
  cpSync(fileURLToPath(new URL("../dist/", import.meta.url)), site, {
    recursive: true,
  });
  const serve = fileURLToPath(new URL("helpers/serve.ts", import.meta.url));
  server = spawn("bun", [serve], {
    env: { ...process.env, E2E_PORT: String(PORT), E2E_DIST: site },
    stdio: "ignore",
  });
  await expect
    .poll(() =>
      fetch(`http://localhost:${PORT}/`).then(
        (response) => response.ok,
        () => false,
      ),
    )
    .toBe(true);
});

test.afterAll(() => {
  server?.kill();
  rmSync(site, { recursive: true, force: true });
});

/** A deploy that changes the bundle, as Netlify makes one. */
const deploy = (id: string) =>
  execFileSync("bunx", ["astro", "build", "--outDir", site], {
    env: {
      ...process.env,
      ...E2E_ENV,
      DEPLOY_ID: id,
      PUBLIC_DELEGATION_API_URL: `https://ipfs.${id}.e2e.test/`,
    },
    stdio: "ignore",
  });

/** The page's scripts and islands: a deploy changes their hashed names. */
const bundle = (tab: Page) =>
  tab.evaluate(() =>
    [
      ...[...document.scripts].map((s) => s.src),
      ...[...document.querySelectorAll("astro-island")].map((island) =>
        island.getAttribute("component-url"),
      ),
    ].join(),
  );

/**
 * The deploys whose files the page runs, once its islands are up: a file of
 * another deploy would bring a second React.
 */
async function deploys(tab: Page) {
  await expect(tab.locator("astro-island[ssr]")).toHaveCount(0);
  return tab.evaluate(() => [
    ...new Set(
      performance
        .getEntriesByType("resource")
        .map((entry) => new URL(entry.name).searchParams.get("dpl"))
        .filter((id) => id !== null),
    ),
  ]);
}

/** Coming back to the tab looks at version.json; the current build is quiet. */
async function staysCurrent(tab: Page, version: string) {
  await expect(tab.getByTitle("Version")).toHaveText(version);
  const answered = tab.waitForResponse("**/version.json");
  await tab.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await answered;
  await expect(tab.getByText("A new version is ready")).toBeHidden();
}

test("a new deploy is offered, and taken on Reload in every tab and on every page", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  // Two tabs of the installed app, and one without a service worker, which
  // learns of the deploy from version.json.
  const plain: BrowserContext = await browser.newContext({
    baseURL: `http://localhost:${PORT}`,
    serviceWorkers: "block",
  });
  await acceptTermsIn(plain);
  await routeIpfs(plain);
  await acceptTermsIn(page.context());
  const errors: string[] = [];
  const tabs = [page, await page.context().newPage(), await plain.newPage()];
  for (const tab of tabs) {
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.goto("/");
    if (tab.context() !== plain) {
      await tab.evaluate(() => navigator.serviceWorker.ready);
      await tab.reload();
    }
    // A page seen before the deploy, which must not come back from the
    // browser's cache after Reload (tests/helpers/serve.ts).
    await tab.goto("/terms/");
    await tab.goto("/");
    expect(await deploys(tab)).toEqual(["e2e-1"]);
  }
  const deployed = await bundle(page);
  const running = await page.getByTitle("Version").textContent();

  deploy("e2e-2");

  for (const tab of tabs) {
    await tab.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(tab.getByText("A new version is ready")).toBeVisible();
  }
  // Until Reload, the installed app keeps its version from page to page.
  await page.goto("/project/?name=demo&tab=proposals");
  await page.goto("/");
  expect(await bundle(page)).toBe(deployed);

  // Each tab takes the new version on its own Reload; the others still offer it.
  for (const tab of tabs) {
    await expect(tab.getByText("A new version is ready")).toBeVisible();
    await Promise.all([
      tab.waitForEvent("load"),
      tab.getByRole("button", { name: "Reload" }).click(),
    ]);
    expect(await bundle(tab)).not.toBe(deployed);
    expect(await deploys(tab)).toEqual(["e2e-2"]);
    const current = (await tab.getByTitle("Version").textContent())!;
    expect(current).not.toBe(running);
    await staysCurrent(tab, current);
    // A page change through the ClientRouter, then a full load.
    await tab
      .getByRole("link", { name: "Terms of Service", exact: true })
      .click();
    await expect(tab).toHaveURL(/\/terms\/$/);
    await staysCurrent(tab, current);
    await tab.goto("/terms/");
    await staysCurrent(tab, current);
  }
  expect(errors).toEqual([]);
  await plain.close();
});
