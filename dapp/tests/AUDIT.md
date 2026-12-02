# dApp test audit

The purpose of this cleanup is less repeated work and clearer failure signals.
Test count alone is not a target: a table can expose previously hidden input
cases as individual tests without adding new setup. No test is skipped to meet
a runtime target. The operational vote exporter is outside test discovery.

## Unit coverage decisions

Every file discovered by the dApp Vitest configuration is listed below. Paths
are relative to `tests/unit/` and end in `.test.ts`. Worker and contract suites
have their own configurations and are not removed by this dApp cleanup.

| File                                   | Decision                    | Purpose / replacement                                                                                                                                                                                                                                                               |
| -------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/nidoModule`                | Keep                        | Relayed transaction hashes and signed envelopes are different wallet responses; neither is exercised by GHOSTSIG.                                                                                                                                                                   |
| `components/voteReceiptPdf`            | Keep                        | Actual PDF output must contain complete anonymous values and exclude them for public receipts; UI download alone cannot prove this.                                                                                                                                                 |
| `constants/outcomeTemplates`           | Consolidate                 | One exact choice/order assertion replaces count, unique-ID and vacuous filtering checks. Validate content with the real form rule; retain registry call arguments and exact pre-fill labels.                                                                                        |
| `contracts/soroban_tansu`              | Keep                        | Account versus smart-account transaction source and fee configuration.                                                                                                                                                                                                              |
| `schemas/validation`                   | Consolidate                 | The URL matrix lives in editLinkFunctions; retain form required/invalid messages here. Exercise string rules through both public validators with exact errors; keep raw non-string/coercion rejection at the exported schema boundary.                                              |
| `service/ContractIntrospectionService` | Keep                        | Executor simulation, authorization refusal and target-specific ABI/error decoding need isolated failure cases.                                                                                                                                                                      |
| `service/ContributionMetricsService`   | Keep                        | Pagination limits, partial results, bot filtering and metric calculations beyond the browse journey.                                                                                                                                                                                |
| `service/EvidenceService`              | Keep                        | Evidence kind/history decoding and contract-error propagation.                                                                                                                                                                                                                      |
| `service/OnChainActivityService`       | Strengthen                  | Keep filtering and operation decoding; require the exact registered project key instead of a truthy value.                                                                                                                                                                          |
| `service/ProposalBatch`                | Keep                        | Ledger batching, live ballot decoding and final-proposal cache policy.                                                                                                                                                                                                              |
| `service/ProposalQueries`              | Keep                        | Timing defaults, stricter/looser rule activation and encoded outcome arguments.                                                                                                                                                                                                     |
| `service/ProposalService`              | Consolidate                 | One markdown-read contract covers proposal, discussion and summary paths, missing files and failures; optional-file whitespace stays explicit. Remove the duplicate absent-outcome-contract test; retain chain precedence, filler slots, legacy/tree formats and Registry metadata. |
| `service/RepositoryMetadataService`    | Keep                        | Provider response decoding, encoding, retry eligibility and Radicle fallback differ from URL parsing. Its retry delay is overridden, so the test proves attempts, not backoff timing.                                                                                               |
| `service/StellarRegistryService`       | Consolidate                 | Check network configuration during the existing successful lookup; use a fake clock for the real retry path and retain the three-attempt assertion.                                                                                                                                 |
| `service/TxService`                    | Keep                        | Signing authorization, confirmation uncertainty, upload recovery and donation failure boundaries cannot be replaced by happy-path E2E.                                                                                                                                              |
| `service/VotingPower`                  | Keep                        | Token balance and badge weight select distinct on-chain methods.                                                                                                                                                                                                                    |
| `service/queryClient`                  | Keep                        | Persistence, byte revival, build invalidation and failed-write refetching.                                                                                                                                                                                                          |
| `service/walletService`                | Keep                        | Funding prompts and smart-account behavior are not interchangeable.                                                                                                                                                                                                                 |
| `utils/anonymousVoting`                | Keep                        | Known on-chain commitment vectors, invalid ballots, modular sums and seed bounds.                                                                                                                                                                                                   |
| `utils/anonymousVotingCsv`             | Keep                        | Escaping and full-size numeric values in exported ballots.                                                                                                                                                                                                                          |
| `utils/buildMessage`                   | Keep                        | Known account and contract fixtures pin the Rust/TypeScript signing byte contract.                                                                                                                                                                                                  |
| `utils/contentHashes`                  | Keep                        | CID/hash formats, invalid inputs and form error messages are distinct boundaries.                                                                                                                                                                                                   |
| `utils/contractErrors`                 | Keep                        | Missing records versus failed reads, simulation errors and target-specific messages.                                                                                                                                                                                                |
| `utils/contractOption`                 | Keep                        | Optional contract values, token units and u32 voting-weight cap.                                                                                                                                                                                                                    |
| `utils/countVoterProposalStats`        | Keep                        | Active/voted categorization and disconnected-wallet behavior.                                                                                                                                                                                                                       |
| `utils/crypto`                         | Consolidate                 | Replace key-length checks and repeated ASCII/numeric round trips with a UTF-8 ballot using imported whitespace keys. Keep empty-message and wrong-key rejection; the latter also catches identical generated key pairs.                                                             |
| `utils/earlyExecution`                 | Keep                        | Maintainer quorum and normal-deadline boundaries.                                                                                                                                                                                                                                   |
| `utils/editLinkFunctions`              | Consolidate                 | A single provider/reference matrix tests parser, predicate and normalizer together. Preserve encoded paths, ports, SCP syntax, Radicle seeds and malformed references; remove repeated matrices in wrapper tests.                                                                   |
| `utils/extractConfigData`              | Keep                        | Untrusted TOML types, defaults, chain repository authority and Radicle aliases.                                                                                                                                                                                                     |
| `utils/formatTimeFunctions`            | Strengthen                  | Replace substring checks with exact output. Hold month/day/year constant in turn to detect a broken Today condition; retain UTC/local distinction and countdown rounding boundaries.                                                                                                |
| `utils/historyArt`                     | Share setup                 | Reuse the same 100 seeded sequences and paths per viewport across invariant checks. Keep all seeds, independent repeated-call determinism and fixed-path fallback.                                                                                                                  |
| `utils/ipfsFunctions`                  | Strengthen                  | Keep CAR packing, gateway failure classification, timeout/miss behavior and upload-health checks. Hold the filename fixed when comparing CIDs so the assertion actually proves content affects the hash.                                                                            |
| `utils/ipfsMissCache`                  | Keep                        | Cross-tab persistence, expiry, bounded size and unavailable/corrupt storage.                                                                                                                                                                                                        |
| `utils/markdown`                       | Keep                        | HTML allowlist bypasses, relative paths and malformed content are security regressions.                                                                                                                                                                                             |
| `utils/orderProposalsForVoter`         | Keep                        | Stable visitor ordering while voting, final/in-progress groups and unavailable storage.                                                                                                                                                                                             |
| `utils/projectKey`                     | Remove redundant cases      | Keep both known contract hash vectors; remove repeated case/length assertions and the test comparing the same lowercase input with itself.                                                                                                                                          |
| `utils/proposalOutcomes`               | Keep                        | Slot alignment, filler calls, saved Registry names and majority rules.                                                                                                                                                                                                              |
| `utils/retry`                          | Consolidate                 | One fake-clock success sequence proves attempts and actual delay boundaries; failure cases prove exhaustion and last-error identity, including zero retries. Remove real sleeps and redundant recovery cases.                                                                       |
| `utils/serviceWorker`                  | Keep                        | Worker events and cross-tab activation need direct event coverage in addition to a real deployment.                                                                                                                                                                                 |
| `utils/sshSignature`                   | Remove redundant assertions | Keep exact decoded bytes and malformed inputs; exact equality already proves length/non-null. The first cleanup removed an identical padded-input case.                                                                                                                             |
| `utils/tansuToml`                      | Keep                        | Round-trip data preservation, principal matching, Radicle seed handling and form validation.                                                                                                                                                                                        |
| `utils/terms`                          | Keep                        | Version changes and blocked storage cannot all be established by the initial browser acceptance flow.                                                                                                                                                                               |
| `utils/urls`                           | Keep                        | Explorer routes for accounts, smart contracts and transactions.                                                                                                                                                                                                                     |
| `utils/version`                        | Strengthen                  | Keep offline/malformed responses and reload recovery; strengthen polling to require actual hourly fetches, not merely an absent callback.                                                                                                                                           |

## Browser coverage decisions

The journey map in [README.md](README.md) names the behavior each browser file
protects. The suite retains registration/configuration, membership/signing,
public and anonymous voting, outcome execution, donations and upload recovery
against the real testnet. Lower-level tests retain failure and input boundaries;
a shared feature name alone does not make their coverage redundant.

- `browse`: share one project/proposal setup between read-only journeys. Keep
  search/content and phone layout checks: a heading alone does not prove either.
- `navigation`: legal-entry and untrusted-address checks need no created project.
- `member`, `project`, `governance`: keep the real write journeys, stale-edit
  protection, signed identity, vote comments, normal deadline and quorum cases.
- `proposal`: use contract calls for preparatory ballots; governance already
  exercises public UI voting. Keep typed calls, slots and Registry-name changes.
- `anonymous`: keep key-file round trip, UI vote, invalid ballots and execution;
  use real maintainer quorum instead of waiting out another voting period.
- `donate`: keep the payment recipient/amount/memo assertion and unfunded-wallet
  form preservation; never fund the deliberately unfunded wallet.
- `upload`: keep health refusal and recovery after a landed write. Require a real
  metadata CID, unchanged after retry, and the recovered profile/image bytes.
- `kit`: reuse the common page-error fixture. Its lazy wallet setup keeps these
  accessibility, focus, theme and layout checks independent of funding/testnet.
- `pwa`: retain offline navigation, fonts and security contact. These depend on
  browser/build behavior not covered by mocked service-worker unit tests.
- `update`: one rebuild serves installed/uninstalled and multiple-tab scenarios.
  Keep all deployment-consistency assertions; execute as teardown even if a live
  flow fails. The remaining two builds are the initial app and its changed deploy.

## Verification rules

Compare the upstream base and revised tree with the same runtime, browser,
worker count and testnet configuration. Record unit and browser wall times
separately, including the browser's production builds. Also record failures and
skips: a failed fast run is not a successful performance baseline. Installation
and browser downloads are setup costs, not test runtime.

Use the commands in [README.md](README.md); the PR records the measured commits,
environment and results. Check retained assertions by temporarily introducing
representative faults and confirming the relevant tests fail, then restoring
and rerunning the tests. Never publish those faults or their generated reports.
