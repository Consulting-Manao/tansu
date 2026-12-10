# Every target is a command, except target/stellar-registry.wasm.
.PHONY: help prepare-network no_mainnet_keys prepare funds rust-lint clean \
	contract_build contract_test e2e e2e_network contract_bindings \
	executor_deploy contract_deploy contract_unpause contract_pause contract_cancel_upgrade \
	contract_propose_upgrade contract_approve_upgrade contract_finalize_upgrade contract_extend \
	contract_get_upgrade_proposal dapp_ipfs_upload dapp_ipfs deps_update \
	ci radicle_ci radicle_e2e radicle_release_candidate radicle_release radicle_register \
	contract_set_executor contract_set_nqg_contract testnet_reset \
	contract_help contract_version contract_register contract_commit contract_get_commit \
	contract_get_max_weight contract_set_evidence contract_get_evidence \
	contract_declare_release pre_push_hook nqg
.DEFAULT_GOAL := help
SHELL:=/bin/bash

ifndef network
   override network = testnet
endif

ifndef admin
   override admin = tansu-admin-$(network)
endif

# The account paying for the upload of a WASM, which anyone can do: it is
# about 1 XLM per KB on mainnet.
ifndef uploader
   override uploader = $(admin)
endif

# `send=no` simulates a call without sending it.
ifndef send
   override send = default
endif

ifndef maintainer2
ifneq ($(network),mainnet)
   override maintainer2 = grogu
endif
endif

ifndef wasm
	override wasm = target/wasm32v1-none/release/tansu.wasm
endif

# The Stellar CLI image the contracts are released in, pinned by digest: stellar-cli
# 30.0.1, linux/arm64. The digest is written into each WASM's metadata (`bldimg`), so
# an independent rebuild uses the same image on the same architecture.
ifndef image
   override image = docker.io/stellar/stellar-cli@sha256:fde8eb9e23d3c7d24947d7e4e393cd2ee1b95398264fb99abeb0fee04f1027fd
endif

# The container engine of every target that runs one (the release build, deps_update, the
# e2e network): `docker`, `apple-container`, or `podman` for deps_update and the e2e network.
# Apple's (1.7.1) dropped connections to the e2e network's published port under the
# journeys' load, then hung removing it. The resources a container gets: Apple's engine
# starts one with 1 GiB, which the compiler outgrows.
ifndef engine
   override engine = docker
endif
container_cli = $(subst apple-container,container,$(engine))

ifndef build_flags
   override build_flags = --memory 4g --cpus 4
endif

ifndef executor_wasm
	override executor_wasm = target/wasm32v1-none/release/tansu_executor.wasm
endif

# The address is derived from the admin and this salt. A deployment that is
# not an upgrade needs a new one: `make contract_deploy salt=tansu-v3`.
ifndef salt
   override salt = tansu
endif

override tansu_id = $(shell cat deployments/tansu-$(network))

override collateral_contract_id = $(shell stellar contract id asset --asset native --network $(network))

override executor_id = $(shell cat deployments/tansu-executor-$(network) 2>/dev/null)

# The key of the Tansu project on Tansu: its commits, evidence and releases are recorded under it.
override tansu_key = 37ae83c06fde1043724743335ac2f3919307892ee6307cce8c0c63eaa549e156

# Add help text after each target name starting with '\#\#'
help:   ## show this help
	@echo -e "Help for this makefile\n"
	@echo "Possible commands are:"
	@grep -h "##" $(MAKEFILE_LIST) | grep -v grep | sed -e 's/\(.*\):.*##\(.*\)/    \1: \2/'

prepare-network:  ## Add the network to the Stellar CLI, with its RPC server
ifeq ($(network),testnet)
	stellar network add testnet \
		--rpc-url https://soroban-testnet.stellar.org:443 \
		--network-passphrase "Test SDF Network ; September 2015"
else ifeq ($(network),mainnet)
	stellar network add mainnet \
		--rpc-url https://rpc.lightsail.network/ \
		--network-passphrase "Public Global Stellar Network ; September 2015"
endif

