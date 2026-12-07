# Contributing

Welcome to our community! Thank you for taking the time to read the following.

## TL;DR

- All code should have tests.
- All code should be documented.
- No changes are ever committed without review and approval.

## AI tool use policy

We follow the policy set by the LLVM project:

https://llvm.org/docs/AIToolPolicy.html

The core principle is that a human must be in the loop at all time and contributors are
solely responsible for their contributions.

## Project management

Current BDFL: Pamphile Tupui Roy `@tupui`

- _radicle_ holds the patches, the issues and the CI jobs.
- For a patch to be integrated, it must be approved at least by one core team member.
- Development discussions happen on Discord but any request **must** be formalized in _radicle_. This ensures a common
  history.
- Netlify is also providing some CI and is useful for all dApp related changes.

## Code

### Local development

```bash
rad clone rad:zssaAF91kxuquZmZCV2SiK2FNX6s
# git clone https://radicle.consulting-manao.com/zssaAF91kxuquZmZCV2SiK2FNX6s.git tansu
cd tansu
git submodule update --init   # .radicle: the CI and release scripts
make help
```

`AGENTS.md` lists the commands of the contracts and the dApp; the website's are at the end
of this page.

*For IPFS uploads via Filebase, see the guide at `dapp/workers/ipfs-delegation/README.md` for setup instructions.
You only need to configure this if you're working on the IPFS delegation worker itself.*

### Testing

Testing your code is paramount. Without continuous integration, we **cannot**
guaranty the quality of the code. Some minor modification on a function can
have unexpected implications. With a single commit, everything can go south!
The `main` branch is always on a passing state: CI is green and the code works.

Radicle is the CI. `make ci` checks your working tree: it builds and tests the
contracts, lints them and scans the dependencies, then runs `tools/lint.sh` for the
rest. `make radicle_ci` runs it as a Radicle job of your last commit, so commit first:
`rad-job show "$(git rev-parse HEAD)"` lists the runs, and their logs are on the
`rad-ci` branch. A CI host runs the same job on every push.

The dApp's journeys (`make e2e`) need a container engine for their local network, which
the CI host's container does not have: `make radicle_e2e` runs them as a Radicle job of
your last commit. A first run needs the dApp's dependencies and Playwright's browser:
`cd dapp && bun install && bunx playwright install chromium`.

### Linter

The linters are the pre-commit hooks of `.pre-commit-config.yaml`. `tools/lint.sh`,
the second half of `make ci`, runs every hook on all files and checks that the website's
copy of the legal texts matches `legal/`, then runs the dApp's unit tests and build, the
website's types and build, and the upload worker's types and tests.

`make ci` needs Rust with clippy, rustfmt and the `wasm32v1-none` target, the Stellar
CLI, Trivy, pre-commit and Bun; `make radicle_ci` also needs `rad` and `rad-job`
(`cargo install radicle-job --locked`).

## GIT

### Workflow

