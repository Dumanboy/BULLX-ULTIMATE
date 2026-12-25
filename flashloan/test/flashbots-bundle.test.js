'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyMessage, getBytes, keccak256, toUtf8Bytes } = require('ethers');
const {
  RELAYS,
  buildEthSendBundleRequest,
  buildMevSendBundleRequest,
  buildEthCallBundleRequest,
  createFlashbotsSignature,
  callFlashbotsRelay,
} = require('../src/flashbots-bundle');

const AUTH_KEY = '0x' + '11'.repeat(32);
const SIGNED_TX = '0x02' + 'ab'.repeat(32);

test('builds a bounded eth_sendBundle request for the target block', () => {
  const request = buildEthSendBundleRequest({
    txs: [SIGNED_TX],
    targetBlock: 12345,
    minTimestamp: 1700000000,
    maxTimestamp: 1700000012,
    revertingTxHashes: ['0x' + '12'.repeat(32)],
  });
  assert.equal(request.method, 'eth_sendBundle');
  assert.equal(request.params[0].blockNumber, '0x3039');
  assert.deepEqual(request.params[0].txs, [SIGNED_TX]);
});

test('builds a MEV-Share v0.1 bundle with inclusion range and privacy policy', () => {
  const request = buildMevSendBundleRequest({
    targetBlock: 100,
    maxBlock: 102,
    body: [{ hash: '0x' + '22'.repeat(32) }, { tx: SIGNED_TX, canRevert: false }],
    privacy: { hints: ['hash'], builders: ['flashbots'] },
    metadata: { originId: 'bullx-test' },
  });
  assert.equal(request.method, 'mev_sendBundle');
  assert.equal(request.params[0].version, 'v0.1');
  assert.equal(request.params[0].inclusion.block, '0x64');
  assert.equal(request.params[0].inclusion.maxBlock, '0x66');
});

test('builds a simulation request with state block context', () => {
  const request = buildEthCallBundleRequest({ txs: [SIGNED_TX], targetBlock: 50, stateBlockNumber: 'latest' });
  assert.equal(request.method, 'eth_callBundle');
  assert.equal(request.params[0].blockNumber, '0x32');
  assert.equal(request.params[0].stateBlockNumber, 'latest');
});

test('Flashbots auth header signs the exact JSON body hash using EIP-191', async () => {
  const request = buildEthSendBundleRequest({ txs: [SIGNED_TX], targetBlock: 99 });
  const header = await createFlashbotsSignature(request, AUTH_KEY);
  const separator = header.indexOf(':');
  const address = header.slice(0, separator);
  const signature = header.slice(separator + 1);
  assert.equal(verifyMessage(getBytes(keccak256(toUtf8Bytes(JSON.stringify(request)))), signature), address);
});

test('relay client posts the signed body to the official endpoint', async () => {
  let observed;
  const request = buildEthSendBundleRequest({ txs: [SIGNED_TX], targetBlock: 100 });
  const response = await callFlashbotsRelay({
    body: request,
    authPrivateKey: AUTH_KEY,
    relayUrl: RELAYS.sepolia,
    fetchImpl: async (url, options) => {
      observed = { url, options };
      return { ok: true, status: 200, text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result: { bundleHash: '0xabc' } }) };
    },
  });
  assert.equal(observed.url, RELAYS.sepolia);
  assert.ok(observed.options.headers['X-Flashbots-Signature'].startsWith('0x'));
  assert.equal(response.result.bundleHash, '0xabc');
});

test('accepts optional eth_sendBundle UUID and registered builders', () => {
  const request = buildEthSendBundleRequest({
    txs: [SIGNED_TX],
    targetBlock: 101,
    replacementUuid: '12345678-1234-1234-abcd-123456789abc',
    builders: ['builder0x69'],
  });
  assert.equal(request.params[0].replacementUuid, '12345678-1234-1234-abcd-123456789abc');
  assert.deepEqual(request.params[0].builders, ['builder0x69']);
});

test('rejects malformed, oversized and non-Flashbots relay requests', async () => {
  assert.throws(() => buildEthSendBundleRequest({ txs: ['0xzz'], targetBlock: 1 }), /signed hex/);
  assert.throws(() => buildEthSendBundleRequest({ txs: [], targetBlock: 1 }), /must contain/);
  assert.throws(() => buildEthSendBundleRequest({ txs: [SIGNED_TX], targetBlock: -1 }), /non-negative/);
  assert.throws(() => buildMevSendBundleRequest({ targetBlock: 10, maxBlock: 9, body: [{ tx: SIGNED_TX, canRevert: false }] }), /earlier/);
  assert.throws(() => buildMevSendBundleRequest({ targetBlock: 10, body: [{ tx: SIGNED_TX, canRevert: false }, { tx: SIGNED_TX, canRevert: false }] }), /only one backrun/);
  const oversized = '0x' + 'ab'.repeat(300_001);
  assert.throws(() => buildEthSendBundleRequest({ txs: [oversized], targetBlock: 1 }), /exceeds/);
  assert.throws(() => buildEthCallBundleRequest({ txs: [oversized], targetBlock: 1 }), /exceeds/);
  await assert.rejects(() => callFlashbotsRelay({
    body: { jsonrpc: '2.0', id: 1, method: 'eth_sendBundle', params: [] },
    authPrivateKey: AUTH_KEY,
    relayUrl: 'https://example.com',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => '{}' }),
  }), /official Flashbots/);
});
