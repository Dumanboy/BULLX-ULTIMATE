import test from "node:test";
import assert from "node:assert/strict";
import {
  isPublicSignalClaimable,
  normalizePublicClaimRequest,
  toPublicSignal,
} from "./public-claim-core.js";

const now = Date.parse("2026-12-28T12:00:00.000Z");

test("public claim accepts only a bounded opaque signal id", () => {
  assert.deepEqual(normalizePublicClaimRequest({ signalId: "sig_123-abc" }), { signalId: "sig_123-abc" });
  assert.equal(normalizePublicClaimRequest(null), null);
  assert.equal(normalizePublicClaimRequest({ signalId: "../admin" }), null);
  assert.equal(normalizePublicClaimRequest({ signalId: "x".repeat(129) }), null);
  assert.equal(normalizePublicClaimRequest({ signalId: 123 }), null);
});

test("only active, unexpired armed signals are publicly claimable", () => {
  const valid = { status: "armed", expires_at: new Date(now + 1000).toISOString() };
  assert.equal(isPublicSignalClaimable(valid, now), true);
  assert.equal(isPublicSignalClaimable({ ...valid, status: "delivered" }, now), false);
  assert.equal(isPublicSignalClaimable({ ...valid, expires_at: new Date(now).toISOString() }, now), false);
  assert.equal(isPublicSignalClaimable({ ...valid, expires_at: "invalid" }, now), false);
  assert.equal(isPublicSignalClaimable({ ...valid, claim_expires_at: new Date(now + 500).toISOString() }, now), false);
});

test("public projection never leaks private intent or owner fields", () => {
  const result = toPublicSignal({
    id: "sig_1",
    symbol: "WETH/USDC",
    chain: "ethereum",
    buy_dex: "Uniswap",
    sell_dex: "Sushi",
    buy_price: 1,
    sell_price: 1.1,
    gross_pct: 10,
    net_pct: 2,
    liquidity_usd: 100000,
    amount_usd: 1000,
    slippage_bps: 25,
    intent_json: '{"private":"payload"}',
    owner_private_key: "never-return",
    user_id: "private-user",
  });
  assert.equal(result.symbol, "WETH/USDC");
  assert.equal("intent_json" in result, false);
  assert.equal("owner_private_key" in result, false);
  assert.equal("user_id" in result, false);
});