# Operations runbook

This document describes how to configure and operate the Tansu Soroban contracts,
and how to respond to incidents. It covers `contracts/tansu` and
`contracts/registry-tansu-manager`. The dApp and the IPFS worker are only covered
where they affect on-chain operations.

## Networks and identities

The contract id of each network is stored in `deployments/tansu-<network>`. This file
is the source of truth, and every `make` target reads the id from it. The targets use
two variables:

- `network` selects the network. It defaults to `testnet`, so production actions must
  pass `network=mainnet` explicitly. There is no confirmation prompt.
- `admin` selects the signing identity of the Stellar CLI. It defaults to
  `tansu-admin-<network>`.

### Addresses

The keys that hold a role on each network, as the ledger records them. Secrets are
never listed here.

| Role on mainnet                                      | Address                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| Admin, the identity `tansu-admin-mainnet`            | `GAEAODW6YYDMCGWLYZEF2FOXZGXKRGO4JESEEPJUEW6JAZQWCH3AJT5D` |
| Admin, second key                                    | `GBMGZFAHF7IS4XTKMH5TMKDGEZL64GXOKCWX7QVMV3J67QDC4L7E5BFD` |
| Maintainer of the `tansu` project                    | `GD4FXNCYPQWNDWZYZZD4WFYYFTP466IKAKCZOYE5TPFTSSOZDA4QF3ER` |
| Owner of the dApp's domain (`PUBLIC_TANSU_OWNER_ID`) | `GD4FXNCYPQWNDWZYZZD4WFYYFTP466IKAKCZOYE5TPFTSSOZDA4QF3ER` |

| Role on testnet                                              | Address                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| Admin, the identity `tansu-admin-testnet`                    | `GCILP4HWE2QGEO4KUMOZ6S6J3A46W47EVCGZW2YPYCPH5CQF6EACNBCN` |
| Admin, second key                                            | `GBMGZFAHF7IS4XTKMH5TMKDGEZL64GXOKCWX7QVMV3J67QDC4L7E5BFD` |
| Maintainer of the `tansu` project, `tansu-admin-testnet`     | `GCILP4HWE2QGEO4KUMOZ6S6J3A46W47EVCGZW2YPYCPH5CQF6EACNBCN` |
| Maintainer of the `tansu` project, the identity `grogu`      | `GDKEVEDLMQALZ4CYRHLBCI7GJGWJNWZPWVXZPHGYPX6CS6EHBW3QDZIT` |
| Maintainer of the `tansu` project                            | `GBNKPTZ6LUVSJASJB7X57NMZD6E3JEF2JQDF6KQVFVRTMO45LKS6XLPE` |
| Maintainer of the `tansu` project                            | `GC53JCXZHW3SVNRE4CT6XFP46WX4ACFQU32P4PR3CU43OB7AKKMFXZ6Y` |
| Maintainer of the `tansu` project, `chimpdao-nft-admin-testnet` | `GA4XYBSCE6DE33YW5DAA6CHBE7VAFEMR5EIPAIJZKUBBAJQKXL2PLYC5` |
| Owner of the dApp's domain (`PUBLIC_TANSU_OWNER_ID`)         | `GCILP4HWE2QGEO4KUMOZ6S6J3A46W47EVCGZW2YPYCPH5CQF6EACNBCN` |

The admin threshold is 1 on both networks. The ledger is the reference; compare this
table with it after any change of admin or maintainer:

```bash
net=mainnet   # or testnet
stellar contract invoke --id "$(cat deployments/tansu-$net)" --network $net \
  --source-account tansu-admin-$net --send=no -- get_admins_config
stellar contract invoke --id "$(cat deployments/tansu-$net)" --network $net \
  --source-account tansu-admin-$net --send=no -- get_project \
  --project_key 37ae83c06fde1043724743335ac2f3919307892ee6307cce8c0c63eaa549e156
```

The contract also references external contracts:

| Reference        | Value                                                                                     | Set with                                         |
| ---------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Collateral asset | Native XLM asset contract: `stellar contract id asset --asset native --network <network>` | Constructor, fixed for the deployment            |
| Executor         | `tansu-executor`, deployed with `make executor_deploy`                                    | Constructor, then `set_executor` (admin)         |
| NQG contract     | stellar-membership, per project                                                           | `set_nqg_contract` (a maintainer of the project) |

The executor runs proposal outcomes, so that an outcome never acts with Tansu's
authority. It has no storage, no admin and no upgrade: it must never hold funds or
be given a role. To change it, deploy a new one and call `set_executor`.

