// Hash-chained spend receipts. Each receipt commits to the previous one,
// so editing or deleting history breaks verification. The exported bundle
// is a plain JSON document designed to be anchored on permanent storage
// (e.g. Arweave) by the operator — this module makes no network calls.

export function canonicalize(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(value[k])).join(",") + "}";
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  // Node >= 19 and browsers both expose globalThis.crypto.subtle.
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const GENESIS = "0".repeat(64);

export async function appendReceipt(receipts, fields) {
  const prevHash = receipts.length ? receipts[receipts.length - 1].hash : GENESIS;
  const body = { seq: receipts.length, prevHash, ...fields };
  const hash = await sha256Hex(canonicalize(body));
  const receipt = { ...body, hash };
  receipts.push(receipt);
  return receipt;
}

export async function verifyChain(receipts) {
  let prevHash = GENESIS;
  for (let i = 0; i < receipts.length; i++) {
    const { hash, ...body } = receipts[i];
    if (body.seq !== i) return { ok: false, at: i, error: "sequence gap" };
    if (body.prevHash !== prevHash) return { ok: false, at: i, error: "prevHash mismatch" };
    const expected = await sha256Hex(canonicalize(body));
    if (expected !== hash) return { ok: false, at: i, error: "hash mismatch (tampered receipt)" };
    prevHash = hash;
  }
  return { ok: true, count: receipts.length, head: prevHash };
}

export function exportBundle(receipts, exportedAt) {
  return {
    format: "agentspend-ledger/v1",
    exportedAt,
    receiptCount: receipts.length,
    head: receipts.length ? receipts[receipts.length - 1].hash : GENESIS,
    receipts,
    anchoring:
      "Anchor this JSON bundle on permanent storage (e.g. Arweave) and record the transaction id next to the head hash; anyone can then re-verify the chain offline.",
  };
}
