import {
  test as base,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import type { Keypair } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { E2E_IPFS_URL } from "./env";
import { fundedKeypair } from "./network";
import { mockWallet } from "./wallet";

type Fixtures = {
  /** Start with the Terms of Service already accepted. */
  acceptTerms: boolean;
  /** The account the GHOSTSIG wallet signs with, funded by friendbot. */
  wallet: Keypair;
};

/** The version of the Terms: the date they state at their top. */
const { lastUpdated } = JSON.parse(
  readFileSync(
    new URL("../../src/constants/terms-summary.json", import.meta.url),
    "utf8",
  ),
);

/** Pages of `target` start with the current Terms accepted. */
export const acceptTermsIn = (target: Page | BrowserContext) =>
  target.addInitScript(
    (version: string) =>
      localStorage.setItem("tansu_tos_accepted", JSON.stringify({ version })),
    lastUpdated,
  );

/**
 * Pages of `context` read IPFS files from the local stub: the app asks the
 * Filebase gateway, whose address it does not take from the env.
 */
export const routeIpfs = (context: BrowserContext) =>
  context.route("https://ipfs.filebase.io/ipfs/**", async (route) =>
    route.fulfill({
      response: await route.fetch({
        url: route
          .request()
          .url()
          .replace("https://ipfs.filebase.io", E2E_IPFS_URL),
      }),
    }),
  );

/**
 * Every test runs the production build against the local network and fails on
 * any uncaught page error or script the page's policy blocks. A test that asks
 * for `wallet` gets a GHOSTSIG wallet signing with a funded account; the others
 * fund nothing.
 */
export const test = base.extend<Fixtures>({
  acceptTerms: [true, { option: true }],
  context: async ({ context }, use) => {
    await routeIpfs(context);
    await use(context);
  },
  wallet: async ({ context }, use) => {
    const wallet = await fundedKeypair();
    await mockWallet(context, wallet);
    await use(wallet);
  },
  page: async ({ page, acceptTerms }, use) => {
    if (acceptTerms) await acceptTermsIn(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.text().includes("Content Security Policy"))
        errors.push(message.text());
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };
