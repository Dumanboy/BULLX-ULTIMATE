import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkerApiHeaders } from '../src/worker-auth.mjs';

test('uses the exact scoped internal-token header expected by the BULLX Worker', () => {
  const headers = buildWorkerApiHeaders({ internalServiceToken: 'test-secret' });
  assert.equal(headers['x-bullx-internal-service-token'], 'test-secret');
  assert.equal(headers.authorization, undefined);
  assert.equal(headers['x-bullx-access-code'], undefined);
});

test('keeps license/device auth as a fallback without replacing scoped service auth', () => {
  const headers = buildWorkerApiHeaders({
    internalServiceToken: 'service-secret',
    accessCode: 'license-code',
    deviceId: '0123456789abcdef0123456789abcdef',
  });
  assert.equal(headers['x-bullx-internal-service-token'], 'service-secret');
  assert.equal(headers['x-bullx-access-code'], 'license-code');
  assert.equal(headers['x-bullx-device-id'], '0123456789abcdef0123456789abcdef');
});