# `prepare` and `funds` create plaintext identity files: never for mainnet, whose
# identities live in the Stellar CLI secure store (`stellar keys add <name> --secure-store`).
# `$(error)` is expanded by `make -n` too, so a dry run is refused as well.
no_mainnet_keys:
	$(if $(filter mainnet,$(network)),$(error Refusing network=mainnet: this would create a plaintext admin key. Add mainnet identities by hand with `stellar keys add <name> --secure-store`))

# `grogu` is the default throwaway testnet identity, shared by every non-mainnet network.
prepare: no_mainnet_keys prepare-network  ## Add the network and generate the grogu and admin identities (never mainnet)
	stellar keys generate grogu --network $(network) && \
	stellar keys generate $(admin) --network $(network)

funds: no_mainnet_keys  ## Fund the grogu and admin identities (never mainnet)
	stellar keys fund grogu --network $(network) && \
	stellar keys fund $(admin) --network $(network)

rust-lint:  ## Lint the contracts with clippy and format them
	cargo clippy --all-targets --all-features -- -Dwarnings
	cargo fmt -- --emit files

clean:  ## Delete the Rust build output (target/)
	cargo clean

# --------- CONTRACT BUILD/TEST/DEPLOY --------- #

contract_build:  ## Build the contracts; Tansu first, as registry-tansu-manager imports its WASM
	stellar contract build --optimize --package tansu
	stellar contract build --optimize
	@ls -l target/wasm32v1-none/release/*.wasm

contract_test:  ## Test the contracts
	cargo test

# --------- dApp E2E --------- #

# The local network of the e2e journeys answers on this port, in a container of engine=.
ifndef e2e_port
   override e2e_port = 8000
endif

# Each run starts a new network and removes it after, whatever the result.
e2e: e2e_network  ## Run the dApp's e2e journeys on a new local network with this branch's contracts
	cd dapp && bun run test; status=$$?; $(container_cli) rm -f tansu-e2e; exit $$status

# The network has the Testnet passphrase: the GHOSTSIG wallet of the journeys
# knows no other test network.
e2e_network: target/stellar-registry.wasm  ## Start a new local network and deploy this branch's contracts on it
	stellar contract build --optimize --package tansu
	stellar contract build --optimize --package tansu-executor
	-$(container_cli) rm -f tansu-e2e
	$(container_cli) run --detach --name tansu-e2e \
	$(build_flags) -p $(e2e_port):8000 -e NETWORK_PASSPHRASE="Test SDF Network ; September 2015" \
	docker.io/stellar/quickstart:latest --local --limits testnet
	dapp/tests/deploy.sh $(e2e_port)

# The Stellar Registry as deployed on testnet, by its WASM hash: the
# proposal journey resolves contracts by their Registry name.
target/stellar-registry.wasm:
	stellar contract fetch --network testnet -o $@ \
	--wasm-hash 06724c6c3322368e7d1567a6979189cdd9a475e2834beff81f512d9641e6c6ac


# Only the generated source replaces ours: the package keeps its own package.json and
# tsconfig.json, which the generator's template would overwrite.
contract_bindings: contract_build  ## Regenerate the dApp's TypeScript bindings from the Tansu WASM
	stellar contract bindings typescript --wasm $(wasm) --output-dir target/bindings --overwrite
	cp target/bindings/src/index.ts dapp/packages/tansu/src/index.ts
	cd dapp/packages/tansu && bun run build
	cd dapp && bunx prettier --write packages/tansu

executor_deploy:  ## Deploy the executor running proposal outcomes from executor_wasm (no admin, no upgrade)
	id=$$(stellar contract deploy \
  		--wasm $(executor_wasm) \
  		--source-account $(admin) \
  		--network $(network)) && \
  	echo "$$id" > deployments/tansu-executor-$(network) && \
  	cat deployments/tansu-executor-$(network)

contract_deploy:  ## Deploy Soroban contract, with the native asset as collateral and the deployed executor
	id=$$(stellar contract deploy \
  		--wasm $(wasm) \
  		--source-account $(admin) \
  		--network $(network) \
  		--salt $(shell printf $(salt) | openssl sha256 | cut -d " " -f2) \
  		--inclusion-fee 200000000 \
  		--cost \
  		-- \
  		--admin $(admin) \
  		--collateral $(collateral_contract_id) \
  		--executor $(executor_id)) && \
  	echo "$$id" > deployments/tansu-$(network) && \
  	cat deployments/tansu-$(network)

contract_unpause:  ## Unpause the contract
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	pause \
		--admin $(admin) \
		--paused false

contract_pause:  ## Pause the contract
	stellar contract invoke \
	--source-account $(admin) \
	--network $(network) \
	--id $(tansu_id) \
	-- \
	pause \
	--admin $(admin) \
	--paused true

contract_cancel_upgrade:  ## Cancel the current upgrade proposal
	stellar contract invoke \
	--source-account $(admin) \
	--network $(network) \
	--id $(tansu_id) \
	-- \
	finalize_upgrade \
	--admin $(admin) \
	--accept false

contract_propose_upgrade:  ## Upload the release WASM given as wasm=<path> (paid by uploader=), propose it and show the proposal; the admin set is kept
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	propose_upgrade \
		--admin $(admin) \
		--new_wasm_hash $$(stellar contract upload --source-account $(uploader) --network $(network) --wasm $(wasm))
	$(MAKE) contract_get_upgrade_proposal

contract_approve_upgrade:  ## Approve the current upgrade proposal
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	approve_upgrade \
		--admin $(admin)

contract_finalize_upgrade:  ## Execute the approved upgrade proposal, then show the hash of the code on-chain and its version
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	finalize_upgrade \
		--admin $(admin) \
		--accept true
	stellar contract fetch --id $(tansu_id) --network $(network) | shasum -a 256
	$(MAKE) contract_version

# The instance and the code of Tansu and of its executor, each to the maximum of 3,110,400
# ledgers (about 180 days). The code is the one on-chain now. "Rent on mainnet" in
# docs/operations.md has what it costs.
contract_extend:  ## Extend the TTL of the instance and the code of Tansu and of its executor to the maximum
	for id in $(tansu_id) $(executor_id); do \
		stellar contract extend --id $$id --network $(network) --source-account $(admin) --ledgers-to-extend 3110400 && \
		stellar contract extend --wasm-hash $$(stellar contract fetch --id $$id --network $(network) | shasum -a 256 | cut -d' ' -f1) \
			--network $(network) --source-account $(admin) --ledgers-to-extend 3110400 || exit; \
	done

contract_get_upgrade_proposal:  ## Get the current upgrade proposal
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	get_upgrade_proposal

# --------- dApp --------- #

# The production build, uploaded to IPFS through Filebase (FILEBASE_TOKEN) as one directory,
# whose CID it prints. Run it in the app_prod checkout: the build reads dapp/.env, which holds
# production's settings there.
dapp_ipfs_upload:  ## Build the dApp and upload it to IPFS through Filebase (FILEBASE_TOKEN); prints the CID
	cd dapp && bun install --frozen-lockfile && bun run build
	set -o pipefail; cd dapp/dist && files=() && while IFS= read -r -d '' f; do files+=(-F "file=@$${f#./};filename=$${f#./}"); done < <(find . -type f -print0) && \
		curl --silent --show-error --fail -X POST -H "Authorization: Bearer $$FILEBASE_TOKEN" \
		"https://rpc.filebase.io/api/v0/add?wrap-with-directory=true" "$${files[@]}" | jq -r '.Hash' | tail -n 1

# xlm.sh serves the dApp from the IPFS CID stored in a data entry of the account
# owning the Soroban Domain; dapp_ipfs_upload prints the CID of a build. The CLI takes
# the value in hexadecimal.
dapp_ipfs:  ## Point the dApp on xlm.sh at the IPFS CID given as cid=<cid>, signed by owner=<identity of the domain's account>
	stellar tx new manage-data \
	--source-account $(owner) \
	--network $(network) \
	--data-name app.xlm_sh.ipfs \
	--data-value $$(printf %s '$(cid)' | xxd -p | tr -d '\n')

# --------- Dependencies --------- #

# oven/bun 1.4.5 and rust 1.100.0, pinned as the release image
bun_image = docker.io/oven/bun@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18
rust_image = docker.io/library/rust@sha256:e84068000361bf3d4a5ba2b7647f62893528b1eb9f847d7a23b493f5ce8ea254

# A container of engine= gets the tracked files through a pipe, so no .env, key or .git
in_container = set -o pipefail; git ls-files -z | COPYFILE_DISABLE=1 tar -c --no-xattrs --null -T - | \
	$(container_cli) run --rm -i $(build_flags)
# Neither Cargo nor Bun takes a release younger than cooldown= days, so that an unattended run
# is less likely to pick up a bad one; cooldown=0 takes today's. typescript-eslint and astro
# check do not support TypeScript 7 yet, so the dApp's stays as it is. The dApp's overrides,
# which no update moves, pin Astro's compiler and oxc-parser to builds that run on the CI node's
# CPU, which has no AVX (AGENTS.md, "Dependencies").
cooldown = 7
bun_update = bun update --latest --lockfile-only --minimum-release-age $$(($(cooldown) * 86400))
# Only these manifests and lockfiles come back: each archive is extracted by name. The bindings
# package is a workspace of the dApp, whose lockfile covers it.
cargo_files = Cargo.lock Cargo.toml $(wildcard contracts/*/Cargo.toml)
bun_files = dapp/packages/tansu/package.json $(foreach dir,dapp website dapp/workers/ipfs-delegation,$(dir)/package.json $(dir)/bun.lock)