The development model is based on the Cactus Model also called
[Trunk Based Development](https://trunkbaseddevelopment.com) model.
More specifically, we use the Scaled Trunk-Based Development model.

> Some additional ressources:
> [gitflow](https://nvie.com/posts/a-successful-git-branching-model/),
> [gitflow critique](https://barro.github.io/2016/02/a-succesful-git-branching-model-considered-harmful/),
> [Radicle Patch](https://radicle.dev/guides/user#working-with-patches).

It means that **each** new feature has to go through a new branch. Why?
For peer review. Pushing directly on the develop without review should be
exceptional (hotfix)!

This project is using pre-commit hooks. So you have to set it up like this:

```bash
pre-commit install
```

When you try to commit your changes, it will launch the pre-commit hooks
(`.pre-commit-config.yaml`)
and modify the files if there are any changes to be made for the commit to be
accepted. If you don't use this feature and your changes are not compliant
(linter), CI will fail. `make ci` runs every hook on all files: they need the built
contracts and the Bun installs it prepares first.

### Recipe for new feature

If you want to add a modification, create a new branch branching off `main`.
Then you can create a patch on _radicle_. From here, the fun begins.

> For every commit you push, the linter and tests are launched.

Your request will only be considered for integration if in a **finished** state:

1. Respect Python/JS/Rust coding rules,
2. Have tests regarding the changes,
3. The branch passes all tests (current and new ones),
4. Maintain test coverage,
5. Have the respective documentation.

#### Writing the commit message

Commit messages should be clear and follow a few basic rules. Example:

```bash
   Add functionality X.

   Lines shouldn't be longer than 72
   characters.  If the commit is related to a ticket, you can indicate that
   with "See #3456", "See ticket 3456", "Closes #3456", or similar.
```

Describing the motivation for a change, the nature of a bug for bug fixes or
some details on what an enhancement does are also good to include in a commit
message. Messages should be understandable without looking at the code
changes. A commit message like `fixed another one` is an example of
what not to do; the reader has to go look for context elsewhere.

### Squash, rebase and merge

Squash-merge is systematically used to maintain a linear history. It's
important to check the message on the squash commit.

## Deployment and release operations

This section is the canonical reference for deployments. Keep deployment steps
up to date here first.

### dApp (`dapp/`) deployment via Netlify

The dApp can be deployed to two Netlify projects:

- Staging: `https://testnet.tansu.dev` (`b637f4df-4886-4cc7-bc3b-6bfa12e6f351`)
- Production: `https://app.tansu.dev` (`12f7130e-323b-42d5-b2cb-69df80676a79`)

Automatic Netlify branch deploy sources:

- Staging (`testnet.tansu.dev`): branch `main`.
- Production (`app.tansu.dev`): branch `app_prod`.

A maintainer can also deploy by hand with the Netlify CLI:

1. Link the local `dapp/` folder to the target Netlify project:
    - Staging: `bun run netlify:link:staging`
    - Production: `bun run netlify:link:production`
2. Verify the active target: `bun run netlify:status`
3. Publish to the linked project's live site: `bun run netlify:deploy` (`netlify deploy --prod`)

Netlify UI settings required for cloud builds (both projects):

- Base directory: `dapp`
- Build command: `bun run build`
- Publish directory: `dist`

The build writes a service worker, `dist/sw.js`, that precaches the app. Once
a deploy is live, an open tab keeps its version until the user clicks
**Reload** on the "A new version is ready" card: this keeps a tab on one
consistent version. Two settings keep that working:

- `sw.js` must not be cached for long. Netlify's default
  (`max-age=0, must-revalidate`) is right.
- Keep skew protection on (the Astro Netlify adapter sets it up): the files an
  open tab loads later, and does not have precached, stay reachable.

Once on Netlify on production, the dApp can be deployed on IPFS:

1. `make dapp_ipfs_upload` in the `app_prod` checkout, whose `dapp/.env` holds production's
   settings, with `FILEBASE_TOKEN` set: it builds the dApp, uploads it to Filebase and prints
   the CID.
2. `make dapp_ipfs cid=<cid> owner=<identity of the domain's account> network=mainnet`
   points the dApp on [xlm.sh](https://xlm.sh/) at it.

### Smart contract release and upgrade

A release is built first, checked, and tagged last, then published as signed Radicle
release artifacts. The scripts are the `.radicle` submodule
(`git submodule update --init`), documented in [`.radicle/README.md`](.radicle/README.md).
The commands to copy are the
[release run sheet](docs/operations.md#release-run-sheet); in short:

1. `make radicle_release_candidate tag=v3.0.1`, on the commit of `main` to release. It
   pushes `main` to Radicle, builds both contracts from that commit in the Stellar CLI
   image the Makefile pins by digest (a single-architecture one; `image=` overrides, and
   `engine=apple-container` replaces Docker with Apple's `container`), with SEP-58 build/source fields
   and a SEP-55 `source_repo` in each WASM, and runs the checks on that build: the tests
   with the release WASM, clippy, the format, and Trivy on the tree and on the SBOM. All
   of it is one Radicle job of the commit; `rad-job show "$(git rev-parse HEAD)"` lists
   the run and its log is on the `rad-ci` branch. Nothing is tagged.
2. `make radicle_release tag=v3.0.1`, once the candidate has succeeded and you are happy
   with it, and with the local seeder running (`rad-artifact node start`). It tags the
   commit with an annotated tag, which names the Radicle release, pushes the tag to
   Radicle, and publishes the bundle, which must be the build
   of the tagged commit: the WASMs, the SBOM and the provenance, which lists them with
   their SHA-256, are registered as Radicle artifacts (the source is the commit itself), which is your attestation of them, seeded from your node, and a
   publication job is recorded. Anyone can rebuild the tagged commit, compare the hashes
   the build prints (`rad-artifact verify <file>`) and attest the artifact CIDs; a second
   delegate's attestation needs a second delegate. SEP-55 only defines a GitHub source, so a verifier that knows only
   GitHub does not follow the `radicle:` one; see the guide.
3. The on-chain upgrade, with the exact WASM of the release
   (`wasm=release/<tag>/tansu_v<package-version>.wasm`):
   `make contract_propose_upgrade network=<network> wasm=<wasm>`, then
   `make contract_approve_upgrade network=<network>` where the threshold asks for it,
   and, after the timelock, `make contract_finalize_upgrade network=<network>`, which
   prints the hash of the code on-chain.
4. `make contract_declare_release tag=v3.0.1 network=<network>` declares the release on Tansu
   (its commit, and its provenance and SBOM as evidence), and each contract's release WASM goes on
   the [Stellar Registry](https://stellar.rgstry.xyz), one Radicle job per contract:
   `make radicle_register wasm=<release WASM> tag=<vX.Y.Z> network=<network>`,
   signed by the author of the name. A version already published succeeds;
   `dry=--dry-run` simulates without recording a job.

### Website (`website/`) deployment

The website is built with Docusaurus. Validate before deployment:

1. `cd website`
2. `bun install --frozen-lockfile`
3. `bun run build`

Deployment is managed on Netlify. After publishing, verify the expected site
and environment in the Netlify UI.

### IPFS delegation worker deployment

For worker setup and deployment instructions, use the existing guide at
`dapp/workers/ipfs-delegation/README.md`.
