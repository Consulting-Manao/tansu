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

The `main` branch always passes the CI, and its code works.

The CI runs on Radicle. `make ci` checks the working tree. It builds, tests and lints the
contracts and scans the dependencies, then `tools/lint.sh` checks the rest.
`make radicle_ci` runs the same check as a Radicle job of the last commit, so commit
and push first. `rad-job show "$(git rev-parse HEAD)"` lists the runs. Their logs are on the
`rad-ci` branch of the node that ran them.

The CI node, `kiln`, runs `make radicle_ci` on each push of a delegate to `main` and on
each patch of a delegate. Follow it to see its runs:

```bash
rad follow did:key:z6MkkAkSzB2sR4496QNwWzNF2gmqEn96RPgnGzvSyhVXHqT7 --alias kiln
```

It can also run the patches of the contributors it lists, as `.radicle/README.md` describes
in "CI node". Its CPU has no AVX, so a dependency whose native build needs it fails there
with `Illegal instruction`.

The dApp's journeys (`make e2e`) need a container engine for their local network. The
CI node's container has none, so the journeys run by hand. `make radicle_e2e` runs them
as a Radicle job of the last commit. A first run needs the dApp's dependencies and
Playwright's browser (`cd dapp && bun install && bunx playwright install chromium`).

### Linter

The linters are the pre-commit hooks of `.pre-commit-config.yaml`. `tools/lint.sh` is
the second half of `make ci`. It runs every hook on all files and checks that the
website's copy of the legal texts matches `legal/`. Then it runs the dApp's unit tests
and build, the website's types and build, and the upload worker's types and tests.

`make ci` needs Rust with clippy, rustfmt and the `wasm32v1-none` target, the Stellar
CLI, Trivy, pre-commit and Bun. `make radicle_ci` also needs `rad` and `rad-job`
(`cargo install radicle-job --locked`).

## GIT

### Workflow

Development happens on `main` (trunk-based). A contribution is a
[Radicle patch](https://radicle.dev/guides/user#working-with-patches) from a branch
off `main`. Once a maintainer has reviewed and approved it, it is merged with a merge
commit, which keeps your commits and their authorship.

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

Your request will only be considered for integration if in a **finished** state:

1. Have tests regarding the changes,
2. Pass `make ci` (the linters, the contract tests, the unit tests and the builds)
   and, for a change to the dApp, its journeys (`make e2e`),
3. Have the respective documentation.

#### Writing the commit message

Commit messages should be clear and follow a few basic rules. Example:

```bash
   Add functionality X.

   Lines shouldn't be longer than 72
   characters.
```

Describing the motivation for a change, the nature of a bug for bug fixes or
some details on what an enhancement does are also good to include in a commit
message. Messages should be understandable without looking at the code
changes. A commit message like `fixed another one` is an example of
what not to do; the reader has to go look for context elsewhere.

## Deployment and release operations

This section is the reference for the deployments of the dApp and the website: keep
their steps up to date here first. The upload worker's are in its README, and contract
releases and upgrades in the operations runbook, [`docs/operations.md`](docs/operations.md).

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
release artifacts and proposed on-chain. The steps and their commands are the
[release run sheet](docs/operations.md#release-run-sheet) of the operations runbook. The
scripts are the `.radicle` submodule (`git submodule update --init`), documented in
[`.radicle/README.md`](.radicle/README.md).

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
