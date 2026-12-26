'use strict';

const { Wallet, getBytes, keccak256, toUtf8Bytes } = require('ethers');

const RELAYS = Object.freeze({
  ethereum: 'https://relay.flashbots.net',
  sepolia: 'https://relay-sepolia.flashbots.net',
});
const MAX_BUNDLE_TXS = 100;
const MAX_BUNDLE_BYTES = 300_000;

function normalizeSignedTransactions(txs) {
  if (!Array.isArray(txs) || txs.length < 1 || txs.length > MAX_BUNDLE_TXS) {
    throw new RangeError('bundle must contain 1-' + MAX_BUNDLE_TXS + ' signed transactions');
  }
  let bytes = 0;
  const normalized = txs.map((tx, index) => {
    if (typeof tx !== 'string' || !/^0x(?:[0-9a-fA-F]{2})+$/.test(tx)) {
      throw new TypeError('txs[' + index + '] must be a non-empty signed hex transaction');
    }
    bytes += (tx.length - 2) / 2;
    if (bytes > MAX_BUNDLE_BYTES) throw new RangeError('bundle exceeds ' + MAX_BUNDLE_BYTES + ' bytes');
    return tx;
  });
  return normalized;
}

function toBlockTag(value, label) {
  const block = typeof value === 'bigint' ? value : BigInt(value);
  if (block < 0n) throw new RangeError(label + ' must be a non-negative block number');
  return '0x' + block.toString(16);
}

function buildEthSendBundleRequest({ txs, targetBlock, minTimestamp, maxTimestamp, revertingTxHashes, replacementUuid, builders }) {
  const normalized = normalizeSignedTransactions(txs);
  const params = { txs: normalized, blockNumber: toBlockTag(targetBlock, 'targetBlock') };
  if (minTimestamp != null) {
    if (!Number.isSafeInteger(minTimestamp) || minTimestamp < 0) throw new RangeError('minTimestamp must be a non-negative integer');
    params.minTimestamp = minTimestamp;
  }
  if (maxTimestamp != null) {
    if (!Number.isSafeInteger(maxTimestamp) || maxTimestamp < 0) throw new RangeError('maxTimestamp must be a non-negative integer');
    if (minTimestamp != null && maxTimestamp < minTimestamp) throw new RangeError('maxTimestamp cannot be earlier than minTimestamp');
    params.maxTimestamp = maxTimestamp;
  }
  if (revertingTxHashes != null) {
    if (!Array.isArray(revertingTxHashes) || revertingTxHashes.some((hash) => !/^0x[0-9a-fA-F]{64}$/.test(hash))) {
      throw new TypeError('revertingTxHashes must be an array of 32-byte transaction hashes');
    }
    params.revertingTxHashes = [...revertingTxHashes];
  }
  if (replacementUuid != null) {
    if (typeof replacementUuid !== 'string' || !/^[0-9a-fA-F-]{16,64}$/.test(replacementUuid)) {
      throw new TypeError('replacementUuid must be a UUID-like string');
    }
    params.replacementUuid = replacementUuid;
  }
  if (builders != null) {
    if (!Array.isArray(builders) || builders.some((builder) => typeof builder !== 'string' || !builder.trim())) {
      throw new TypeError('builders must be an array of registered builder names');
    }
    params.builders = [...builders];
  }
  return Object.freeze({ jsonrpc: '2.0', id: 1, method: 'eth_sendBundle', params: [params] });
}

