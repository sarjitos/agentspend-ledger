// AgentSpend Ledger — policy engine for autonomous AI-agent spending.
// Pure functions, no dependencies: runs in the browser and in Node.

export const REASONS = {
  OK: "within policy",
  KILL_SWITCH: "kill switch is on",
  AGENT_UNKNOWN: "agent is not registered",
  AGENT_DISABLED: "agent is disabled",
  MERCHANT_NOT_ALLOWED: "merchant is not on the allowlist",
  CATEGORY_NOT_ALLOWED: "category is not allowed for this agent",
  PER_TX_CAP: "amount exceeds the per-transaction cap",
  DAILY_CAP: "amount exceeds the remaining daily budget",
  APPROVAL_REQUIRED: "amount requires human approval",
  INVALID_AMOUNT: "amount must be a positive number",
};

export function createPolicy({ killSwitch = false, agents = {} } = {}) {
  return { killSwitch, agents };
}

export function spentToday(receipts, agentId, day) {
  return receipts
    .filter((r) => r.agentId === agentId && r.day === day && r.decision === "approved")
    .reduce((sum, r) => sum + r.amount, 0);
}

/**
 * Evaluate one spend request against the policy.
 * Returns { decision: "approved" | "denied" | "needs_approval", reason, remainingToday }
 */
export function evaluateSpend(policy, receipts, request) {
  const { agentId, merchant, category, amount, day } = request;
  const deny = (reason, remainingToday = 0) => ({ decision: "denied", reason, remainingToday });

  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return deny(REASONS.INVALID_AMOUNT);
  }
  if (policy.killSwitch) return deny(REASONS.KILL_SWITCH);

  const agent = policy.agents[agentId];
  if (!agent) return deny(REASONS.AGENT_UNKNOWN);
  if (agent.enabled === false) return deny(REASONS.AGENT_DISABLED);

  const remainingToday = Math.max(0, agent.dailyCap - spentToday(receipts, agentId, day));

  if (Array.isArray(agent.merchants) && agent.merchants.length > 0 && !agent.merchants.includes(merchant)) {
    return deny(REASONS.MERCHANT_NOT_ALLOWED, remainingToday);
  }
  if (Array.isArray(agent.categories) && agent.categories.length > 0 && !agent.categories.includes(category)) {
    return deny(REASONS.CATEGORY_NOT_ALLOWED, remainingToday);
  }
  if (amount > agent.perTxCap) return deny(REASONS.PER_TX_CAP, remainingToday);
  if (amount > remainingToday) return deny(REASONS.DAILY_CAP, remainingToday);
  if (typeof agent.approvalAbove === "number" && amount > agent.approvalAbove) {
    return { decision: "needs_approval", reason: REASONS.APPROVAL_REQUIRED, remainingToday };
  }
  return { decision: "approved", reason: REASONS.OK, remainingToday: remainingToday - amount };
}
