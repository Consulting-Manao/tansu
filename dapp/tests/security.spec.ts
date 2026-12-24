import { acceptTermsIn, expect, test } from "./helpers/app";

// Nothing here waits on the network: a script that is not blocked fails soon.
test.setTimeout(30_000);

// What user content manages to inject must not reach the wallet: only the
// build's own scripts run, on Netlify and on IPFS alike.
test("an injected script does not run", async ({ context }) => {
  // Not the `page` fixture, which fails on a blocked script.
  const page = await context.newPage();
  await acceptTermsIn(page);
  await page.route("https://drainer.test/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "window.injected = 'another site'",
    }),
  );
  for (const path of [
    "/",
    "/project/?name=demo",
    "/proposal/?id=0&name=demo",
    "/member/",
    "/terms/",
    "/kit/",
  ]) {
    await page.goto(path);
    const blocked = await page.evaluate(async () => {
      const found: string[] = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        found.push(event.blockedURI),
      );
      const inline = document.createElement("script");
      inline.textContent = "window.injected = 'inline'";
      const remote = document.createElement("script");
      remote.src = "https://drainer.test/drain.js";
      const handler = document.createElement("div");
      handler.innerHTML = `<img src="data:," onerror="window.injected = 'handler'">`;
      const link = document.createElement("a");
      link.href = "javascript:void (window.injected = 'link')";
      document.body.append(inline, remote, handler, link);
      link.click();
      while (found.length < 4)
        await new Promise((resolve) => setTimeout(resolve, 50));
      return found.sort();
    });
    expect(blocked).toEqual([
      "https://drainer.test/drain.js",
      "inline",
      "inline",
      "inline",
    ]);
    expect(await page.evaluate(() => "injected" in window)).toBe(false);
  }
});

// The copy on IPFS has no headers to refuse the frame with; the server of
// these tests sends none either.
test("another site cannot open the wallet picker in a frame", async ({
  page,
  baseURL,
}) => {
  // The same server under another name is another site to the browser.
  await page.goto(`${baseURL!.replace("localhost", "127.0.0.1")}/terms/`);
  await page.evaluate((url) => {
    document.body.innerHTML = `<iframe src="${url}/" width="1200" height="800"></iframe>`;
  }, baseURL);
  const app = page.frameLocator("iframe");
  const kit = page.waitForResponse(/stellar-wallets-kit/);
  await app.locator("[data-connect]").first().click();
  await kit;
  await page.waitForLoadState("networkidle");
  await expect(app.locator(".stellar-wallets-kit")).toHaveCount(0);
});
