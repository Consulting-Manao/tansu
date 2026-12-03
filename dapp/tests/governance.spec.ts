import type { Keypair } from "@stellar/stellar-sdk";
import { Badge, type Vote } from "../packages/tansu/src/index.ts";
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

/** A project `maintainer` keeps, with a member who proposes. */
async function project(maintainer: Keypair, suffix: string) {
  const name = uniqueName(suffix);
  const proposer = await fundedKeypair();
  // Short periods: a proposal can end and be executed within the test.
  await registerProject(name, [maintainer], {
    minVotingPeriod: 30,
    executeDelay: 1,
  });
  await Promise.all([
    join(maintainer, "Maintainer"),
    join(proposer, "Proposer"),
  ]);
  return { name, proposer };
}

test("vote with a comment, then execute once the vote ended", async ({
  page,
  wallet,
}) => {
  test.setTimeout(240_000);
  const { name, proposer } = await project(wallet, "gov");
  await setBadges(wallet, name, wallet.publicKey(), [Badge.Developer]);
  const soon = await createProposal(proposer, name, "Ship the dark theme", 60);

  await page.goto("/");
  await connectWallet(page);

  // The maintainer approves it, with the weight of a Developer badge, and
  // explains why: a comment.md on IPFS, its CID kept with the ballot.
  const why = "The dark theme follows the device, as the design asked.";
  await page.goto(`/proposal/?id=${soon}&name=${name}`);
  await page.getByRole("button", { name: "Vote", exact: true }).click();
  await page.getByText("Approve", { exact: true }).click();
  await page.getByLabel("Explain your vote (optional)").fill(why);
  await page.getByRole("button", { name: "Vote", exact: true }).last().click();
  await expect(
    page.getByText("Your vote was submitted successfully."),
  ).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText("Weight: 10,000,000")).toBeVisible();
  await page
    .getByRole("button", { name: "Close", exact: true })
    .first()
    .click();
  await expect(page.getByText("Already voted", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Vote", exact: true }),
  ).toHaveCount(0);
  const comment = await read.voteComment(name, soon, wallet.publicKey());
  expect(await (await read.ipfs(comment!, "/comment.md")).text()).toBe(why);
  await expect(
    page.getByRole("region", { name: "Comments" }).getByText(why),
  ).toBeVisible();

  // Once its vote has ended, it is executed: approved.
  const endsAt = Number(
    (await read.proposal(name, soon))!.vote_data.voting_ends_at,
  );
  await expect
    .poll(() => Date.now() / 1000, { timeout: 120_000, intervals: [2_000] })
    .toBeGreaterThan(endsAt + 6);
  await page.goto(`/proposal/?id=${soon}&name=${name}`);
  await page.getByRole("button", { name: "Execute proposal" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Execute Transaction" }).click();
  await expect
    .poll(async () => (await read.proposal(name, soon))?.status.tag, {
      timeout: 120_000,
    })
    .toBe("Approved");
});

test("propose, remove a vote, revoke and veto", async ({ page, wallet }) => {
  test.setTimeout(240_000);
  const { name, proposer } = await project(wallet, "mod");
  await page.goto("/");
  await connectWallet(page);

  // A new proposal, stored on IPFS; its proposer abstains by default.
  await page.goto(`/project/?name=${name}&tab=proposals`);
  await page.getByRole("button", { name: "Submit Proposal" }).click();
  await page.getByPlaceholder("Write the name").fill("Fund a security audit");
  await page
    .getByPlaceholder("Input your proposal description here...")
    .fill(
      "We hire an independent auditor to review the Tansu contracts before the next release.",
    );
  for (const _ of ["outcomes", "duration", "review"]) {
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await page.getByRole("button", { name: "Register Proposal" }).first().click();
  await expect(page.getByText("Your Proposal Is Live!")).toBeVisible({
    timeout: 120_000,
  });
  // The project's first: ids count from 0.
  const created = 0;
  expect(await read.proposal(name, created)).toMatchObject({
    title: "Fund a security audit",
    proposer: wallet.publicKey(),
  });

  // The maintainer removes that vote, then revokes the proposal.
  await page.goto(`/proposal/?id=${created}&name=${name}`);
  await page.getByRole("button", { name: "Remove a vote" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Vote Removed")).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText("No votes yet")).toBeVisible();
  await page.getByRole("button", { name: "Revoke proposal" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Revoke proposal" })
    .click();
  await expect(page.getByText("Proposal Revoked")).toBeVisible({
    timeout: 120_000,
  });
  // Revoking deletes the proposal: its id is never reused.
  await expect(page.getByText("Proposal not found")).toBeVisible();
  expect(await read.proposal(name, created)).toHaveProperty("error");

  // A maintainer vetoes a proposal the vote approves: it stays on record,
  // rejected, with its reason.
  const unwanted = await createProposal(
    proposer,
    name,
    "Rename the project",
    3600,
  );
  await castVote(wallet, name, unwanted, {
    tag: "PublicVote",
    values: [
      {
        address: wallet.publicKey(),
        weight: 1,
        vote_choice: { tag: "Approve", values: undefined },
      },
    ],
  });
  await page.goto(`/proposal/?id=${unwanted}&name=${name}`);
  await page.getByRole("button", { name: "Veto proposal" }).click();
  const reason = "The name is part of a trademark claim.";
  await page.getByLabel("Reason").fill(reason);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Veto proposal" })
    .click();
  await expect(page.getByText("Proposal vetoed")).toBeVisible({
    timeout: 120_000,
  });
  // No vote, no tools: it is final.
  await expect(
    page.getByRole("list", { name: "Proposal" }).getByText("Vetoed"),
  ).toBeVisible();
  await expect(page.getByText(/^Vetoed by /)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Vote", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Veto proposal" })).toHaveCount(
    0,
  );
  expect((await read.proposal(name, unwanted))?.status.tag).toBe("Vetoed");
  const veto = await read.veto(name, unwanted);
  expect(veto.maintainer).toBe(wallet.publicKey());
  // The reason was uploaded once the veto landed, and the page links it.
  expect(await (await read.ipfs(veto.reason, "/reason.md")).text()).toBe(
    reason,
  );
  await expect(
    page.getByRole("link", { name: "Read the reason" }),
  ).toBeVisible();
});

test("a maintainer quorum executes a proposal while its vote runs", async ({
  page,
  wallet,
}) => {
  test.setTimeout(300_000);
  const name = uniqueName("quorum");
  const [second, proposer] = await Promise.all([
    fundedKeypair(),
    fundedKeypair(),
  ]);
  await registerProject(name, [wallet, second], {
    minVotingPeriod: 30,
    executeDelay: 1,
  });
  // An outsider proposes, for an hour: both maintainers' votes count, and
  // two of two reach the default threshold of 66%.
  const id = await createProposal(
    proposer,
    name,
    "Adopt a release checklist",
    3600,
  );
  for (const maintainer of [wallet, second]) {
    const approve: Vote = {
      tag: "PublicVote",
      values: [
        {
          address: maintainer.publicKey(),
          weight: 1,
          vote_choice: { tag: "Approve", values: undefined },
        },
      ],
    };
    await castVote(maintainer, name, id, approve);
  }

  await page.goto("/");
  await connectWallet(page);
  await page.goto(`/proposal/?id=${id}&name=${name}`);
  await expect(page.getByText("Open now: maintainer quorum")).toBeVisible();
  await expect(
    page.getByText("2 of 2 maintainers have voted, so this proposal can"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Execute proposal" }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByText("Executing ends the vote for everyone who has not voted yet."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Execute Transaction" }).click();
  await expect
    .poll(async () => (await read.proposal(name, id))?.status.tag, {
      timeout: 120_000,
    })
    .toBe("Approved");
  // Executed before its vote ended.
  const endsAt = Number(
    (await read.proposal(name, id))!.vote_data.voting_ends_at,
  );
  expect(Date.now() / 1000).toBeLessThan(endsAt);
});