When an NQG reference carries a WASM hash, `validate_contract` checks it when it is
set and before each use. A call fails if the contract at that address runs another
WASM.

## Roles

| Role               | Authority                                                                                                                                                                                                                                                       | Key custody                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Deployer           | Upload and deploy the WASM                                                                                                                                                                                                                                      | Dedicated key, used only for deployment |
| Admin              | `pause`, `set_executor`, the upgrade flow, `revoke_proposal` on any project, also while paused                                                                                                                                                                  | Hardware-backed, one key per admin      |
| Project maintainer | Everything scoped to one project: `commit`, `set_evidence`, `attest`, `set_badges`, `update_config`, `set_attestation_threshold`, `set_nqg_contract`, `anonymous_voting_setup`, `execute`, `remove_vote`, `revoke_proposal`, `veto`, conflict-of-interest lists | Chosen by each project                  |
| Proposer, voter    | `create_proposal`, `vote`                                                                                                                                                                                                                                       | End users                               |

The following rules apply to admins:

- The constructor makes the deployer the only admin, with a threshold of 1. Other
  admins and a higher threshold are added during the initial setup.
- The admin set only changes through an upgrade proposal, with
  `propose_upgrade(new_admins_config)`. There is no separate call to edit it.
- Accepting an upgrade requires the threshold of approvals. Cancelling it requires a
  single admin. An unplanned cancellation must therefore be investigated as a
  possible key compromise.
- Admin keys are hardware-backed. Stellar supports Shamir secret sharing through
  SEP-52, for instance with Trezor devices.
- To require several people for admin actions, use a single admin entry that is a
  Stellar account with native multisig. The in-contract threshold only applies to
  accepting upgrades; pausing, unpausing, cancelling an upgrade and `set_executor`
  each take one admin.

Mainnet identities are kept in the Stellar CLI secure store
(`stellar keys add <name> --secure-store`), never as a plaintext identity file, so
`make prepare` and `make funds` refuse `network=mainnet`. `grogu` is the default
throwaway testnet identity, the second maintainer of `make contract_register` off
mainnet; on mainnet, pass `maintainer2=<identity>`.

On the project side, any single maintainer can call `update_config`, which replaces
the maintainer list, `set_attestation_threshold` and `set_nqg_contract`. Projects
that need stronger guarantees make their maintainer a multisig account, keep the list
small and monitor the corresponding events.

## Release and verification

A release is built first, checked, and tagged last. The contracts are built from a commit
in a Stellar CLI container pinned by digest, the `image` of the Makefile. The checks run
on that build as a Radicle job of the commit. Only a build that passed is tagged and
published as signed Radicle artifacts. The published bundle is `release/<tag>/`, with the
WASMs, the SBOM and the provenance. A mainnet WASM is never built by hand outside this flow.

The scripts are the `.radicle` submodule (`git submodule update --init`), documented in
[`.radicle/README.md`](../.radicle/README.md). On top of what `make radicle_ci` needs, a
release needs a container engine, `jq`, and `rad-artifact` with its seeder
(`cargo install radicle-artifact radicle-artifact-node --locked`). Publishing on the
Stellar Registry also needs the `stellar registry` plugin
(`cargo install --locked stellar-registry-cli`).

The files of a release stay in `release/<tag>/` on the machine that built them, and git
ignores the folder. Elsewhere, they come from Radicle by the commit of the release, since
its tag is not a canonical reference (see below). `rad-artifact show <commit>` lists them
with their CIDs, and `rad-artifact download <commit> --cid <cid> -o <file>` writes one.

Anyone can rebuild the released commit with the same image on the same architecture
(`.radicle/release.sh build`). This commit is the `gitCommit` of the bundle's
`provenance.json`. Then `rad-artifact verify` checks the files, and the rebuilder can
attest them. The repository has one delegate today, so there is no second delegate's
attestation yet. The tag itself is in the namespace of the delegate who released.
`main` is the only canonical reference of the repository, so a clone from the seed has
the commit but not the tag.

A release is never built or tagged again, and a fix is a new version. The WASM carries
the SEP-58 build and source metadata (`bldimg`, `bldopt`, `source_sha256`) and a SEP-55
`source_repo`, which `stellar contract info meta` reads. SEP-55 only defines a GitHub
source, so a verifier that knows only GitHub does not follow the `radicle:` one.

