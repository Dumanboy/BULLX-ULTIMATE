import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { appendScanSample, readScanSamples } from '../src/scan-journal.mjs';

test('journal stores sanitized quote records but no request credentials', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'bullx-journal-'));
  try {
    await appendScanSample(dir, { chain: 'base', pair: 'USDC/WETH', taskAmount: '100', accessCode: 'not-to-store',
      opportunities: [{ pair: 'USDC/WETH', inputToken: 'USDC', outputToken: 'WETH', inputAmount: '100',
        positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT', netProfitUsd: '2', netProfitPercent: '0.3',
        buy: { dex: 'Uni', pool: '0x1', feeTier: 500 }, sell: { dex: 'Sushi', pool: '0x2' }, privateKey: 'not-to-store' }] });
    const records = await readScanSamples(dir);
    assert.equal(records.length, 1);
    assert.equal(records[0].opportunities[0].netProfitUsd, '2');
    const raw = await readFile(path.join(dir, 'quote-history.jsonl'), 'utf8');
    assert.equal(raw.includes('not-to-store'), false);
    assert.equal(raw.includes('privateKey'), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
