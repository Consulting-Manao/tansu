import { readFile } from "node:fs/promises";
import { Badge } from "../packages/tansu/src/index.ts";
import { encryptWithPublicKey } from "../src/utils/crypto";
import { expect, test } from "./helpers/app";
import {
  castVote,
  createProposal,
  fundedKeypair,
  join,
  read,
  registerProject,
  setBadges,
  uniqueName,
} from "./helpers/network";
import { connectWallet } from "./helpers/wallet";

test("anonymous voting: the key file is saved, ballots are checked, an invalid one is removed", async ({
  page,
  wallet,
}) => {
  test.setTimeout(300_000);
  const name = uniqueName("anon");
  const [proposer, rogue] = await Promise.all([
    fundedKeypair(),
    fundedKeypair(),
  ]);
  await registerProject(name, [wallet], {
    minVotingPeriod: 30,
    executeDelay: 1,
  });
  await Promise.all([
    join(wallet, "Maintainer"),
    join(proposer, "Proposer"),
    join(rogue, "Rogue"),
  ]);
  await setBadges(wallet, name, wallet.publicKey(), [Badge.Developer]);

  const next = page.getByRole("button", { name: "Next", exact: true });
  await page.goto("/");
  await connectWallet(page);

  // The first anonymous proposal sets up the project's key: the author must
  // save the key file and select it back before anything is signed.
  await page.goto(`/project/?name=${name}&tab=proposals`);
  await page.getByRole("button", { name: "Submit Proposal" }).click();
  await page
    .getByPlaceholder("Write the name")
    .fill("Elect the release manager");
  await page
    .getByPlaceholder("Input your proposal description here...")
    .fill(
      "Members elect the release manager for the next cycle in a secret ballot.",
    );
  await page.getByLabel("Enable anonymous voting").check();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download key file" }).click();
  const keyFile = await (await download).path();
  await next.click();
  // The refusal, not the panel's own advice.
  await expect(page.getByText("Download the anonymous key file")).toBeVisible();
  await page.getByLabel("Select the saved key file").setInputFiles(keyFile);
  await expect(page.getByText("Key file saved.")).toBeVisible();
  for (const _ of ["outcomes", "duration", "review"]) await next.click();
  await page.getByRole("button", { name: "Register Proposal" }).first().click();
  await page.getByRole("button", { name: "Sign setup" }).click();
  await expect(page.getByText("Your Proposal Is Live!")).toBeVisible({
    timeout: 180_000,
  });
  const { publicKey } = JSON.parse(await readFile(keyFile, "utf8"));
  expect((await read.anonymousConfig(name)).public_key).toBe(publicKey);

  // The key is read fresh: the next author is not offered a new one.
  await page.goto(`/project/?name=${name}&tab=proposals`);
  await page.getByRole("button", { name: "Submit Proposal" }).click();
  await page.getByLabel("Enable anonymous voting").check();
  await expect(page.getByText("Already configured.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download key file" }),
  ).toHaveCount(0);

  // An anonymous proposal: once the sole maintainer voted, it can be executed
  // while its vote runs (governance.spec.ts executes one at its deadline).
  const id = await createProposal(proposer, name, "Adopt the new logo", 3600, {
    publicVoting: false,
  });

  // The maintainer approves in secret and gets a receipt of the commitments.
  await page.goto(`/proposal/?id=${id}&name=${name}`);
  const reveal = page.getByRole("button", {
    name: "Reveal the anonymous votes",
  });
  await expect(reveal).toBeVisible();
  await page.getByRole("button", { name: "Vote", exact: true }).click();
  await page.getByText("Approve", { exact: true }).click();
  await page.getByRole("button", { name: "Vote", exact: true }).last().click();
  await expect(
    page.getByText("Your vote was submitted successfully."),
  ).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText("Vote Receipt")).toBeVisible();
  await expect(page.getByText(/^[0-9a-f]{192}$/)).toHaveCount(3);
  const receipt = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect((await receipt).suggestedFilename()).toBe(
    `tansu-vote-receipt-${name}-${id}.pdf`,
  );

  // A ballot sent straight to the contract that counts twice for approve. Its
  // commitments match its values, so only the tally can tell.
  const config = await read.anonymousConfig(name);
  const prefix = `${rogue.publicKey()}:${name}:${id}`;
  const encrypt = (values: bigint[]) =>
    Promise.all(
      values.map((v) =>
        encryptWithPublicKey(`${prefix}:${v}`, config.public_key),
      ),
    );
  const votes = [2n, 0n, 0n];
  const seeds = [11n, 22n, 33n];
  const cheat = async () =>
    castVote(rogue, name, id, {
      tag: "AnonymousVote",
      values: [
        {
          address: rogue.publicKey(),
          weight: 1,
          encrypted_votes: await encrypt(votes),
          encrypted_seeds: await encrypt(seeds),
          commitments: await read.commitments(name, votes, seeds),
        },
      ],
    });
  await cheat();
  const invalid = page
    .getByRole("alert")
    .filter({ hasText: "These ballots cannot count" });

  // While the vote is open, the maintainer follows it and removes the ballot.
  await page.goto(`/proposal/?id=${id}&name=${name}`);
  await reveal.click();
  await page.getByLabel("Choose key file").setInputFiles(keyFile);
  await expect(invalid).toContainText(rogue.publicKey());
  await invalid.getByRole("button", { name: "Remove" }).click();
  await expect(invalid).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByLabel("proof-ok")).toBeVisible();

  // The voter can vote again, and does the same.
  await cheat();

  // Executing tallies again: the ballot is flagged, and execution waits for
  // its removal.
  await page.goto(`/proposal/?id=${id}&name=${name}`);
  await page.getByRole("button", { name: "Execute proposal" }).click();
  await page.getByLabel("Choose key file").setInputFiles(keyFile);
  await expect(invalid).toContainText(rogue.publicKey());
  await expect(invalid).toContainText("It does not choose exactly one option.");
  await expect(next).toBeDisabled();
  await invalid.getByRole("button", { name: "Remove" }).click();
  await expect(invalid).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByLabel("proof-ok")).toBeVisible();
  await next.click();
  await page.getByRole("button", { name: "Execute Transaction" }).click();
  await expect
    .poll(async () => (await read.proposal(name, id))?.status.tag, {
      timeout: 120_000,
    })
    .toBe("Approved");
});
