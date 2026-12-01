# Review these tool versions when refreshing dependencies.
FROM oven/bun:1.4.5 AS bun
FROM rust:1.100.0-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
COPY resolve.sh /opt/dependencies/resolve.sh
ENV HOME=/tmp/home CARGO_HOME=/tmp/cargo GIT_CONFIG_NOSYSTEM=1
WORKDIR /tmp
ENTRYPOINT ["bash", "/opt/dependencies/resolve.sh"]