# cargo-edit raises the requirements, majors included.
deps_update:  ## Update Cargo and Bun dependencies to their latest releases, in containers (engine=)
	$(in_container) $(rust_image) sh -c 'mkdir /tmp/src && cd /tmp/src && tar -x && \
		export CARGO_REGISTRY_GLOBAL_MIN_PUBLISH_AGE="$(cooldown) days" && \
		cargo install cargo-edit@0.13.14 --locked >&2 && \
		cargo upgrade --incompatible --pinned --recursive false >&2 && cargo update >&2 && \
		tar -c $(cargo_files)' | tar -x $(cargo_files)
	$(in_container) $(bun_image) sh -c 'mkdir /tmp/src && cd /tmp/src && tar -x && \
		(cd dapp && $(bun_update) --recursive "!typescript" >&2) && \
		(cd website && $(bun_update) >&2) && \
		(cd dapp/workers/ipfs-delegation && $(bun_update) >&2) && \
		tar -c $(bun_files)' | tar -x $(bun_files)
	git diff --stat

# --------- CI --------- #

# What CI checks once a Tansu WASM is in target/wasm32v1-none/release: the tests (the
# upgrade test installs that WASM and the registry manager's tests run it; the others run
# the same source natively), clippy, the format, and Trivy.
ci_checks = cargo test && cargo clippy --all-targets --all-features -- -Dwarnings && cargo fmt --check && \
	trivy fs --no-progress --exit-code 1 --ignore-unfixed --severity CRITICAL,HIGH --skip-dirs '**/node_modules,**/target,release,.claude' .