The checks are the tests, clippy, the format and Trivy, for critical and high findings
in the tree and in the SBOM of the bundle. The upgrade test installs the release WASM,
and the tests of the registry manager run it. The other tests run the same commit
natively. The dApp journeys of `make e2e` check what only a deployed contract shows.
They build the contracts natively and deploy them on a local network.
`make radicle_e2e` runs them as a Radicle job, apart from `make radicle_ci`.

### Release run sheet

For a release that needs no data migration. One that does adds its steps around the
finalize and gets its own document. Set the release once, then every command is as
written; `admin` and `uploader` default to `tansu-admin-<network>`:

```bash
tag=v5.0.0 wasm=release/v5.0.0/tansu_v5.0.0.wasm network=mainnet
```

1. **Candidate.** Commit what must go in, since the build is the commit. The command
   pushes `main` to Radicle, builds both contracts into `release/<tag>/` and checks that
   build, as one Radicle job. Nothing is tagged. The build runs in Docker with 4 GiB, and
   `engine=apple-container` and `build_flags=` change that. Read the run and its log for
   the hashes, the number of tests, and the absence of findings. After a failure, fix,
   commit, move `release/<tag>/` away and run it again.

   ```bash
   make radicle_release_candidate tag=$tag
   rad-job show --pretty "$(git rev-parse HEAD)"
   ```

2. **Release**, once the candidate is good. The command tags `HEAD` with an annotated
   tag, pushes the tag to Radicle and publishes the bundle, which must be the build of the
   tagged commit. The Radicle release records the tag and takes its name as title. The
   seeder must run (`rad-artifact node status`, else `rad-artifact node start`), with a
   single `rad-artifact` on the `PATH` (`which -a rad-artifact`). If the publication
   stops midway, `.radicle/release.sh publish $tag` takes it up again.

   ```bash
   make radicle_release tag=$tag
   ```