function buildMevSendBundleRequest({ targetBlock, maxBlock, body, privacy, metadata }) {
  if (!Array.isArray(body) || body.length < 1 || body.length > 100) throw new RangeError('MEV bundle body must contain 1-100 entries');
  let transactionCount = 0;
  const normalizedBody = body.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new TypeError('body[' + index + '] must be an object');
    if (typeof entry.hash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(entry.hash)) return { hash: entry.hash };
    if (typeof entry.tx === 'string' && /^0x(?:[0-9a-fA-F]{2})+$/.test(entry.tx) && typeof entry.canRevert === 'boolean') {
      transactionCount += 1;
      if (transactionCount > 1) throw new RangeError('Flashbots mev_sendBundle currently allows only one backrun transaction');
      return { tx: entry.tx, canRevert: entry.canRevert };
    }
    throw new TypeError('body[' + index + '] must contain a valid tx/canRevert or 32-byte hash');
  });
  const inclusion = { block: toBlockTag(targetBlock, 'targetBlock') };
  if (maxBlock != null) {
    const max = BigInt(maxBlock);
    const target = BigInt(targetBlock);
    if (max < target) throw new RangeError('maxBlock cannot be earlier than targetBlock');
    inclusion.maxBlock = toBlockTag(max, 'maxBlock');
  }
  const params = { version: 'v0.1', inclusion, body: normalizedBody };
  if (privacy != null) {
    if (!privacy || typeof privacy !== 'object' || Array.isArray(privacy)) throw new TypeError('privacy must be an object');
    const allowedHints = new Set(['calldata', 'contract_address', 'logs', 'function_selector', 'hash', 'tx_hash', 'full']);
    if (privacy.hints != null && (!Array.isArray(privacy.hints) || privacy.hints.some((hint) => !allowedHints.has(hint)))) {
      throw new TypeError('privacy.hints contains an unsupported hint');
    }
    if (privacy.builders != null && (!Array.isArray(privacy.builders) || privacy.builders.some((builder) => typeof builder !== 'string' || !builder))) {
      throw new TypeError('privacy.builders must be an array of builder names');
    }
    params.privacy = privacy;
  }
  if (metadata != null) {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new TypeError('metadata must be an object');
    params.metadata = metadata;
  }
  return Object.freeze({ jsonrpc: '2.0', id: 1, method: 'mev_sendBundle', params: [params] });
}

function buildEthCallBundleRequest({ txs, targetBlock, stateBlockNumber = 'latest', timestamp }) {
  const params = {
    txs: normalizeSignedTransactions(txs),
    blockNumber: toBlockTag(targetBlock, 'targetBlock'),
    stateBlockNumber: typeof stateBlockNumber === 'string' && stateBlockNumber.startsWith('0x')
      ? stateBlockNumber
      : (stateBlockNumber === 'latest' ? 'latest' : toBlockTag(stateBlockNumber, 'stateBlockNumber')),
  };
  if (timestamp != null) {
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) throw new RangeError('timestamp must be a non-negative integer');
    params.timestamp = timestamp;
  }
  return Object.freeze({ jsonrpc: '2.0', id: 1, method: 'eth_callBundle', params: [params] });
}

async function createFlashbotsSignature(body, authPrivateKey) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('body must be a JSON-RPC object');
  if (typeof authPrivateKey !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(authPrivateKey)) {
    throw new TypeError('authPrivateKey must be a 32-byte hex key');
  }
  const serialized = JSON.stringify(body);
  const wallet = new Wallet(authPrivateKey);
  const signature = await wallet.signMessage(getBytes(keccak256(toUtf8Bytes(serialized))));
  return wallet.address + ':' + signature;
}

async function callFlashbotsRelay({ body, authPrivateKey, relayUrl = RELAYS.ethereum, fetchImpl = globalThis.fetch }) {
  const parsed = new URL(relayUrl);
  if (!Object.values(RELAYS).includes(parsed.origin) || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new TypeError('relayUrl must be an official Flashbots relay endpoint');
  }
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is unavailable');
  const serialized = JSON.stringify(body);
  const signature = await createFlashbotsSignature(body, authPrivateKey);
  const response = await fetchImpl(parsed.origin, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Flashbots-Signature': signature },
    body: serialized,
  });
  const raw = await response.text();
  let payload;
  try { payload = JSON.parse(raw); } catch { throw new Error('Flashbots relay returned invalid JSON (HTTP ' + response.status + ')'); }
  if (!response.ok) throw new Error('Flashbots relay HTTP ' + response.status + ': ' + (payload && payload.error && payload.error.message || 'request rejected'));
  if (payload && payload.error) throw new Error('Flashbots RPC ' + payload.error.code + ': ' + payload.error.message);
  return payload;
}

module.exports = {
  RELAYS,
  buildEthSendBundleRequest,
  buildMevSendBundleRequest,
  buildEthCallBundleRequest,
  createFlashbotsSignature,
  callFlashbotsRelay,
};
