# HackerNoon submission draft — Decentralize AI Hackathon, Round 2

**Title:** AgentSpend Ledger: Budget Guardrails and Tamper-Evident Receipts for AI Agents That Spend Money

**Tags (must include at least one sponsored tag + the universal tags):**
#decentralize-ai #decentralize-ai-hackathon #ai-agent-tokens #crypto-ai-trading
#decentralized-ai #agentic-ai #open-source #web3-development

---

## The problem

AI agents are starting to spend money on their own: renting GPU time, buying data,
placing trades. Most agent frameworks hand the agent a wallet or an API key and hope.
That is backwards. The owner needs two things before any money moves: a policy that
decides whether a spend is allowed, and a receipt trail they can audit afterwards
without trusting the agent, the framework, or a centralized dashboard that can be
quietly edited.

## What I built

AgentSpend Ledger is a small, dependency-free policy and audit layer for agent
spending, built for the Decentralize AI Hackathon (Round 2).

Every spend request is evaluated against a per-agent policy:

- daily cap and per-transaction cap per agent
- merchant and category allowlists
- a human-approval threshold, so large spends pause for a person instead of auto-approving
- a global kill switch that denies everything
- unknown or disabled agents denied by default

Every decision — approved, denied, or needs approval — is appended to a hash-chained
receipt ledger. Each receipt is SHA-256 over canonical JSON and commits to the
previous receipt's hash, starting from a genesis hash. Editing an amount or deleting
a receipt breaks verification, and verification runs offline with no server to trust.

The ledger exports as one JSON bundle with its head hash, designed to be anchored on
permanent storage such as Arweave: publish the bundle, record the transaction id next
to the head hash, and an agent's entire spend history becomes publicly auditable
forever. That is the data-sovereignty piece: the owner, not the platform, holds the
proof of what their agent did with their money.

## Why this fits the agent economy

The MEXC track of this hackathon is about AI agent economies and AI-powered trading.
Agent economies do not scale on trust; they scale when a human can safely delegate a
budget. A research agent with a $50/day cap that can only pay GPU marketplaces and
data APIs, and a trading agent that needs human approval above $75, are delegations a
person can actually sign. The receipt chain is what makes that delegation auditable
by anyone, which is exactly the verifiable-AI layer decentralized infrastructure is
supposed to provide.

## Verifiable evidence

- Live demo: https://sarjitos.github.io/agentspend-ledger/
- Source (MIT): https://github.com/sarjitos/agentspend-ledger
- Test suite: 13 tests covering policy rules, daily-cap accounting, chain
  verification, and tamper/deletion detection — `node --test "tests/*.test.mjs"`
- No build step and no dependencies: the same ES modules run in the browser demo
  and in Node.

## Honest scope

This is a policy and audit layer, not a payment rail: it decides and records, it does
not move funds, and anchoring the exported bundle on Arweave is an operator step the
format is designed for rather than something the demo performs. Next steps would be
signed receipts per agent key, multi-currency budgets, and a Nosana deployment where
the agent's compute spend is metered through the same ledger.
