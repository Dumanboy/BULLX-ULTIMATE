import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScanTasks, parsePairSet } from '../src/universe.mjs';

test('builds every configured pair, both directions, and all published amount sizes', () => {
  const tasks = buildScanTasks([
    { id: 'ethereum', tokens: [
      { symbol: 'USDC', amounts: ['1', '10', '100'] },
      { symbol: 'WETH', amounts: ['0.01', '0.1'] },
      { symbol: 'WBTC', amounts: ['0.001'] },
    ] },
    { id: 'base', tokens: [
      { symbol: 'USDC', amounts: ['1'] },
      { symbol: 'WETH', amounts: ['0.01'] },
    ] },
  ]);
  assert.equal(tasks.length, 14);
  assert.ok(tasks.some((task) => task.chain === 'ethereum' && task.tokenIn === 'USDC' && task.amount === '1'));
  assert.ok(tasks.some((task) => task.chain === 'ethereum' && task.tokenIn === 'WETH' && task.tokenOut === 'USDC' && task.amount === '0.01'));
  assert.ok(tasks.some((task) => task.chain === 'base'));
});

test('applies chain-scoped whitelist and blacklist filters without affecting other chains', () => {
  const chains = [
    { id: 'ethereum', tokens: [{ symbol: 'USDC', amounts: ['1'] }, { symbol: 'WETH', amounts: ['0.1'] }, { symbol: 'WBTC', amounts: ['0.01'] }] },
    { id: 'base', tokens: [{ symbol: 'USDC', amounts: ['1'] }, { symbol: 'WETH', amounts: ['0.1'] }] },
  ];
  const tasks = buildScanTasks(chains, {
    whitelist: parsePairSet('ethereum:USDC/WETH,base:USDC/WETH'),
    blacklist: parsePairSet('ethereum:USDC/WETH'),
  });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].chain, 'base');
});

test('deduplicates duplicate token pair sizes and ignores invalid token rows', () => {
  const tasks = buildScanTasks([{ id: 'bsc', tokens: [
    { symbol: 'USDC', amounts: ['1', '1', '10'] },
    { symbol: 'USDC', amounts: ['5'] },
    { symbol: '', amounts: ['100'] },
    { symbol: 'WBNB', amounts: ['0.1'] },
    null,
  ] }]);
  assert.equal(tasks.length, 3);
  assert.deepEqual(tasks.map((task) => task.amount), ['1', '10', '0.1']);
});