# The CI, in the working tree: the contracts, then the dApp, the website, the worker and the
# hooks (tools/lint.sh). The hooks rewrite what they fix: commit first.
ci: contract_build  ## Build, test, lint and scan the working tree (contracts, dApp, website, worker)
	$(ci_checks)
	tools/lint.sh

# --------- Radicle --------- #

# .radicle is the radicle-ci-cd submodule: git submodule update --init

# make ci as a Radicle job of HEAD. `rad-job show $(git rev-parse HEAD)` lists its runs, and
# the log goes to the rad-ci branch. The CI node runs it on each push of a delegate to main.
radicle_ci:  ## Run make ci as a Radicle job of HEAD
	RADICLE_CI_CMD='make ci' .radicle/ci.sh

# The dApp's journeys (make e2e), as a Radicle job of HEAD. They are not part of radicle_ci,
# since their local network needs a container engine and the CI node's container has none.
radicle_e2e:  ## Run the dApp's e2e journeys on a local network, as a Radicle job of HEAD
	RADICLE_CI_CMD="make e2e" .radicle/ci.sh

# The candidate of a release, before any tag exists. main goes to Radicle, then one Radicle
# job of HEAD builds both contracts in the pinned image into release/<tag>/ and checks that
# build. Its Tansu WASM replaces the local one for the tests, and Trivy also reads its SBOM.
# The job's log holds the build and the hashes of what was checked. To build again, move
# release/<tag>/ away. The build runs in engine= with build_flags= (see their defaults).
radicle_release_candidate:  ## Build tag=<vX.Y.Z> from HEAD in the pinned image and check that build, as a Radicle job; nothing is tagged
	git push rad main
	RADICLE_CI_CMD="STELLAR_CONTAINER_ENGINE='$(engine)' RELEASE_BUILD_FLAGS='$(build_flags)' STELLAR_IMAGE='$(image)' \
		RELEASE_PACKAGES='tansu tansu-executor' RELEASE_HOME_DOMAIN=tansu.dev .radicle/release.sh build '$(tag)' && \
		mkdir -p target/wasm32v1-none/release && cp release/$(tag)/tansu_v*.wasm target/wasm32v1-none/release/tansu.wasm && \
		$(ci_checks) && \
		trivy sbom --exit-code 1 --ignore-unfixed --severity CRITICAL,HIGH release/$(tag)/sbom.spdx.json" .radicle/ci.sh

