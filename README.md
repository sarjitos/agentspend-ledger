# AgentSpend Ledger

Budget guardrails for autonomous AI agents, with a tamper-evident receipt ledger.

AI agents are starting to spend money on their own: GPU time, data APIs, trades.
The missing piece is not another wallet — it is a policy layer that decides, before
money moves, whether a spend is allowed, and a receipt trail the owner can audit
afterwards without trusting the agent or the platform.

## What it does

Every spend request from an agent is evaluated against a policy:

- **Per-agent daily cap** and **per-transaction cap**
- **Merchant and category allowlists** per agent
- **Human-approval threshold**: large spends return `needs_approval` instead of auto-approving
- **Kill switch**: one flag denies everything
- Unknown or disabled agents are denied by default

Every decision — approved, denied, or needs approval — is appended to a
**hash-chained receipt ledger** (SHA-256 over canonical JSON, each receipt commits
to the previous hash). Editing or deleting history breaks verification, which anyone
can run offline. The ledger exports as a single JSON bundle designed to be anchored
on permanent storage (e.g. Arweave): publish the bundle, record the transaction id
next to the head hash, and the spend history becomes publicly auditable forever.

## Run it

Demo (no build step, no dependencies):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Tests (Node 20+):

```bash
node --test "tests/*.test.mjs"
# 13 tests: policy rules, daily-cap accounting, chain verification, tamper detection
```

## Layout

- `src/policy.js` — pure policy engine (`evaluateSpend`, `spentToday`)
- `src/ledger.js` — canonical JSON, SHA-256 hash chain, `verifyChain`, `exportBundle`
- `index.html` — interactive demo using the same modules
- `tests/agentspend.test.mjs` — test suite

## Honest scope

This is a policy and audit layer, not a payment rail: it decides and records, it does
not move funds. The export bundle is anchor-ready, but anchoring itself (and any
on-chain settlement) is left to the operator. Amounts are plain numbers in one
currency unit per deployment.

## License

MIT
