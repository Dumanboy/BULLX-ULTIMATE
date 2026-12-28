import test from 'node:test';
import assert from 'node:assert/strict';
import { OPERATOR_TOOL_CATALOG, normalizeOperatorPlan, buildOperatorSystemPrompt } from './operator-module.js';

test('operator planner exposes general writing and BULLX read-only tools', () => {
  const ids = OPERATOR_TOOL_CATALOG.map((item) => item.id);
  assert.ok(ids.includes('GENERATE_CONTENT'));
  assert.ok(ids.includes('BULLX_SCAN'));
  assert.ok(ids.includes('BULLX_FLASH_LIQUIDITY'));
  assert.ok(ids.includes('GITHUB_REPO_STATUS'));
});
test('external write capabilities are explicitly approval-gated', () => {
  for (const id of ['GITHUB_CREATE_ISSUE', 'SEND_TELEGRAM_MESSAGE']) {
    const item = OPERATOR_TOOL_CATALOG.find((tool) => tool.id === id);
    assert.equal(item.mode, 'EXTERNAL_WRITE');
    assert.equal(item.approvalRequired, true);
  }
});
test('planner output is normalized', () => {
  const plan = normalizeOperatorPlan('\x60\x60\x60json\\n{"summary":"status","actions":[{"tool":"BULLX_STATUS","args":{},"reason":"requested"}],"unsupportedActions":["trade requires an executor"]}\\n\x60\x60\x60');
  assert.equal(plan.actions[0].tool, 'BULLX_STATUS');
  assert.equal(plan.summary, 'status');
  assert.equal(plan.unsupportedActions[0], 'trade requires an executor');
});
test('malformed plans fail closed', () => {
  assert.throws(() => normalizeOperatorPlan('not json'));
  assert.throws(() => normalizeOperatorPlan('[]'));
});
test('system prompt refuses arbitrary shell and unsupported financial execution', () => {
  const prompt = buildOperatorSystemPrompt();
  assert.match(prompt, /Never emit shell commands/);
  assert.match(prompt, /unsupported action/i);
});
