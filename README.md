# Osero Resume-State Security Lab

Isolated, non-invasive regression research for `osero-io/kit`.

This repository does not modify the upstream project and does not connect to a live wallet, RPC endpoint, blockchain, or user funds. GitHub Actions checks out the pinned upstream commit into an ephemeral runner, injects a local Vitest security test, and runs it against the real source.

## Current hypothesis

A structurally valid `ExecutionResumeState` can carry a successful receipt hash that is unrelated to the transaction originally intended for the corresponding plan step. The adapter verifies receipt status and hash identity, but the reviewed resume-verification path does not compare the mined transaction's sender, recipient, calldata, or value with the planned request.

The first regression test checks two separate facts:
1. `validateResumeState` accepts a syntactically valid resume prefix with an arbitrary well-formed hash.
2. The shared execution engine treats that prefix as completed and starts at the next step.

This is a deterministic local harness, not yet proof that an external attacker can alter a consumer's persisted resume state or cause a harmful on-chain outcome.

## Pinned upstream source

- Repository: https://github.com/osero-io/kit
- Commit: `4b3e010bcb71e5acc7e50c38d9690784dbe46b69`

The workflow can be updated to test another explicitly reviewed commit.
