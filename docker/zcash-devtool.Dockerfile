# Builds zcash-devtool (ECC's reference wallet CLI) for public testnet use.
# Build:  docker build -f docker/zcash-devtool.Dockerfile -t pocketpilot/zcash-devtool .
# Run:    docker run --rm -t -v "${PWD}/wallets:/wallets" pocketpilot/zcash-devtool wallet -w /wallets/agent --help
#         (-t is required: --all-features includes `tui`, which needs a terminal. Wrappers: scripts/zdt.ps1, scripts/zdt.sh)
# If `--all-features` fails, retry the cargo line without it.

FROM rust:1-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
      git clang libclang-dev pkg-config protobuf-compiler libssl-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone --depth 1 https://github.com/zcash/zcash-devtool .
RUN cargo build --release --all-features

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/target/release/zcash-devtool /usr/local/bin/zcash-devtool
WORKDIR /wallets
ENTRYPOINT ["zcash-devtool"]
