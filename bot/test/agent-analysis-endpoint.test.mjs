import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

test('Android scan agent endpoint requires the internal service token and validates payloads before running agents', { timeout: 30_000 }, async () => {
  const port = 20_000 + (process.pid % 30_000);
  const child = spawn(process.execPath, ['bot/src/index.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      BOT_ENABLED: 'false',
      BULLX_INTERNAL_SERVICE_TOKEN: 'test-internal-analysis-token',
      BULLX_API_BASE_URL: 'http://127.0.0.1:1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString().slice(-2000); });
  child.stderr.on('data', (chunk) => { output += chunk.toString().slice(-2000); });

  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  try {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      if (child.exitCode !== null) throw new Error('BULLX server exited: ' + output);
      try {
        const response = await fetch(base + '/health');
        if (response.ok) { ready = true; break; }
      } catch {}
      await sleep(100);
    }
    assert.equal(ready, true, 'BULLX Cloud Monitor must start for the route integration test');

    const unauthorized = await fetch(base + '/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(unauthorized.status, 401);

    const wrongToken = await fetch(base + '/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-bullx-internal-service-token': 'wrong-token' },
      body: '{}',
    });
    assert.equal(wrongToken.status, 401);

    const validTokenInvalidPayload = await fetch(base + '/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-bullx-internal-service-token': 'test-internal-analysis-token' },
      body: '{}',
    });
    assert.equal(validTokenInvalidPayload.status, 400);
    assert.deepEqual(await validTokenInvalidPayload.json(), { error: 'A task and opportunity are required' });

    const agents = await fetch(base + '/agents').then((response) => response.json());
    assert.equal(agents.recentRuns, 0, 'invalid or unauthenticated requests must not run the agent team');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((resolve) => child.once('exit', resolve)),
      sleep(2_000),
    ]);
  }
});
