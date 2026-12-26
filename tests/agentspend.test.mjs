import { test } from "node:test";
import assert from "node:assert/strict";
import { createPolicy, evaluateSpend, spentToday, REASONS } from "../src/policy.js";
import { appendReceipt, verifyChain, exportBundle, canonicalize, GENESIS } from "../src/ledger.js";

const policy = createPolicy({
  agents: {
    "research-agent": {
      enabled: true, dailyCap: 50, perTxCap: 20, approvalAbove: 10,
      merchants: ["gpu-market", "data-api"], categories: ["compute", "data"],
    },
    "trading-agent": {
      enabled: true, dailyCap: 200, perTxCap: 100, approvalAbove: 75,
      merchants: ["exchange"], categories: ["trading"],
    },
    "retired-agent": { enabled: false, dailyCap: 10, perTxCap: 10 },
  },
});
const day = "2027-01-10";
const req = (over = {}) => ({
  agentId: "research-agent", merchant: "gpu-market", category: "compute", amount: 5, day, ...over,
});

test("approves a spend within policy and reports remaining budget", () => {
  const r = evaluateSpend(policy, [], req());
  assert.equal(r.decision, "approved");
  assert.equal(r.remainingToday, 45);
});

test("kill switch denies everything", () => {
  const r = evaluateSpend({ ...policy, killSwitch: true }, [], req());
  assert.equal(r.decision, "denied");
  assert.equal(r.reason, REASONS.KILL_SWITCH);
});

test("unknown and disabled agents are denied", () => {
  assert.equal(evaluateSpend(policy, [], req({ agentId: "ghost" })).reason, REASONS.AGENT_UNKNOWN);
  assert.equal(evaluateSpend(policy, [], req({ agentId: "retired-agent" })).reason, REASONS.AGENT_DISABLED);
});

test("merchant and category allowlists are enforced", () => {
  assert.equal(evaluateSpend(policy, [], req({ merchant: "casino" })).reason, REASONS.MERCHANT_NOT_ALLOWED);
  assert.equal(evaluateSpend(policy, [], req({ category: "ads" })).reason, REASONS.CATEGORY_NOT_ALLOWED);
});

test("per-transaction cap is enforced", () => {
  assert.equal(evaluateSpend(policy, [], req({ amount: 21 })).reason, REASONS.PER_TX_CAP);
});

test("daily cap counts only approved receipts from the same day", () => {
  const receipts = [
    { agentId: "research-agent", day, decision: "approved", amount: 48 },
    { agentId: "research-agent", day, decision: "denied", amount: 100 },
    { agentId: "research-agent", day: "2027-01-09", decision: "approved", amount: 100 },
    { agentId: "trading-agent", day, decision: "approved", amount: 100 },
  ];
  assert.equal(spentToday(receipts, "research-agent", day), 48);
  assert.equal(evaluateSpend(policy, receipts, req({ amount: 5 })).reason, REASONS.DAILY_CAP);
  assert.equal(evaluateSpend(policy, receipts, req({ amount: 2 })).decision, "approved");
});

test("large spends need human approval instead of auto-approving", () => {
  const r = evaluateSpend(policy, [], req({ amount: 15 }));
  assert.equal(r.decision, "needs_approval");
  assert.equal(r.reason, REASONS.APPROVAL_REQUIRED);
});

test("invalid amounts are denied", () => {
  for (const amount of [0, -5, NaN, Infinity, "5"]) {
    assert.equal(evaluateSpend(policy, [], req({ amount })).reason, REASONS.INVALID_AMOUNT);
  }
});

test("receipts form a verifiable hash chain starting at genesis", async () => {
  const receipts = [];
  const a = await appendReceipt(receipts, { ...req(), decision: "approved", reason: REASONS.OK });
  const b = await appendReceipt(receipts, { ...req({ amount: 99 }), decision: "denied", reason: REASONS.PER_TX_CAP });
  assert.equal(a.prevHash, GENESIS);
  assert.equal(b.prevHash, a.hash);
  const v = await verifyChain(receipts);
  assert.equal(v.ok, true);
  assert.equal(v.head, b.hash);
});

test("tampering with a receipt breaks verification", async () => {
  const receipts = [];
  await appendReceipt(receipts, { ...req(), decision: "approved", reason: REASONS.OK });
  await appendReceipt(receipts, { ...req(), decision: "approved", reason: REASONS.OK });
  receipts[0] = { ...receipts[0], amount: 5000 }; // quietly inflate history
  const v = await verifyChain(receipts);
  assert.equal(v.ok, false);
  assert.equal(v.at, 0);
});

test("deleting a receipt breaks verification", async () => {
  const receipts = [];
  await appendReceipt(receipts, { ...req(), decision: "approved", reason: REASONS.OK });
  await appendReceipt(receipts, { ...req(), decision: "approved", reason: REASONS.OK });
  const v = await verifyChain(receipts.slice(1));
  assert.equal(v.ok, false);
});

test("canonicalize is key-order independent", () => {
  assert.equal(canonicalize({ b: 1, a: { d: 2, c: 3 } }), canonicalize({ a: { c: 3, d: 2 }, b: 1 }));
});

test("export bundle carries head hash and count for anchoring", async () => {
  const receipts = [];
  const r = await appendReceipt(receipts, { ...req(), decision: "approved", reason: REASONS.OK });
  const bundle = exportBundle(receipts, "2027-01-10T00:00:00Z");
  assert.equal(bundle.format, "agentspend-ledger/v1");
  assert.equal(bundle.head, r.hash);
  assert.equal(bundle.receiptCount, 1);
});
