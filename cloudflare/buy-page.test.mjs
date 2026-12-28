import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const DEVICE_ID = 'a'.repeat(32);

test('GET /buy serves the device-bound 100 USDT TRC20 checkout', async () => {
  const response = await worker.fetch(new Request('https://bullx.example/buy?deviceId=' + DEVICE_ID), {});
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /text\/html/);
  const html = await response.text();
  assert.match(html, /100 USDT/);
  assert.match(html, /TRON/);
  assert.match(html, /TRC20/);
  assert.match(html, /TTSUzPQ5z17KPk9pPHrWUHFu4cJTo62W1m/);
  assert.match(html, /TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t/);
  assert.match(html, new RegExp(DEVICE_ID));
  assert.match(html, /\/api\/payments\/verify/);
  assert.doesNotMatch(html, /BX1_[A-Za-z0-9_-]{43}/);
});

test('GET /buy without a valid device id does not permit payment verification', async () => {
  const response = await worker.fetch(new Request('https://bullx.example/buy'), {});
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /از دکمه خرید داخل برنامه BULLX باز کنید/);
  assert.match(html, /if\(!DEVICE_ID\)/);
});

test('GET /api/pricing publishes the same exact monthly price and payment network', async () => {
  const response = await worker.fetch(new Request('https://bullx.example/api/pricing'), {});
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.pricing.amount, 100);
  assert.equal(data.pricing.currency, 'USDT');
  assert.equal(data.pricing.network, 'TRON');
  assert.equal(data.pricing.tokenStandard, 'TRC20');
});