# Once the candidate's job has succeeded and its log has been read. The
# tag is an annotated one, so the Radicle release records it and is titled by it. The
# publication refuses a bundle that is not the build of the tagged commit, registers and
# seeds every file of it, and needs `rad-artifact node start` running. If it stops midway,
# `.radicle/release.sh publish <tag>` takes it up again: the tag is already there.
radicle_release:  ## Tag HEAD as tag=<vX.Y.Z>, push the tag to Radicle and publish the checked build there
	git tag -a "$(tag)" -m "$(tag)"
	git push rad "$(tag)"
	.radicle/release.sh publish "$(tag)"

# A Radicle job of the commit of tag=<vX.Y.Z>, run after the release job of a contract: its
# release WASM wasm=<path>, named <package>_v<version>.wasm, is published on the Stellar
# Registry as <package> at <version>.
radicle_register:  ## Publish the release WASM wasm=<path> of tag=<vX.Y.Z> on the Stellar Registry, as a Radicle job
	STELLAR_NETWORK=$(network) STELLAR_ACCOUNT=$(admin) .radicle/registry.sh $(wasm) $(tag) $(sign) $(dry)

# --------- Setup --------- #

contract_set_executor:  ## Point Tansu at the executor in deployments/tansu-executor-<network>
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	set_executor \
		--admin $(admin) \
		--executor $(executor_id)

contract_set_nqg_contract:  ## As maintainer of project_key=<hex>, weigh its votes with nqg=<contract id>
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	set_nqg_contract \
		--maintainer $(admin) \
		--project_key $(project_key) \
		--nqg_contract '{"address":"$(nqg)","wasm_hash":null}'

# --------- Testnet --------- #

testnet_reset:  ## Playbook for testnet reset
	$(MAKE) funds && \
	$(MAKE) contract_bindings && \
	$(MAKE) executor_deploy && \
	$(MAKE) contract_deploy && \
	$(MAKE) contract_unpause && \
	$(MAKE) contract_register && \
	$(MAKE) contract_commit

# --------- CONTRACT USAGE EXAMPLES --------- #

contract_help:
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	--help

contract_version:
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	version

