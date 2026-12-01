# Dependency updates

Run from a clean, reviewed commit with Bash, Git and Docker (or Podman):

```sh
make dependency_update
# Or: make dependency_update dependency_engine=podman
```

The container runs `cargo update` and `bun update` for the dApp, website and
upload worker. It receives a read-only source archive, without host credentials,
and writes `updates.patch`, `summary.txt` and `base.txt` into an ignored
`dependency-update-<sha>-*/` directory. A failed run exits nonzero without a base
marker. The checkout stays unchanged.

Review the patch against the commit in `base.txt`, then apply and check it:

```sh
git apply --check dependency-update-<sha>-<suffix>/updates.patch
git apply dependency-update-<sha>-<suffix>/updates.patch
git diff
make dependency_checks
```

Checks cover contracts, the dApp, website, worker and Trivy. Install their tools
and configure the dApp as described in CONTRIBUTING.md. After review and commit,
record the checks with the existing Radicle runner (requires a Radicle identity
and `rad` remote):

```sh
git submodule update --init
make radicle_dependency_checks
```

Updates stay within declared version ranges; Bun disables lifecycle scripts and
waits seven days after a release. Exact pins, major upgrades, patched packages,
generated bindings and the Dockerfile's tool versions need separate review.
Keep dApp TypeScript on 6.0 and Node at 22.23.4 or newer. Python dependencies and
pre-commit hooks are outside this workflow. Run the updater weekly by hand or
from the CI host's scheduler; it does not commit or publish changes.