3. **Propose.** Check the state first: [Checklist before a state change](#checklist-before-a-state-change),
   no active proposal that the new code could not finish, the XLM of the upload (about
   0.9 XLM per KB of code on mainnet: 78 XLM for v4). The command uploads, proposes and shows the proposal:
   its hash is the SHA-256 of the WASM, which the candidate printed and
   `release/<tag>/provenance.json` lists.

   ```bash
   make contract_propose_upgrade network=$network wasm=$wasm
   ```

4. **Finalize**, after `executable_at` (24 hours) and, with a threshold above 1,
   `make contract_approve_upgrade network=$network admin=<other-admin>`. It prints the
   hash of the code on-chain, which must be the same one, and the version.

   ```bash
   make contract_finalize_upgrade network=$network
   ```

5. **Open.** When the release changes what the dApp or the upload worker call, they are
   deployed before the contract is used again: pause before finalizing, check
   `https://ipfs.tansu.dev/health` and the dApp, then `make contract_unpause network=$network`.
6. **Declare.** The maintainer of the Tansu project records the commit, with the
   provenance and the SBOM as evidence. This needs `FILEBASE_TOKEN` in the environment,
   and `sign=--sign-with-lab` signs with a wallet. Then the author of the name publishes
   the hash of Tansu's WASM on the Stellar Registry, as `tansu`. Run it with
   `dry=--dry-run` first, which prints the fee. The fee is high when the registry's own
   entries are archived, as the call restores them. The Stellar CLI signs, since the
   registry plugin cannot use a key of the secure store. The executor is not published
   there. A version below the current one is refused, so versions are published in
   order. `admin=` is the maintainer of the Tansu project on mainnet (see
   [Addresses](#addresses)).

   ```bash
   make contract_declare_release tag=$tag network=$network admin=GD4FXNCYPQWNDWZYZZD4WFYYFTP466IKAKCZOYE5TPFTSSOZDA4QF3ER sign=--sign-with-lab
   make radicle_register wasm=$wasm tag=$tag network=$network
   ```

7. **Keep alive**, after the finalize and never before: the command extends the code
   the contract runs at that moment. The upload paid 120 days of the new code, and
   bringing it to 180 costs about half the upload again. See
   [Rent on mainnet](#rent-on-mainnet):

   ```bash
   make contract_extend network=$network
   ```

Record each transaction in the [record of admin actions](#record-of-admin-actions). Until
the finalize, `make contract_cancel_upgrade network=$network` drops the proposal; after
it, a rollback is a full upgrade to the previous hash, with its timelock.

## Initial setup

A new deployment follows these steps:

1. Add the network with `make prepare-network network=<network>`. Off mainnet,
   `make prepare` does it and generates the `grogu` and admin identities, and
   `make funds` funds them. On mainnet, add the identities by hand
   (`stellar keys add <name> --secure-store`).
2. Deploy the executor of the release with
   `make executor_deploy network=<network> executor_wasm=release/<tag>/tansu-executor_v<version>.wasm`.
   [Release and verification](#release-and-verification) says where the files of a
   release are.
3. Deploy the WASM of the release, `release/<tag>/tansu_v<version>.wasm`, with
   `make contract_deploy network=<network> wasm=<path>`. The constructor takes the
   admin, the native XLM asset contract as collateral and the executor. The deployment
   uses a fixed salt. Hence, deploying again with the same deployer key gives the same
   contract id and fails instead of creating a second contract.
4. Read the state back. `get_admins_config` must return the deployer as admin, and
   the contract must be paused, since the constructor ends by pausing it.
5. Add the other admins and raise the threshold with an upgrade proposal, see
   [Admin operations](#admin-operations).
6. Unpause with `make contract_unpause network=<network>` once every value read back
   matches the expected configuration.

A project weighted by NQG, such as a round of the SCF Public Goods Award, is set up
by one of its maintainers with
`make contract_set_nqg_contract network=<network> project_key=<hex> nqg=<contract id>`.
For a project run by a contract as its only maintainer (stellar-membership
promotions, the Registry manager), the founder sets NQG first and then hands the
project over with `update_config`.

Before a production deployment, the following is verified:

- the WASM hash matches the release artifact and its attestation,
- another delegate has rebuilt the release and attested its artifacts, once the
  repository has a second delegate (today it has only one),
- the admin addresses and the threshold are confirmed out of band,
- the collateral asset id matches the native asset contract of the target network.

## Governance operations

Admin and maintainer actions go through `make` targets that wrap
`stellar contract invoke`. Each target signs with a single identity, given by
`admin=`.

### Admin operations

```bash
make contract_get_upgrade_proposal network=mainnet
make contract_propose_upgrade network=mainnet wasm=<released-wasm>
make contract_approve_upgrade network=mainnet admin=<other-admin>
make contract_finalize_upgrade network=mainnet
```

`contract_propose_upgrade` uploads the WASM, proposes it and shows the proposal; it
passes no `new_admins_config`, so the admin set is kept (changing it is a direct call
with that argument). `contract_finalize_upgrade` accepts the proposal, then prints the
hash of the code on-chain and its version. The whole sequence of a release is the
[release run sheet](#release-run-sheet). To cancel a proposal instead, run
`make contract_cancel_upgrade network=mainnet`, or call the contract directly:

```bash
stellar contract invoke --source-account <admin> --network mainnet \
  --id "$(cat deployments/tansu-mainnet)" \
  -- finalize_upgrade --admin "$(stellar keys address <admin>)" --accept false
```

The contract enforces the following flow:

1. `propose_upgrade` records the new WASM hash and the optional admin set. Only one
   proposal exists at a time, and the proposer's approval is counted.
2. `approve_upgrade` adds an approval. An admin cannot approve twice, and the
   threshold is taken from the current admin set.
3. `finalize_upgrade` with `accept: true` needs enough approvals and the end of the
   `TIMELOCK_DELAY`. It applies the admin set, then the new WASM.
4. `finalize_upgrade` with `accept: false` cancels the proposal. Any admin can do
   it, at any time.

A new admin list must not contain the same address twice. Duplicates count once when
approving, which can make the threshold impossible to reach.

### Project operations

| Action                         | Who                            | Notes                                                                                                                                |
| ------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `commit`                       | Maintainer                     | Full commit hash, 40 or 64 hexadecimal characters                                                                                    |
| `set_evidence`                 | Maintainer                     | `make contract_set_evidence` records evidence for the Tansu project itself. Other projects call `tools/evidence/publish.sh` directly |
| `attest`, `revoke_attestation` | Maintainer, resp. the attester | Revocation is possible during `ATTESTATION_REVOCATION_WINDOW` and before finality                                                    |
| `set_attestation_threshold`    | Maintainer                     | A higher value applies at once, a lower one after the notice window                                                                  |
| `set_nqg_contract`             | Maintainer                     | Weights the project's votes with an NQG contract, or with badges again when cleared                                                  |
| `update_config`                | Maintainer                     | Replaces the maintainer list, metadata and governance settings                                                                       |
| `execute`                      | Maintainer                     | After `voting_ends_at` plus the project's execution delay                                                                            |
| `remove_vote`                  | Maintainer                     | Drops a vote from an active proposal                                                                                                 |
| `revoke_proposal`              | Maintainer or admin            | Deletes the proposal, leaves its ballots to expire, and keeps the proposer's deposit                                                 |
| `veto`                         | Maintainer                     | Rejects an active proposal whatever the votes are: it stays as `Vetoed`, runs no outcome, and the deposit is returned                |

The governance settings `min_voting_period` and `execute_delay` change in two ways.
A change that only lengthens them applies immediately. A change that shortens one of
them waits for a notice window equal to the current `min_voting_period` plus
`execute_delay`. Proposals keep the execution delay they had when they were created.

A higher attestation threshold applies immediately. A lower one waits for the same
notice window, and `AttestationThresholdSet.activates_at` says when it applies.

### Checklist before a state change

- `network=mainnet` is passed and the network passphrase is the expected one.
- The contract id read from `deployments/tansu-mainnet` is the expected one.
- The address of the signing identity is confirmed out of band.
- The signer's admin or maintainer role is read on-chain.
- The simulation is reviewed, including the decoded arguments.
- For an upgrade, the WASM hash matches the release artifact and its attestation.
- For an upgrade, the WASM hash of the previous release is at hand.

### Registry manager

`registry-tansu-manager` is deployed with `__constructor(tansu, project_key, registry)`.
It has no admin and no upgrade path, so these three values are fixed. Changing one of
them means deploying a new manager and moving the project's maintainer entry to it.

The manager must be a maintainer of the Tansu project it names. It then signs the call
given by the single outcome of an approved proposal. Hence, the outcome of every
proposal on that project is reviewed before voting ends, and not only its
description.

The scripts `contracts/registry-tansu-manager/e2e-*.sh` exercise a manager on testnet.

## Upgrade and pause

`pause` stops every state-changing call and leaves reads available. It can be called
again while the contract is already paused. The upgrade calls do not check it: a paused
contract is proposed to, approved and finalized like any other.

An upgrade is three calls: `propose_upgrade` with the hash of the new WASM,
`approve_upgrade` by other admins where the threshold asks for it, and `finalize_upgrade`
once the timelock is over. The commands (`make contract_propose_upgrade`, `contract_approve_upgrade`,
`contract_finalize_upgrade`) are in the [release run sheet](#release-run-sheet), and what
the contract enforces in [Admin operations](#admin-operations).

For an upgrade:

- pause first when the upgrade fixes an emergency,
- check that existing on-chain state satisfies any new validation rule, for instance
  that no project has more maintainers than a new maximum allows,
- verify the executable hash on-chain after finalizing,
- keep the previous WASM hash for a rollback. A rollback is a full upgrade, with its
  timelock.

## State and TTL

The contract does not extend the TTL of its entries. An archived entry is restored
automatically by the next transaction that touches it, which pays the restoration.
This also applies to the contract instance and the contract code. Reads keep working:
a simulation reads archived entries from the archive. On 2026-11-07, `get_projects`
returned the 10 mainnet projects while 7 of their entries were archived.

Data entries are paid by the transactions that use them. The maintainers extend the
code and the instances, which every call needs. Extending them from the contract was
considered and left out. Tansu sees about one write a week outside the quarterly votes,
so each write would have to pay about 1 XLM to cover the code.

An entry can be extended by hand with the Stellar CLI:

```bash
stellar contract extend \
  --id "$(cat deployments/tansu-mainnet)" \
  --network mainnet \
  --source-account <identity> \
  --ledgers-to-extend <ledgers>
```

Without `--key` or `--key-xdr`, the command extends the contract instance. For a
persistent entry, add `--durability persistent` and the entry key. The transaction is
simulated and checked before submission.

### Rent on mainnet

An entry lives at most 3,110,400 ledgers (about 180 days) after an extension, so the
code and the instances need two extensions a year. A new or restored persistent entry
pays the minimum of 2,073,600 ledgers (about 120 days). Computed on 2026-11-07 from the
network settings:

| Entry                | XLM per 180 days | XLM per year |
| -------------------- | ---------------- | ------------ |
| Tansu code (90.3 KB) | 118.5            | 240.3        |
| Executor code        | 2.1              | 4.3          |
| Tansu instance       | 0.16             | 0.32         |
| Executor instance    | 0.03             | 0.05         |
| **Total**            | **120.8**        | **245.0**    |

Persistent data costs 0.26 XLM per KB per 180 days, temporary data half of it.
Restoring an archived entry costs about 0.17 XLM per KB, for 120 days. Expired code is
restored by the next caller in the same way, for about 79 XLM, so extend it before.

Code pays on its size once parsed, not on its WASM size. The network adds the memory
cost of the parsed module to the WASM size, then divides the rent by 3. For Tansu this
is 1.42 MB, and 76% of it comes from the 21,038 WASM instructions. Hence, 1,000
instructions fewer save about 4.2 XLM per 180 days.

Rent is at the network minimum while the live Soroban state is below 2 GB (1.62 GB on
2026-11-07). Above it, rent rises linearly up to 10 times at 3 GB. A simulation adds
15% to the rent as a margin and the unused part is refunded. The charge is therefore
13% below what a simulation shows.

Extend the contract code and instance, and the executor's too (its own id and wasm
hash): `make contract_extend network=mainnet` does the four, to the maximum. Data entries
are left to the transactions that use them. By hand:

```bash
stellar contract extend --id "$(cat deployments/tansu-mainnet)" --network mainnet \
  --source-account <identity> --ledgers-to-extend 3110400
stellar contract extend --wasm-hash <hash> --network mainnet \
  --source-account <identity> --ledgers-to-extend 3110400
```

Read the TTLs first with `stellar ledger entry fetch` (`liveUntilLedgerSeq`). To see the
cost, pipe the command with `--build-only` into `stellar tx simulate --network mainnet
--source-account <identity>`. `--build-only` alone does not simulate.

An upgrade uploads a new code entry, which pays its first 120 days (78.01 XLM for v4, on
2026-11-12). The rent left on the old code is lost. Hence, extend the code after an upgrade and
not before, and time the upgrade close to the old code's expiry. The old code must still
be live when `finalize_upgrade` runs. The upgrade does not extend the instance.

Status on 2026-11-07, ledger 65,351,521: instance expires at 66,740,745 (about 26
January 2027), code at 66,810,899, the executor's code and instance at about the same
(30 January). Extending the code to the maximum then costs about 63 XLM, the instances
and the executor code about 1.2 XLM. The v4 code, uploaded on 2026-11-12, lives until
ledger 67,520,383 (about 12 March 2027); extending it to the maximum then simulated at
44.9 XLM. The v3 code is left to expire once v4 runs.

Instance storage holds the pause flag, the admin set, the pending upgrade, the
collateral asset and the executor. Persistent storage holds projects,
members, badges, commits, evidence, proposals with their voters and tallies,
conflict-of-interest lists and attestations. The first write to a dormant project costs
more than usual, and scripted operations must budget for it.

Each ballot is a temporary entry, paid by the voter until 14 days after the earliest
execution of its proposal (`BALLOT_GRACE`), then deleted: a vote costs about 0.04 XLM on
mainnet instead of the 120-day persistent minimum (0.48 XLM). An anonymous proposal
must be executed before its ballots expire: the tally is decrypted from them. If it
cannot, extend them first with `stellar contract extend --durability temporary
--key-xdr <ballot key> --ledgers-to-extend <n>`. The ballots written before v4
were persistent and v4 does not read them, those of executed proposals included:
`get_proposal` returns these proposals without votes.

A round is checked off chain, then executed, with one script. For each proposal it
reads the ballots and the sums the contract keeps, and redoes the arithmetic locally:
each anonymous ballot is opened with the project's key file and must be bound to its
voter, project and proposal, choose one option and match its commitments on chain (a
ballot that does not is named); the weighted ballots must add up to the sums on chain;
the tallies and seeds of the valid ballots must open those sums, as `execute` checks
them; an executed proposal's status must be the outcome of its tallies. Public votes are
summed and compared with the tallies on chain. Without a signer, nothing is sent:

```bash
uv run tools/tally.py --project stellarpgq4 --network mainnet --proposal-ids 0-23 \
  --key-file stellarpgq4.json
```

With `--source`, a Stellar CLI identity, each active proposal whose vote has ended and
whose checks pass is then executed, one `stellar contract invoke` after the other. A
maintainer who signs with a wallet gives the address and `--sign-with lab` (or
`ledger`). Executed proposals are not sent again, so the run can be repeated after a
failure. A proposal with outcome calls is listed as not executed: its author chose
these calls, and the CLI signs whatever they ask of the maintainer. It is executed in
the dApp, which refuses a call that asks for the maintainer's authorization. A ballot
that cannot count must be removed (`remove_vote`, or Remove on the proposal page in
the dApp) before its proposal can be executed.

Once a round is executed, save its ballots before they expire. The script writes one
JSON line per proposal of the project, as `get_proposal` returns it, readable and as XDR:

```bash
uv run tools/export_ballots.py --project stellarpgq4 --network mainnet > stellarpgq4.jsonl
```

The addresses that voted on a proposal stay in one persistent entry, which each vote
rewrites and grows by 44 bytes. A proposal takes at most 1,000 votes, 44 KB of the
64 KiB a ledger entry holds; at most 500 of them weigh 1. `get_proposal` returns every
live ballot and `proof` sums them: these are reads, and a simulation enforces only the
400 million instructions and 40 MiB of a transaction. `proof` passes that limit at
about 37 anonymous ballots, so the dApp checks the tally in the browser instead.

Limits and delays are constants in `contracts/tansu/src/types.rs`,
`contract_dao.rs` and `contract_versioning.rs`:

| Constant                                                               | Meaning                                                    |
| ---------------------------------------------------------------------- | ---------------------------------------------------------- |
| `TIMELOCK_DELAY`                                                       | Upgrade timelock, and default execution delay of proposals |
| `MIN_VOTING_PERIOD`, `MAX_VOTING_PERIOD`                               | Bounds of a proposal's voting period                       |
| `MAX_VOTES_PER_PROPOSAL`, `MAX_DEFAULT_WEIGHT_VOTES`                   | Votes on a proposal, and how many of them weigh 1          |
| `MAX_PROPOSALS_PER_PAGE`                                               | Storage layout of proposals                                |
| `MAX_EVIDENCE`                                                         | Evidence entries kept per project, commit and kind         |
| `MAX_ATTESTATIONS`, `MAX_MAINTAINERS`                                  | Attestations kept per target, maintainers per project      |
| `DEFAULT_FINALITY_THRESHOLD_PERCENT`, `MIN_FINALITY_THRESHOLD_PERCENT` | Default and lowest attestation threshold                   |
| `ATTESTATION_REVOCATION_WINDOW`                                        | Delay to revoke an attestation                             |
| `REGISTER_COLLATERAL`, `PROPOSAL_COLLATERAL`                           | Deposits to register a project and to create a proposal    |

## Monitoring

The events emitted by the contract are defined in `contracts/tansu/src/events.rs`.
Read them with the RPC `getEvents` method, filtered on the contract id, for example
`stellar events --network mainnet --id <tansu contract id> --start-ledger <ledger>`.

Watch these events:

| Event                                                 | Reason                                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| `ContractPaused`                                      | Any change of the pause state                                                    |
| `UpgradeProposed`, `UpgradeApproved`, `UpgradeStatus` | Every upgrade step, including cancellations                                      |
| `ContractUpdated`                                     | Change of the executor                                                           |
| `NqgContractSet`                                      | Change of a project's NQG contract                                               |
| `ProjectConfigUpdated`                                | Change of a project's maintainers or metadata                                    |
| `ProjectGovernanceUpdated`                            | Change of voting period or execution delay. `activates_at` gives when it applies |
| `AttestationThresholdSet`                             | Change of a project's finality threshold                                         |
| `ProposalExecuted` with status `Malicious`            | A proposal was revoked                                                           |
| `VoteRemoved`                                         | A maintainer removed a vote                                                      |
| `ProposalVetoed`                                      | A maintainer vetoed a proposal; carries the CID of the reason                    |

Also worth watching:

- proposals still active after `voting_ends_at` plus the execution delay. Either
  nobody executed them, or execution fails,
- the XLM balance of the contract. Registration deposits accumulate, while proposal
  deposits leave again on execution,
- the TTL of entries of dormant projects.

Events contain values supplied by the caller, such as titles, CIDs and addresses.
Amounts, assets and contract targets are therefore checked against on-chain state and
not taken from the event.

### Record of admin actions

Every mainnet admin action is recorded with the action, the signing address, the
transaction hash, a Stellar.Expert link and the state read back after submission.
Only verified outcomes are recorded. When a submission result is unclear, the
transaction is looked up by hash and its `status` field is read. The diagnostic events
of a Soroban transaction can contain the word `Error` even when it succeeded.

| Date (UTC)       | Action                                  | Signer          | Transaction                                                                                                                    | Read back                                                    |
| ---------------- | --------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| 2026-11-12 21:46 | Upload of the v4.0.0 WASM (78.01 XLM)   | `GAEAODW6…JT5D` | [`a0d73538…bf46`](https://stellar.expert/explorer/public/tx/a0d73538b01977ff3d4b6569394dc4937780a05e3d1abafc1845587388f1bf46) | code `0c254b05…4984` on the ledger                           |
| 2026-11-12 21:46 | `propose_upgrade` to v4.0.0             | `GAEAODW6…JT5D` | [`d4a6af54…0f25`](https://stellar.expert/explorer/public/tx/d4a6af54873eb012a5077fde05ab6d969a1d894853db50716965c90d68260f25) | `get_upgrade_proposal`: that hash, executable 2026-11-13 21:46 |
| 2026-11-12 22:05 | `tansu` 4.0.0 on the Stellar Registry (37.22 XLM, all rent: the call restored the registry's archived code and instance) | `GAEAODW6…JT5D` | [`c5ae0ed9…1267`](https://stellar.expert/explorer/public/tx/c5ae0ed97e15424e8f9f3ed8e94db1d54ce1c8c68614f32e122b3d1364ff1267) | `fetch-hash tansu --version 4.0.0`: `0c254b05…4984`, current version 4.0.0 |

## Incident response

### Unexplained state change

1. Pause the contract if the extent of the change is unknown:
   `make contract_pause network=mainnet`.
2. Read `get_admins_config` and `get_upgrade_proposal`.
3. Review the recent transactions authorized by admins.
4. Unpause once the state is understood and corrected:
   `make contract_unpause network=mainnet`.

### Admin key compromise

1. Pause the contract with another admin key:
   `make contract_pause network=mainnet admin=<other-admin>`.
2. Cancel any pending upgrade proposal with `finalize_upgrade(accept: false)`:
   `make contract_cancel_upgrade network=mainnet admin=<other-admin>`.
3. Propose a new admin set with `propose_upgrade`. The compromised key can cancel
   this proposal during the timelock, and each one that follows: several single-key
   admins cannot remove one of them against its will. With one admin entry that is a
   multisig account, its signers are changed on the account itself, with no upgrade.
4. Review every transaction authorized by admins since the suspected compromise.

### Maintainer key compromise

Admins cannot edit a project's maintainer list. The available actions are:

1. Pause the contract if the damage is ongoing and significant
   (`make contract_pause network=mainnet`).
2. Revoke malicious proposals with `revoke_proposal`, which admins can call on any
   project.
3. Use a remaining maintainer key for `update_config`, `remove_vote` or `set_badges`.

If the attacker replaced the whole maintainer list, the project cannot be recovered.
It has to be registered again under a new name, since the project key is derived from
the name.

### Faulty deployment or upgrade

1. Pause the contract: `make contract_pause network=mainnet`.
2. Propose an upgrade to the previous WASM and complete the approval flow:
   `make contract_propose_upgrade network=mainnet wasm=<the previous release's WASM>`,
   which uploads nothing again while that code is still on the ledger, then
   `make contract_finalize_upgrade network=mainnet` after the timelock.
3. Check the main reads, such as `get_admins_config`, `get_project`, `get_commit` and
   `get_attestation_finality`, before unpausing.

### Faulty external contract

- NQG. If a project's NQG contract returns wrong values, a maintainer of the project
  points `set_nqg_contract` to a correct contract, or clears it to use badges.
- Collateral asset. It is fixed at deployment. If its transfers fail, `register`,
  `create_proposal` and `execute` fail with `CollateralError`; pause the contract.
- Executor. If outcome calls fail because of the executor, deploy a new one
  (`make executor_deploy network=mainnet executor_wasm=<path>`) and point Tansu at it
  (`make contract_set_executor network=mainnet`).
- Outcome contract. If an approved proposal's outcome keeps failing, the proposal
  cannot be executed. `veto` closes it and returns the proposer's deposit; `revoke_proposal` closes it and keeps it.
  When the proposer is not at fault, the decision and any off-chain compensation are
  recorded.

## Related documents

- [`CONTRIBUTING.md`](../CONTRIBUTING.md): development, and the deployments of the
  dApp and the website
- [`dapp/workers/ipfs-delegation/README.md`](../dapp/workers/ipfs-delegation/README.md):
  the upload worker and its deployment
- [`.radicle/README.md`](../.radicle/README.md): the CI and release scripts
- [`tools/evidence/README.md`](../tools/evidence/README.md): publishing evidence
- `website/docs/developers/`: architecture, governance, membership, evidence and code
  finality