# `maintainer2` is the second maintainer's identity: `grogu` off mainnet, and it must be
# given on mainnet (`make contract_register network=mainnet maintainer2=<identity>`).
# bafybeift4uou7f4qdrchrbwebxxvgf2ecmx56qqo6l2fyimmr4skb3iibi for salib
contract_register:
	$(if $(maintainer2),,$(error maintainer2 is required on mainnet: give the second maintainer's identity, e.g. maintainer2=<name>))
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	register \
    	--maintainer $(admin) \
    	--name tansu \
    	--maintainers '["$(shell stellar keys address $(admin))", "$(shell stellar keys address $(maintainer2))"]' \
    	--url https://radicle.network/nodes/radicle.consulting-manao.com/rad%3AzssaAF91kxuquZmZCV2SiK2FNX6s \
    	--ipfs bafybeicnbbhyc4vhbuokk57lrmg4hkbvkmtcp6p3ubaptbus6kl2idthki

contract_commit:
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	commit \
    	--maintainer $(admin) \
    	--project_key $(tansu_key) \
    	--hash bc4d84f2b00501ce6c176d797371f65799838720

contract_get_commit:
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	get_commit \
    	--project_key $(tansu_key)

contract_get_max_weight:
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	get_max_weight \
    	--project_key $(tansu_key) \
    	--member_address $(admin)

# Upload an artifact to IPFS and record its CID as evidence of a commit of the Tansu project:
#   make contract_set_evidence kind=cve commit=<hash> file=trivy-results.json
# Needs FILEBASE_TOKEN (or TANSU_IPFS_UPLOAD_COMMAND) in the environment.
contract_set_evidence:  ## Upload file=<path> to IPFS and record it as kind=<sbom|cve|attestation> evidence of commit=<hash>
	tools/evidence/publish.sh \
		--project-key $(tansu_key) \
		--commit-hash $(commit) \
		--kind $(kind) \
		--file $(file) \
		--network $(network) \
		--contract-id $(tansu_id) \
		--source-account $(admin) \
		--maintainer $(admin)

contract_get_evidence:  ## Read the evidence of commit=<hash> for kind=<Sbom|Cve|Attestation>
	stellar contract invoke \
    	--source-account $(admin) \
    	--network $(network) \
    	--id $(tansu_id) \
    	-- \
    	get_evidence \
    	--project_key $(tansu_key) \
    	--commit_hash $(commit) \
    	--kind $(kind)

# --------- Release --------- #

# The commit of tag=<vX.Y.Z> becomes the latest commit of the project, and the
# provenance and the SBOM in release/<tag>/ become evidence of it. The maintainer of the project
# signs, as admin=<identity or address>; one without a local key adds
# sign=--sign-with-lab. Needs an unpaused contract.
contract_declare_release:  ## Declare release tag=<vX.Y.Z> on the Tansu project: its commit, and its provenance and SBOM as evidence
	.radicle/release.sh verify "$(tag)"
	stellar contract invoke \
	--source-account $(admin) \
	--network $(network) \
	--id $(tansu_id) \
	$(sign) \
	-- \
	commit \
	--maintainer $(admin) \
	--project_key $(tansu_key) \
	--hash $$(git rev-parse '$(tag)^{commit}')
	TANSU_SIGN_ARGS='$(sign)' tools/evidence/publish.sh \
		--project-key $(tansu_key) \
		--commit-hash $$(git rev-parse '$(tag)^{commit}') \
		--kind attestation \
		--file "release/$(tag)/provenance.json" \
		--network $(network) \
		--contract-id $(tansu_id) \
		--source-account $(admin) \
		--maintainer $(admin)
	TANSU_SIGN_ARGS='$(sign)' tools/evidence/publish.sh \
		--project-key $(tansu_key) \
		--commit-hash $$(git rev-parse '$(tag)^{commit}') \
		--kind sbom \
		--file "release/$(tag)/sbom.spdx.json" \
		--network $(network) \
		--contract-id $(tansu_id) \
		--source-account $(admin) \
		--maintainer $(admin)

# --------- Hook --------- #

# What the pre-push hook does: it records HEAD while main is checked out, and nothing
# on another branch. A maintainer of the Tansu project signs, as admin=<identity>.
pre_push_hook:  ## Record HEAD as the latest commit of the Tansu project, as the pre-push hook does on main
	TANSU_CONTRACT_ID=$(tansu_id) \
	TANSU_PROJECT_KEY=$(tansu_key) \
	TANSU_MAINTAINER=$(admin) \
	STELLAR_NETWORK=$(network) \
	pre-commit/tansu_pre_push.sh

# --------- NQG --------- #

nqg:  ## Voting weight of the admin identity from the NQG contract nqg=<contract id>
	stellar contract invoke \
	  --source-account $(admin) \
	  --network $(network) \
	  --id $(nqg) \
	  -- \
	  get_voting_power \
	  --user $(admin)

