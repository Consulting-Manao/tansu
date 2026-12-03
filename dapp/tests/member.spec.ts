import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acceptTermsIn, expect, routeIpfs, test } from "./helpers/app";
import { read } from "./helpers/network";
import { connectWallet, mockWallet } from "./helpers/wallet";

/** A 1×1 PNG. */
const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("join with a picture and a git identity, then edit the profile", async ({
  browser,
  page,
  wallet,
}) => {
  test.setTimeout(300_000);
  // An SSH key made by ssh-keygen, as a developer has one.
  const keyFile = join(mkdtempSync(join(tmpdir(), "tansu-e2e-")), "id_ed25519");
  execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", keyFile]);

  await page.goto("/");
  await connectWallet(page);
  await page.getByRole("link", { name: "Open user profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Not a member yet" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Join Tansu" }).click();
  await page.getByPlaceholder("Enter your name").fill("Ada");
  await page
    .getByPlaceholder("Tell us about yourself...")
    .fill("Writes Soroban contracts.");
  await page
    .getByRole("dialog")
    .locator('input[type="file"]')
    .setInputFiles({ name: "ada.png", mimeType: "image/png", buffer: PICTURE });
  await expect(page.getByAltText("Profile preview")).toBeVisible();

  // The git handle is proven with an SSH signature over the member address.
  await page
    .getByRole("button", { name: "+ Link Git Handle (optional)" })
    .click();
  await page
    .getByRole("button", { name: "Link Git Handle", exact: true })
    .click();
  await page.getByText("Custom", { exact: true }).click();
  await page.getByLabel("Provider name").fill("codeberg");
  await page.getByLabel("Username").fill("ada");
  await page
    .getByLabel("SSH public key")
    .fill(readFileSync(`${keyFile}.pub`, "utf8"));
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Its private key file").fill(keyFile);
  // The command the page prints signs, with the developer's own ssh-keygen.
  const command = await page.getByLabel("Signing command").textContent();
  const signature = execSync(command!, { shell: "/bin/bash" }).toString();
  const verify = page.getByRole("button", { name: "Verify Signature" });
  await page.getByLabel("Signature").fill(Buffer.alloc(64).toString("base64"));
  await verify.click();
  await expect(page.getByRole("alert")).toContainText(
    "Signature verification failed",
  );
  await page.getByLabel("Signature").fill(signature);
  await verify.click();
  await expect(page.getByText("Git key signature checked")).toBeVisible();

  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.getByText("Welcome aboard!")).toBeVisible({
    timeout: 120_000,
  });
  expect(await read.member(wallet.publicKey())).toMatchObject({
    git_identity: "codeberg:ada",
  });

  // The member's page reads the new member from the chain.
  await page.getByRole("link", { name: "Open user profile" }).click();
  await expect(page).toHaveURL(/\/member\/\?address=/);
  await expect(page.getByText("codeberg:ada")).toBeVisible();
  // Codeberg does not list keys to check: the identity is self-declared.
  await expect(page.getByText("Self-declared")).toBeVisible();
  await expect(page.getByText("Writes Soroban contracts.")).toBeVisible();
  // The on-chain activity is its own tab, as wide as the page: the join is its
  // first row (the page keeps the tab in `?tab=`).
  await page.getByRole("tab", { name: /On-chain activity/ }).click();
  await expect(page).toHaveURL(/tab=activity/);
  await expect(page.getByText(/added member/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Profile" }).click();

  // A new name: the picture and the git identity stay. The picture moves
  // through the gateway, which takes a while to serve a new file.
  const joined = (await read.member(wallet.publicKey()))!.meta;
  await read.ipfs(joined, "/profile-image.png");
  await page.getByRole("button", { name: "Edit Profile" }).click();
  await page.getByPlaceholder("Enter your name").fill("Ada Lovelace");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("Profile updated!")).toBeVisible({
    timeout: 120_000,
  });
  const member = (await read.member(wallet.publicKey()))!;
  expect(member.meta).not.toBe(joined);
  expect(member.git_identity).toBe("codeberg:ada");
  expect(await (await read.ipfs(member.meta, "/profile.json")).json()).toEqual({
    name: "Ada Lovelace",
    description: "Writes Soroban contracts.",
    social: "",
    image: "profile-image.png",
  });
  const picture = await read.ipfs(member.meta, "/profile-image.png");
  expect(Buffer.from(await picture.arrayBuffer())).toEqual(PICTURE);

  // Another device reads the profile from IPFS: meanwhile the page shows
  // what the chain says, and Edit waits.
  const device = await browser.newContext();
  await routeIpfs(device);
  await mockWallet(device, wallet);
  await acceptTermsIn(device);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await device.route("**/profile.json", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  const other = await device.newPage();
  await other.goto(new URL("/", page.url()).href);
  await connectWallet(other);
  await other.getByRole("link", { name: "Open user profile" }).click();
  await expect(other.getByText("codeberg:ada")).toBeVisible();
  await expect(other.getByText("Loading profile…")).toBeVisible();
  const edit = other.getByRole("button", { name: "Edit Profile" });
  await expect(edit).toBeDisabled();
  release();
  await expect(other.getByText("Ada Lovelace")).toBeVisible();
  await expect(edit).toBeEnabled({ timeout: 30_000 });
  await device.close();
});
