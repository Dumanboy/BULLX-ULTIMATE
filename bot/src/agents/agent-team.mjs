import { runHummingbotScout } from './hummingbot-scout.mjs';
import { runZeroXQuoteAuditor } from './zerox-quote-auditor.mjs';
import { runGoPlusSecurityAgent } from './goplus-security-agent.mjs';
import { runRpcThreatWatcher } from './rpc-threat-watcher.mjs';
import { runTenderlySimulator } from './tenderly-simulator.mjs';
import { runMevGuardian } from './mev-guardian.mjs';
import { getAgentTeamStatus, superviseAgentEvidence, formatSupervisorSummary } from './bullx-ai-supervisor.mjs';
import { buildAstraTelegramBrief } from '../ai-brief.mjs';
import { agentResult, safeText } from './agent-utils.mjs';

const cache = new Map();
const CACHE_LIMIT = 500;

function cacheKey(id, task, opportunity) {
  const chain = String(task?.chain ?? opportunity?.chain ?? opportunity?.chainId ?? '').toLowerCase();
  const input = String(task?.tokenIn ?? opportunity?.inputToken ?? '').toLowerCase();
  const output = String(task?.tokenOut ?? opportunity?.outputToken ?? '').toLowerCase();
  const addresses = [
    opportunity?.inputTokenAddress,
    opportunity?.outputTokenAddress,
  ].map((value) => String(value ?? '').toLowerCase()).sort();
  if (id === 'GOPLUS_SECURITY' || id === 'RPC_THREAT_WATCHER') {
    return id + '|' + [chain, ...addresses, ...[input, output].sort()].join('|');
  }
  if (id === 'MEV_GUARDIAN') return id + '|' + chain;
  if (id === 'HUMMINGBOT_SCOUT') return id + '|' + [chain, ...[input, output].sort()].join('|');
  return id + '|' + [chain, input, output, String(task?.amount ?? opportunity?.inputAmount ?? '')].join('|');
}

async function cachedRun(id, task, opportunity, ttlMs, fn) {
  const key = cacheKey(id, task, opportunity);
  const existing = cache.get(key);
  if (existing && Date.now() - existing.at < ttlMs) return existing.value;
  const promise = Promise.resolve().then(fn);
  cache.set(key, { at: Date.now(), value: promise });
  try {
    const value = await promise;
    cache.set(key, { at: Date.now(), value });
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
    return value;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

async function safely(id, task, opportunity, ttlMs, fn) {
  try {
    return await cachedRun(id, task, opportunity, ttlMs, fn);
  } catch (error) {
    return agentResult(id, 'DEGRADED', { reason: safeText(error?.message || String(error), 180) });
  }
}

function compactEvidence(results) {
  const output = {};
  for (const [id, row] of Object.entries(results)) {
    output[id] = {
      status: row?.status || 'UNKNOWN',
      highRisk: row?.highRisk === true,
      reason: safeText(row?.reason, 160),
      riskFlags: Array.isArray(row?.riskFlags) ? row.riskFlags.slice(0, 8).map((value) => safeText(value, 48)) : [],
      criticalCount: Number(row?.criticalCount || 0),
      highCount: Number(row?.highCount || 0),
      liquidityAvailable: row?.liquidityAvailable === true,
      simulationExecuted: row?.simulationExecuted === true,
      gasPressure: row?.elevatedTipPressure === true,
      elevatedTipPressure: row?.elevatedTipPressure === true,
      crossConnectorSpreadBps: Number.isFinite(Number(row?.crossConnectorSpreadBps)) ? Number(row.crossConnectorSpreadBps) : null,
    };
  }
  return output;
}

export function bullxAgentTeamStatus(env = process.env) {
  return getAgentTeamStatus(env);
}

export async function runBullxAgentTeam({
  task,
  opportunity,
  event,
  apiRequest,
  env = process.env,
  fetchImpl = globalThis.fetch,
  includeAi = true,
} = {}) {
  const input = { task, opportunity, env, fetchImpl };
  const jobs = await Promise.all([
    safely('HUMMINGBOT_SCOUT', task, opportunity, 45_000, () => runHummingbotScout(input)),
    safely('ZEROX_QUOTE_AUDITOR', task, opportunity, 20_000, () => runZeroXQuoteAuditor(input)),
    safely('GOPLUS_SECURITY', task, opportunity, 180_000, () => runGoPlusSecurityAgent(input)),
    safely('RPC_THREAT_WATCHER', task, opportunity, 60_000, () => runRpcThreatWatcher(input)),
    runTenderlySimulator(input).catch((error) => agentResult('TENDERLY_SIMULATOR', 'DEGRADED', {
      reason: safeText(error?.message || String(error), 180),
    })),
    safely('MEV_GUARDIAN', task, opportunity, 60_000, () => runMevGuardian(input)),
  ]);
  const ids = ['HUMMINGBOT_SCOUT', 'ZEROX_QUOTE_AUDITOR', 'GOPLUS_SECURITY', 'RPC_THREAT_WATCHER', 'TENDERLY_SIMULATOR', 'MEV_GUARDIAN'];
  const results = Object.fromEntries(ids.map((id, index) => [id, jobs[index]]));
  const supervisor = superviseAgentEvidence(results);
  const sanitizedEvidence = compactEvidence(results);
  let aiReview = null;

  if (includeAi && typeof apiRequest === 'function') {
    try {
      aiReview = await buildAstraTelegramBrief(
        apiRequest,
        { ...(event || {}), agentEvidence: sanitizedEvidence, supervisorVerdict: supervisor.status },
        { env, fetchImpl, agentEvidence: sanitizedEvidence },
      );
    } catch (error) {
      aiReview = {
        provider: 'NONE',
        answer: 'تحلیل زبانی مدیر مرکزی در دسترس نبود: ' + safeText(error?.message || String(error), 120),
      };
    }
  }

  return Object.freeze({
    version: '1.21.0',
    mode: 'READ_ONLY_MULTI_AGENT',
    verdict: supervisor.status,
    agents: results,
    supervisor: {
      ...supervisor,
      summary: [
        formatSupervisorSummary(supervisor, results),
        ...(aiReview?.answer ? ['تحلیل تکمیلی هوش مصنوعی: ' + safeText(aiReview.answer, 1_100)] : []),
      ].join('\\n\\n'),
      aiProvider: aiReview?.provider || 'DETERMINISTIC_ONLY',
      aiModel: aiReview?.model || null,
    },
    executionAuthorized: false,
  });
}
