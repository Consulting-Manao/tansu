import { Asset, nativeToScVal } from "@stellar/stellar-sdk";
import { Badge } from "../packages/tansu/src/index.ts";
import { expect, test } from "./helpers/app";
import { E2E_ENV } from "./helpers/env";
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

const XLM = Asset.native().contractId(
  E2E_ENV.PUBLIC_SOROBAN_NETWORK_PASSPHRASE,
);
// The root Stellar Registry registers itself under this name.
const REGISTRY = E2E_ENV.PUBLIC_STELLAR_REGISTRY_CONTRACT_ID;
const registryOutcome = (address: string, execute_fn: string) => ({
  outcomes: {
    approved: {
      description: "Approved: call the contract picked by its Registry name.",
      execution: {
        type: "contract",
        contract: { address, execute_fn, args: [] },
        registry_name: "registry",
      },
    },
  },
});

test("outcome calls land in their slots, typed, execute, and spend nothing of the maintainer", async ({
  page,
  wallet,
}) => {
  test.setTimeout(300_000);
  const name = uniqueName("calls");
  const proposer = await fundedKeypair();
  await registerProject(name, [wallet], {
    minVotingPeriod: 30,
    executeDelay: 1,
  });
  await Promise.all([join(wallet, "Maintainer"), join(proposer, "Proposer")]);
  await setBadges(wallet, name, wallet.publicKey(), [Badge.Developer]);

  await page.goto("/");
  await connectWallet(page);
  await page.goto(`/project/?name=${name}&tab=proposals`);
  await page.getByRole("button", { name: "Submit Proposal" }).click();
  await page.getByPlaceholder("Write the name").fill("Pay the auditor");
  await page
    .getByPlaceholder("Input your proposal description here...")
    .fill(
      "Pay the independent auditor once the review of the contracts is published.",
    );
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // An outcome calls a function with typed arguments, read from its spec.
  const addCall = async (outcome: string, fn: string, arg?: string) => {
    await page
      .getByRole("button", { name: `+ Add ${outcome} Outcome` })
      .click();
    const section = page.getByRole("region", { name: `${outcome} Outcome` });
    await section
      .getByPlaceholder("Write the description")
      .fill(`${outcome}: call ${fn}.`);
    await section.getByLabel("Contract Address").fill(XLM);
    await section.getByLabel("Function Name").selectOption(fn);
    if (arg) await section.getByLabel(/^id \(address\)/).fill(arg);
  };
  await addCall("Approved", "balance", proposer.publicKey());
  // A removed outcome is not submitted, even with a call filled in.
  await addCall("Rejected", "decimals");
  await page
    .getByRole("region", { name: "Rejected Outcome" })
    .getByRole("button", { name: "Remove" })
    .click();
  await addCall("Cancelled", "balance", wallet.publicKey());
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Rejected Outcome")).toHaveCount(0);
  await page.getByRole("button", { name: "Register Proposal" }).first().click();
  await expect(page.getByText("Your Proposal Is Live!")).toBeVisible({
    timeout: 120_000,
  });

  // On-chain: calls at their outcome's position, the gap filled with a call
  // that changes nothing, and addresses typed as addresses.
  const calls = await read.outcomeCalls(name, 0);
  expect(
    calls.map(({ address, execute_fn, args }: any) => [
      address,
      execute_fn,
      args.map((arg: any) => arg.type),
    ]),
  ).toEqual([
    [XLM, "balance", ["scvAddress"]],
    [XLM, "decimals", []],
    [XLM, "balance", ["scvAddress"]],
  ]);

  // The same calls execute: approving runs the typed call; a proposal whose
  // approved slot is the filler executes too. A call picked by a Registry
  // name is checked again at execution: the typed call's name now points to
  // another contract, the Registry call's still to its own.
  // The sole maintainer approves each one: its quorum opens execution at once
  // (governance.spec.ts votes through the page and executes at the deadline).
  const approve = async (id: number) => {
    await castVote(wallet, name, id, {
      tag: "PublicVote",
      values: [
        {
          address: wallet.publicKey(),
          weight: Badge.Developer,
          vote_choice: { tag: "Approve", values: undefined },
        },
      ],
    });
    return id;
  };
  const registryCall = {
    address: REGISTRY,
    execute_fn: "fetch_contract_id",
    args: [nativeToScVal("registry", { type: "string" })],
  };
  const typed = await approve(
    await createProposal(proposer, name, "Typed call", 3600, {
      outcomeContracts: calls,
      outcomes: registryOutcome(XLM, "balance"),
    }),
  );
  // Its outcomes.json, which anyone can write, holds no readable text.
  const filler = await approve(
    await createProposal(proposer, name, "Filler call", 3600, {
      outcomeContracts: [calls[1], calls[1], calls[2]],
      outcomes: { outcomes: { cancelled: { description: { en: "Stop" } } } },
    }),
  );
  const named = await approve(
    await createProposal(proposer, name, "Registry call", 3600, {
      outcomeContracts: [registryCall],
      outcomes: registryOutcome(REGISTRY, "fetch_contract_id"),
    }),
  );
  const registryCheck = {
    [typed]: `now points to ${REGISTRY}`,
    [named]: "still points to the contract this proposal calls",
  };
  for (const id of [typed, filler, named]) {
    await page.goto(`/proposal/?id=${id}&name=${name}`);
    if (id === filler)
      await expect(page.getByText("If cancelled")).toBeVisible();
    await page.getByRole("button", { name: "Execute proposal" }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const check = registryCheck[id];
    if (check) await expect(page.getByText(check)).toBeVisible();
    else await expect(page.getByText("Stellar Registry")).toHaveCount(0);
    // A moved name warns; it never stops the approved call.
    await page.getByRole("button", { name: "Execute Transaction" }).click();
    await expect
      .poll(async () => (await read.proposal(name, id))?.status.tag, {
        timeout: 120_000,
      })
      .toBe("Approved");
  }

  // An outcome that spends the XLM of whoever executes it is refused before
  // the wallet signs, even when the XLM would only be locked in Tansu.
  const spending = await approve(
    await createProposal(proposer, name, "Spending call", 3600, {
      outcomeContracts: [
        {
          address: XLM,
          execute_fn: "transfer",
          args: [
            nativeToScVal(wallet.publicKey(), { type: "address" }),
            nativeToScVal(E2E_ENV.PUBLIC_TANSU_CONTRACT_ID, {
              type: "address",
            }),
            nativeToScVal(1_000_000_000n, { type: "i128" }),
          ],
        },
      ],
    }),
  );
  await page.goto(`/proposal/?id=${spending}&name=${name}`);
  await page.getByRole("button", { name: "Execute proposal" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Execute Transaction" }).click();
  await expect(page.getByText("so it is not signed")).toBeVisible();
  expect((await read.proposal(name, spending))?.status.tag).toBe("Active");
});
