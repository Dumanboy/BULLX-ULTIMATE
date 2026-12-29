import http from 'node:http';
import { availableParallelism } from 'node:os';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { hasAaveFlashCapacity, hasSupportedFlashCapacity, liveExecutionGate, makeOpportunityKey } from './risk.mjs';
import { createBullxWorkerConnector } from './market-connector.mjs';
import { appendScanSample, readScanSamples } from './scan-journal.mjs';
import { classifyOpportunity, evaluateStrategyOpportunity, strategyRegistry } from './strategy-engine.mjs';
import { inspectNadirOpportunity, nadirIntegrationStatus } from './nadir-arbitrage-adapter.mjs';
import { classifyManuelFlashArb, manuelFlashArbStatus } from './manuel-flash-arb.mjs';
import { calibrateThresholds, summarizeQuoteHistory } from './backtest.mjs';
import { bullxAgentTeamStatus, runBullxAgentTeam } from './agents/agent-team.mjs';
import { scoreOpportunityIntelligence } from './opportunity-intelligence.mjs';
import { buildWorkerApiHeaders } from './worker-auth.mjs';
import { flashloanProviderStatus } from './flashloan-provider-status.mjs';
import { probeTradingEngineIntegrations, tradingEngineConfigStatus, tradingEngineSummary } from './engine-integrations.mjs';
import { authorizeAndParseAgentAnalysis } from './agent-analysis-request.mjs';
import { createChainAwareTaskPicker, createScanWorkerPool, resolveScanConcurrency } from './scan-worker-pool.mjs';
import { createCapacityWatcher } from './capacity-watcher.mjs';
import { createRateLimitedQueue } from './rate-limited-queue.mjs';

const API_BASE = String(process.env.BULLX_API_BASE_URL || 'https://bullx-ai-console.bullx-console.workers.dev').replace(/\/+$/, '');
const ACCESS_CODE = process.env.BULLX_ACCESS_CODE || '';
const DEVICE_ID = process.env.BULLX_DEVICE_ID || '';
const INTERNAL_SERVICE_TOKEN = process.env.BULLX_INTERNAL_SERVICE_TOKEN || '';
const PORT = Number(process.env.PORT || 8080);
const SCAN_INTERVAL_MS = Math.max(250, Number(process.env.BOT_SCAN_INTERVAL_MS || 750));
const SCAN_WORKERS_PER_CPU = Math.max(1, Number(process.env.BOT_SCAN_WORKERS_PER_CPU || 12));
const SCAN_WORKER_BONUS = Math.max(0, Math.trunc(Number(process.env.BOT_SCAN_WORKER_BONUS ?? 1)));
const configuredCapacityRefreshMs = Number(process.env.BOT_CAPACITY_REFRESH_MS ?? 90_000);
const configuredCapacityMaxAgeMs = Number(process.env.BOT_CAPACITY_MAX_AGE_MS ?? 180_000);
const CAPACITY_REFRESH_MS = Math.min(90_000, Math.max(60_000, Number.isFinite(configuredCapacityRefreshMs) ? configuredCapacityRefreshMs : 90_000));
const CAPACITY_MAX_AGE_MS = Math.min(180_000, Math.max(30_000, Number.isFinite(configuredCapacityMaxAgeMs) ? configuredCapacityMaxAgeMs : 180_000));
const CAPACITY_WATCHER_INTERVAL_MS = Math.max(12_500, Number(process.env.BOT_CAPACITY_WATCHER_INTERVAL_MS || 15_000));
// Hard USD 5 net-profit floor; environment values may raise but never lower it.
const MIN_NET_USD = Math.max(5, Number(process.env.BOT_MIN_NET_PROFIT_USD ?? 5));
const MIN_NET_PERCENT = Math.max(0, Number(process.env.BOT_MIN_NET_PROFIT_PERCENT ?? 0));
const ALERT_COOLDOWN_MS = Math.max(30_000, Number(process.env.BOT_ALERT_COOLDOWN_MS || 180_000));
const MAX_ALERTS_PER_HOUR = Math.max(1, Number(process.env.BOT_MAX_ALERTS_PER_HOUR || 12));
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const CONTROL_TOKEN = process.env.BOT_CONTROL_TOKEN || '';
const BOT_ENABLED = String(process.env.BOT_ENABLED ?? 'true').toLowerCase() !== 'false';
const BOT_AI_TELEGRAM_BRIEF = String(process.env.BOT_AI_TELEGRAM_BRIEF ?? 'true').toLowerCase() !== 'false';
const BOT_AI_MIN_SCORE = Math.min(100, Math.max(0, Number(process.env.BOT_AI_MIN_SCORE || 70)));
const BOT_MANUEL_FLASH_ARB_ENABLED = String(process.env.BOT_MANUEL_FLASH_ARB_ENABLED ?? 'true').toLowerCase() !== 'false';
const DATA_DIR = path.resolve(process.env.BOT_DATA_DIR || './bot/data');

function parsePairSet(value) {
  return new Set(String(value).split(',').map((item) => item.trim().toUpperCase()).filter(Boolean));
}
const PAIR_WHITELIST = parsePairSet(process.env.BOT_PAIR_WHITELIST || '');
const PAIR_BLACKLIST = parsePairSet(process.env.BOT_PAIR_BLACKLIST || '');

function apiHeaders() {
  return buildWorkerApiHeaders({ internalServiceToken: INTERNAL_SERVICE_TOKEN, accessCode: ACCESS_CODE, deviceId: DEVICE_ID });
}

async function apiRequest(pathname, { method = 'GET', body, timeoutMs = 25_000 } = {}) {
  const response = await fetch(API_BASE + pathname, {
    method,
    headers: apiHeaders(),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error('BULLX API returned invalid JSON'); }
  if (!response.ok) {
    const error = new Error(String(data.error || data.message || ('BULLX API HTTP ' + response.status)));
    error.status = response.status;
    error.retryAfter = Number(response.headers.get('retry-after') || 0);
    throw error;
  }
  return data;
}

const connector = createBullxWorkerConnector(apiRequest);
const executionGate = liveExecutionGate();
const state = {
  service: 'BULLX Autonomous Monitor',
  mode: 'AUTONOMOUS_SCAN_ONLY',
  status: 'starting',
  startedAt: new Date().toISOString(),
  lastHeartbeat: null,
  lastScanAt: null,
  lastError: null,
  totalScans: 0,
  totalPositiveCandidates: 0,
  totalCapacityConfirmed: 0,
  totalIntelligenceEvaluated: 0,
  totalAiReviews: 0,
  totalAgentRuns: 0,
  totalAgentRejected: 0,
  totalNadirCompatibleCandidates: 0,
  totalAlertsSent: 0,
  currentTask: null,
  taskCount: 0,
  taskIndex: 0,
  chains: [],
  providerSnapshots: {},
  recentOpportunities: [],
  strategyCounts: { CROSS_DEX: 0, FEE_TIER: 0, UNCLASSIFIED: 0, MANUEL_AAVE_V3_UNISWAP_V3_SUSHISWAP_V2: 0 },
  liveExecutionEnabled: executionGate.enabled,
  executionStatus: executionGate.reason,
  paused: !BOT_ENABLED,
};
const capacityRefreshAt = new Map();
const capacityRefreshInFlight = new Map();
// Per-endpoint request queues protect global Worker API windows across all chains.
const aaveCapacityQueue = createRateLimitedQueue({ intervalMs: 10_500 });
const providerCapacityQueue = createRateLimitedQueue({ intervalMs: 12_500 });
const alertCooldowns = new Map();
let hourlyAlerts = [];
let tasks = [];
let scanWorkerPool = null;
let capacityWatcher = null;
let loopStarted = false;

function log(event, details = {}) {
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), event, ...details }) + '\n');
}

function buildTasks(chains) {
  const output = [];
  for (const chain of chains) {
    const tokens = Array.isArray(chain.tokens) ? chain.tokens : [];
    for (let i = 0; i < tokens.length; i += 1) {
      for (let j = i + 1; j < tokens.length; j += 1) {
        const a = tokens[i];
        const b = tokens[j];
        const amountsA = Array.isArray(a.amounts) ? a.amounts : [];
        const amountsB = Array.isArray(b.amounts) ? b.amounts : [];
        const directions = [
          ...amountsA.map((amount) => ({ tokenIn: a.symbol, tokenOut: b.symbol, tokenInAddress: a.address, tokenOutAddress: b.address, amount })),
          ...amountsB.map((amount) => ({ tokenIn: b.symbol, tokenOut: a.symbol, tokenInAddress: b.address, tokenOutAddress: a.address, amount })),
        ];
        for (const direction of directions) {
          if (direction.amount === undefined || direction.amount === null || direction.amount === '') continue;
          const pair = (direction.tokenIn + '/' + direction.tokenOut).toUpperCase();
          const scopedPair = (String(chain.id) + ':' + pair).toUpperCase();
          if (PAIR_WHITELIST.size && !PAIR_WHITELIST.has(pair) && !PAIR_WHITELIST.has(scopedPair)) continue;
          if (PAIR_BLACKLIST.has(pair) || PAIR_BLACKLIST.has(scopedPair)) continue;
          output.push({ chain: chain.id, ...direction, pair });
        }
      }
    }
  }
  return output;
}

async function loadScanOptions() {
  if (!INTERNAL_SERVICE_TOKEN && (!ACCESS_CODE || !DEVICE_ID)) throw new Error('BULLX service token or a valid activation code and device ID must be configured');
  const chains = await connector.getScanOptions();
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('BULLX did not return configured scan networks');
  state.chains = chains.map((chain) => ({ id: chain.id, label: chain.label }));
  tasks = buildTasks(chains);
  state.taskCount = tasks.length;
  if (!tasks.length) throw new Error('No token pairs remain after the configured whitelist/blacklist filters');
  log('scan_options_loaded', { chains: state.chains.length, pairsAndSizes: tasks.length });
}

async function refreshProviderSnapshot(chain) {
  const now = Date.now();
  const last = capacityRefreshAt.get(chain) || 0;
  if (now - last < CAPACITY_REFRESH_MS) return state.providerSnapshots[chain] || null;
  const inFlight = capacityRefreshInFlight.get(chain);
  if (inFlight) return inFlight;
  const pending = (async () => {
    const results = await Promise.allSettled([
      aaveCapacityQueue(() => connector.getFlashLiquidity(chain)),
      providerCapacityQueue(() => connector.getProviderSnapshot(chain)),
    ]);
    const snapshot = {
      checkedAt: new Date().toISOString(),
      aave: results[0].status === 'fulfilled' ? results[0].value : { error: String(results[0].reason?.message || results[0].reason) },
      providers: results[1].status === 'fulfilled' ? results[1].value : { error: String(results[1].reason?.message || results[1].reason) },
    };
    state.providerSnapshots[chain] = snapshot;
    capacityRefreshAt.set(chain, Date.now());
    log('provider_capacity_refresh', {
      chain,
      aaveStatus: snapshot.aave?.mode || (snapshot.aave?.error ? 'ERROR' : 'UNKNOWN'),
      providersStatus: snapshot.providers?.mode || (snapshot.providers?.error ? 'ERROR' : 'UNKNOWN'),
    });
    return snapshot;
  })();
  capacityRefreshInFlight.set(chain, pending);
  try { return await pending; }
  finally { capacityRefreshInFlight.delete(chain); }
}

function sendTelegramMessage(message) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return Promise.resolve(false);
  return fetch('https://api.telegram.org/bot' + TELEGRAM_BOT_TOKEN + '/sendMessage', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: message, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(12_000),
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok !== true) throw new Error(String(data.description || ('Telegram HTTP ' + response.status)));
    return true;
  });
}

function formatOpportunity(chain, opportunity, provider, strategy, intelligence) {
  return [
    'BULLX · نامزد آربیتراژ (پایش فقط‌خواندنی)',
    chain + ' · ' + opportunity.pair,
    'راهبرد: ' + (strategy === 'MANUEL_AAVE_V3_UNISWAP_V3_SUSHISWAP_V2' ? 'Manuel Flash Arb · Arbitrum · Aave V3 · Uniswap V3 / SushiSwap V2' : strategy),
    'سود خالص تخمینی: ' + opportunity.netProfitUsd + ' USD (' + opportunity.netProfitPercent + '%)',
    'مقدار: ' + opportunity.inputAmount + ' ' + opportunity.inputToken,
    'خرید: ' + opportunity.buy?.dex + ' → فروش: ' + opportunity.sell?.dex,
    'وام‌دهندهٔ بررسی‌شده: ' + provider,
    'امتیاز کیفیت داده و شرایط اولیه: ' + intelligence.score + '/100 (' + intelligence.tier + ')؛ این امتیاز احتمال سود نیست.',
    'این فرصت شبیه‌سازی نهایی Executor نیست؛ هیچ تراکنشی امضا یا ارسال نشده است.',
  ].join('\n');
}

async function handleScanResult(task, result) {
  state.totalScans += 1;
  state.lastScanAt = new Date().toISOString();
  const opportunities = Array.isArray(result?.opportunities) ? result.opportunities : [];
  await appendScanSample(DATA_DIR, { chain: task.chain, pair: task.pair, taskAmount: task.amount, opportunities });
  const capacity = state.providerSnapshots[task.chain] || null;
  let confirmed = 0;
  for (const rawOpportunity of opportunities) {
    const opportunity = {
      ...rawOpportunity,
      inputTokenAddress: rawOpportunity?.inputTokenAddress || task.tokenInAddress || null,
    };
    const nadirRoute = inspectNadirOpportunity(opportunity);
    if (nadirRoute.compatible) state.totalNadirCompatibleCandidates += 1;
    const manuelRoute = BOT_MANUEL_FLASH_ARB_ENABLED
      ? classifyManuelFlashArb(task.chain, opportunity)
      : null;
    const strategy = manuelRoute
      ? manuelRoute.strategy
      : classifyOpportunity(opportunity, { chain: task.chain });
    state.strategyCounts[strategy] = (state.strategyCounts[strategy] || 0) + 1;
    const strategyDecision = evaluateStrategyOpportunity(opportunity, {
      chain: task.chain,
      minNetProfitUsd: MIN_NET_USD,
      minNetProfitPercent: MIN_NET_PERCENT,
    });
    if (!strategyDecision.eligible) continue;
    state.totalPositiveCandidates += 1;
    const aaveCapacity = manuelRoute ? hasAaveFlashCapacity(opportunity, capacity?.aave) : null;
    const capacityCheck = manuelRoute
      ? (aaveCapacity.available ? { ...aaveCapacity, provider: 'Aave V3' } : aaveCapacity)
      : hasSupportedFlashCapacity(opportunity, capacity, { maxAgeMs: CAPACITY_MAX_AGE_MS });
    if (!capacityCheck.available) continue;
    confirmed += 1;
    state.totalCapacityConfirmed += 1;
    const opportunityForReporting = capacityCheck.adjustedNetProfitUsd === undefined
      ? opportunity
      : {
        ...opportunity,
        netProfitUsd: String(capacityCheck.adjustedNetProfitUsd),
        netProfitPercent: String(capacityCheck.adjustedNetProfitPercent),
        flashLoanFeeUsd: String(capacityCheck.providerFeeUsd ?? opportunity.flashLoanFeeUsd ?? 0),
        providerFeeModel: capacityCheck.providerFeeModel || null,
      };
    const reportedStrategyDecision = {
      ...strategyDecision,
      economics: {
        ...strategyDecision.economics,
        netUsd: Number(opportunityForReporting.netProfitUsd),
        netPercent: Number(opportunityForReporting.netProfitPercent),
      },
    };
    const intelligence = scoreOpportunityIntelligence({ opportunity: opportunityForReporting, strategyDecision: reportedStrategyDecision, capacityCheck, strategy });
    state.totalIntelligenceEvaluated += 1;
    const key = makeOpportunityKey(task.chain, opportunity);
    const now = Date.now();
    const event = {
      id: key,
      detectedAt: new Date(now).toISOString(),
      chain: task.chain,
      pair: opportunity.pair,
      strategy,
      inputAmount: opportunity.inputAmount,
      inputToken: opportunity.inputToken,
      netProfitUsd: opportunityForReporting.netProfitUsd,
      netProfitPercent: opportunityForReporting.netProfitPercent,
      providerFeeUsd: capacityCheck.providerFeeUsd ?? null,
      providerFeeModel: capacityCheck.providerFeeModel || null,
      buy: opportunity.buy,
      sell: opportunity.sell,
      provider: capacityCheck.provider,
      capacity: capacityCheck.asset?.availableLiquidity,
      status: 'OPPORTUNITY_DETECTED_NOT_EXECUTED',
      integration: manuelRoute ? 'MANUEL_FLASH_ARB' : 'NADIR_COMPATIBLE_OR_NATIVE',
      intelligence,
      upstreamIntegration: {
        source: nadirRoute.source,
        compatible: nadirRoute.compatible,
        buyVenue: nadirRoute.buyVenue,
        sellVenue: nadirRoute.sellVenue,
        mode: nadirRoute.mode,
        executionEnabled: false,
      },
    };
    const agentTeam = await runBullxAgentTeam({
      task,
      opportunity: opportunityForReporting,
      event,
      apiRequest,
      env: process.env,
      includeAi: BOT_AI_TELEGRAM_BRIEF && intelligence.score >= BOT_AI_MIN_SCORE,
    });
    event.agentTeam = agentTeam;
    if (agentTeam.verdict === 'REJECT') {
      event.status = 'REJECTED_BY_AGENT_RISK_GATE_NOT_EXECUTED';
      state.totalAgentRejected += 1;
    } else if (agentTeam.verdict === 'REVIEW') {
      event.status = 'NEEDS_ADDITIONAL_REVIEW_NOT_EXECUTED';
    }
    state.totalAgentRuns += 1;
    if (agentTeam.supervisor?.aiProvider && agentTeam.supervisor.aiProvider !== 'DETERMINISTIC_ONLY') {
      state.totalAiReviews += 1;
    }
    state.recentOpportunities.unshift(event);
    state.recentOpportunities = state.recentOpportunities.slice(0, 25);
    log('agent_team_assessment', {
      id: event.id,
      chain: event.chain,
      pair: event.pair,
      verdict: agentTeam.verdict,
      agentStatuses: Object.fromEntries(Object.entries(agentTeam.agents || {}).map(([id, result]) => [id, result?.status || 'UNKNOWN'])),
      executionAuthorized: false,
    });
    log('positive_net_candidate', event);
    // Agent evaluation is not throttled by the Telegram notification policy.
    // The full specialist team has already run for this qualified candidate.
    hourlyAlerts = hourlyAlerts.filter((time) => now - time < 3_600_000);
    const previousTelegramAlert = alertCooldowns.get(key) || 0;
    if (now - previousTelegramAlert < ALERT_COOLDOWN_MS || hourlyAlerts.length >= MAX_ALERTS_PER_HOUR) {
      log('telegram_alert_suppressed_agent_team_already_ran', { id: event.id, chain: event.chain, pair: event.pair });
      continue;
    }
    alertCooldowns.set(key, now);
    hourlyAlerts.push(now);
    try {
      let telegramText = formatOpportunity(task.chain, opportunityForReporting, capacityCheck.provider, strategy, intelligence);
      if (agentTeam.verdict === 'REJECT') {
        telegramText = telegramText.replace('نامزد آربیتراژ (پایش فقط‌خواندنی)', 'هشدار ریسک؛ نامزد ردشده توسط ایجنت‌ها');
      } else if (agentTeam.verdict === 'REVIEW') {
        telegramText = telegramText.replace('نامزد آربیتراژ (پایش فقط‌خواندنی)', 'نامزد نیازمند بازبینی بیشتر');
      }
      if (agentTeam.supervisor?.summary) {
        telegramText += '\n\n' + String(agentTeam.supervisor.summary).slice(0, 1_100);
      }
      if (await sendTelegramMessage(telegramText)) {
        state.totalAlertsSent += 1;
        log('telegram_alert_delivered', { chain: task.chain, pair: opportunity.pair, strategy, agentVerdict: agentTeam.verdict });
      }
    } catch (error) {
      log('telegram_alert_failed', { error: String(error?.message || error).slice(0, 180) });
    }
  }
  state.currentTask = { ...task, scannedAt: state.lastScanAt, opportunities: opportunities.length, flashCapacityConfirmed: confirmed };
}

async function scanOneTask(task) {
  const result = await connector.scan(task);
  await handleScanResult(task, result);
  state.lastError = null;
}

async function runLoop() {
  if (loopStarted) return;
  loopStarted = true;
  while (!tasks.length) {
    state.lastHeartbeat = new Date().toISOString();
    if (state.paused) {
      state.status = 'paused';
      await sleep(5_000);
      continue;
    }
    try { await loadScanOptions(); }
    catch (error) {
      state.status = 'configuration_error';
      state.lastError = String(error?.message || error).slice(0, 240);
      log('configuration_error', { error: state.lastError });
      await sleep(30_000);
    }
  }

  capacityWatcher = createCapacityWatcher({
    getChains: () => state.chains,
    refreshChain: (chain) => refreshProviderSnapshot(chain),
    intervalMs: CAPACITY_WATCHER_INTERVAL_MS,
    onUpdate: (snapshot) => log('capacity_watcher_worker_heartbeat', snapshot),
  });
  void capacityWatcher.start();
  log('capacity_watcher_worker_started', {
    workerId: 'capacity-watcher-1',
    role: 'FLASH_LOAN_LIQUIDITY_REFRESH',
    chains: state.chains.length,
    intervalMs: CAPACITY_WATCHER_INTERVAL_MS,
    cacheTtlMs: CAPACITY_REFRESH_MS,
  });

  const taskCount = tasks.length;
  const chainCounts = new Map();
  for (const task of tasks) chainCounts.set(task.chain, (chainCounts.get(task.chain) || 0) + 1);
  const maxTasksPerChain = Math.max(1, ...chainCounts.values());
  const initialWorkers = resolveScanConcurrency({
    requested: process.env.BOT_SCAN_WORKERS,
    taskCount,
    cpuCount: availableParallelism(),
    defaultPerCpu: SCAN_WORKERS_PER_CPU,
    bonusWorkers: SCAN_WORKER_BONUS,
  });
  const taskPicker = createChainAwareTaskPicker(() => tasks, { maxPerChain: maxTasksPerChain });
  scanWorkerPool = createScanWorkerPool({
    concurrency: initialWorkers,
    maxConcurrency: taskCount,
    minConcurrency: Math.min(taskCount, Math.max(1, Math.trunc(Number(process.env.BOT_SCAN_WORKERS_MIN || 1)))),
    intervalMs: SCAN_INTERVAL_MS,
    idlePollMs: 100,
    backoffMs: Math.max(1_000, Number(process.env.BOT_SCAN_BACKOFF_MS || 2_000)),
    successesToGrow: Math.max(5, Number(process.env.BOT_SCAN_SCALE_UP_AFTER || 20)),
    getNextTask: async () => {
      if (state.paused) {
        state.status = 'paused';
        return null;
      }
      return taskPicker.next();
    },
    releaseTask: (claim) => taskPicker.release(claim),
    executeTask: async (claim, workerId) => {
      const task = claim.task;
      state.taskIndex = (state.taskIndex + 1) % taskCount;
      state.currentTask = { ...task, workerId };
      state.status = 'scanning';
      state.lastHeartbeat = new Date().toISOString();
      await refreshProviderSnapshot(task.chain);
      await scanOneTask(task);
      state.lastError = null;
    },
    onWorkerStart: (workerId, claim, activeWorkers) => {
      state.lastHeartbeat = new Date().toISOString();
      state.status = state.paused ? 'paused' : 'scanning';
      state.currentTask = { ...claim.task, workerId, activeWorkers };
    },
    onWorkerFinish: (_workerId, _claim, activeWorkers) => {
      state.lastHeartbeat = new Date().toISOString();
      if (!state.paused) state.status = activeWorkers > 0 ? 'scanning' : 'active';
    },
    onTaskError: (error, claim, workerId) => {
      state.lastError = String(error?.message || error).slice(0, 240);
      const authFailure = error.status === 401 || error.status === 403;
      state.status = authFailure ? 'authorization_error' : (error.status === 429 ? 'rate_limited' : 'degraded');
      log('scan_failed', {
        workerId,
        chain: claim?.task?.chain || null,
        pair: claim?.task?.pair || null,
        status: error.status || null,
        retryAfter: error.retryAfter || null,
        error: state.lastError,
      });
      if (authFailure) state.paused = true;
    },
    onConcurrencyChange: ({ previous, current, maxWorkers, reason }) => {
      log('scan_worker_concurrency_changed', { previous, current, maxWorkers, reason });
    },
  });
  log('scan_worker_pool_started', {
    configuredWorkers: initialWorkers,
    extraDefaultWorkers: SCAN_WORKER_BONUS,
    maxAvailableWorkers: taskCount,
    maxTasksPerChain,
    chains: state.chains.length,
    taskCount,
    scanIntervalMs: SCAN_INTERVAL_MS,
    scaling: 'ADAPTIVE_PROVIDER_BACKPRESSURE',
  });
  await scanWorkerPool.start();
}

function publicScanWorkerStats() {
  const stats = scanWorkerPool?.getStats();
  if (!stats) return null;
  return {
    configuredWorkers: stats.configuredWorkers,
    activeWorkerLimit: stats.activeWorkerLimit,
    maxAvailableWorkers: stats.maxAvailableWorkers,
    activeWorkers: stats.activeWorkers,
    completedTasks: stats.completedTasks,
    failedTasks: stats.failedTasks,
    providerThrottleEvents: stats.providerThrottleEvents,
    cooldownRemainingMs: stats.cooldownRemainingMs,
    stopped: stats.stopped,
  };
}

function publicCapacityWatcherStats() {
  return capacityWatcher?.getStats() || {
    workerId: 'capacity-watcher-1',
    role: 'FLASH_LOAN_LIQUIDITY_REFRESH',
    running: false,
    intervalMs: CAPACITY_WATCHER_INTERVAL_MS,
    cycles: 0,
    failures: 0,
    lastChain: null,
    lastStartedAt: null,
    lastCompletedAt: null,
    lastError: null,
  };
}

function publicCapacityDiagnostics(now = Date.now()) {
  const sources = [];
  for (const chain of state.chains) {
    const snapshot = state.providerSnapshots[chain.id];
    for (const [source, payload, timestampField] of [
      ['AAVE_V3', snapshot?.aave, 'observedAt'],
      ['FLASH_PROVIDERS', snapshot?.providers, 'checkedAt'],
    ]) {
      let status = 'MISSING';
      let ageMs = null;
      let observedAt = null;
      if (payload?.error) status = 'ERROR';
      else if (payload) {
        const timestamp = Date.parse(String(payload[timestampField] || ''));
        if (!Number.isFinite(timestamp)) status = 'TIMESTAMP_MISSING';
        else {
          ageMs = now - timestamp;
          observedAt = new Date(timestamp).toISOString();
          status = ageMs < -30_000 ? 'TIMESTAMP_INVALID'
            : ageMs > CAPACITY_MAX_AGE_MS ? 'STALE' : 'FRESH';
          ageMs = Math.max(0, ageMs);
        }
      }
      sources.push({ chain: chain.id, source, status, ageMs, observedAt });
    }
  }
  const counts = sources.reduce((out, item) => {
    out[item.status] = (out[item.status] || 0) + 1;
    return out;
  }, {});
  return { maxAgeMs: CAPACITY_MAX_AGE_MS, freshSources: counts.FRESH || 0, staleSources: (counts.STALE || 0) + (counts.TIMESTAMP_MISSING || 0) + (counts.TIMESTAMP_INVALID || 0), errorSources: counts.ERROR || 0, missingSources: counts.MISSING || 0, sources };
}

function safeStatus() {
  return {
    ...state,
    agentExecutionPolicy: 'ON_EACH_QUALIFIED_CANDIDATE',
    notificationRateLimitScope: 'TELEGRAM_ONLY',
    apiConfigured: Boolean(INTERNAL_SERVICE_TOKEN || (ACCESS_CODE && DEVICE_ID)),
    apiAuthMode: INTERNAL_SERVICE_TOKEN ? 'SCOPED_SERVICE_TOKEN' : (ACCESS_CODE && DEVICE_ID ? 'LICENSE' : 'MISSING'),
    telegramConfigured: Boolean(TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID),
    liveExecutionEnabled: false,
    executionStatus: 'BLOCKED: no independently verified deployed Executor and no approved remote signer',
    scanIntervalMs: SCAN_INTERVAL_MS,
    capacityWatcher: publicCapacityWatcherStats(),
    scanWorkers: scanWorkerPool?.getStats() || {
      configuredWorkers: 0,
      activeWorkerLimit: 0,
      maxAvailableWorkers: tasks.length,
      activeWorkers: 0,
      completedTasks: 0,
      failedTasks: 0,
      providerThrottleEvents: 0,
      stopped: false,
    },
    scanWorkerModel: 'TASK_COUNT_BOUNDED_ADAPTIVE_POOL',
    capacityRefreshMs: CAPACITY_REFRESH_MS,
    capacityMaxAgeMs: CAPACITY_MAX_AGE_MS,
    capacityDiagnostics: publicCapacityDiagnostics(),
    minimumNetProfitUsd: MIN_NET_USD,
    minimumNetProfitPercent: MIN_NET_PERCENT,
    pairWhitelistCount: PAIR_WHITELIST.size,
    pairBlacklistCount: PAIR_BLACKLIST.size,
    aiProviders: {
      openaiResponsesConfigured: Boolean(process.env.OPENAI_API_KEY),
      openaiModel: String(process.env.OPENAI_MODEL || 'gpt-6.3-astra'),
      nvidiaNimConfigured: Boolean(process.env.NVIDIA_NIM_BASE_URL && process.env.NVIDIA_NIM_API_KEY && process.env.NVIDIA_NIM_MODEL),
      minimumCandidateQualityForAi: BOT_AI_MIN_SCORE,
    },
    integrations: [nadirIntegrationStatus(), manuelFlashArbStatus(BOT_MANUEL_FLASH_ARB_ENABLED)],
    flashLoanProviders: flashloanProviderStatus(),
    agentTeam: bullxAgentTeamStatus(process.env),
    tradingEngines: tradingEngineConfigStatus(process.env),
    manuelFlashArb: manuelFlashArbStatus(BOT_MANUEL_FLASH_ARB_ENABLED),
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 24 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > maxBytes) {
      const error = new Error('Request too large');
      error.status = 413;
      throw error;
    }
    chunks.push(buffer);
  }
  try {
    const raw = Buffer.concat(chunks).toString('utf8');
    const value = JSON.parse(raw || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid JSON object');
    return value;
  } catch {
    const error = new Error('Invalid JSON');
    error.status = 400;
    throw error;
  }
}

function authorizedControl(req) {
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!CONTROL_TOKEN || supplied.length !== CONTROL_TOKEN.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(CONTROL_TOKEN));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      const capacityHealth = publicCapacityDiagnostics();
      sendJson(res, 200, { ok: true, mode: state.mode, status: state.status, scanReady: tasks.length > 0 && state.chains.length > 0, chainCount: state.chains.length, scanTaskCount: tasks.length, capacityFreshSources: capacityHealth.freshSources, capacityStaleSources: capacityHealth.staleSources, capacityErrorSources: capacityHealth.errorSources, capacityMissingSources: capacityHealth.missingSources, scanWorkers: publicScanWorkerStats(), capacityWatcher: publicCapacityWatcherStats(), totalScans: state.totalScans, providerCatalogCount: flashloanProviderStatus().length, agentCount: bullxAgentTeamStatus(process.env).length, configuredEngineCount: tradingEngineConfigStatus(process.env).filter((row) => row.configured).length, engineCount: tradingEngineConfigStatus(process.env).length, agentRuns: state.totalAgentRuns, agentRejected: state.totalAgentRejected, liveExecutionEnabled: false, integrations: ['nadir-flash-loan-arbitrage', 'manuel-flash-arb-arbitrum', 'multi-provider-flashloan-catalog'] });
      return;
    }
    if (req.method === 'GET' && (url.pathname === '/status' || url.pathname === '/analytics')) {
      if (!authorizedControl(req)) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return;
      }
      if (url.pathname === '/status') {
        sendJson(res, 200, safeStatus());
        return;
      }
      const requestedLimit = Number(url.searchParams.get('limit') || 5000);
      const limit = Number.isFinite(requestedLimit) ? Math.min(5000, Math.max(1, requestedLimit)) : 5000;
      const records = await readScanSamples(DATA_DIR, limit);
      sendJson(res, 200, {
        source: 'BULLX_WORKER_QUOTE_HISTORY',
        summary: summarizeQuoteHistory(records, MIN_NET_USD, MIN_NET_PERCENT),
        calibration: calibrateThresholds(records),
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/integrations') {
      const tradingEngines = await probeTradingEngineIntegrations(process.env);
      sendJson(res, 200, { mode: state.mode, status: state.status, scanReady: tasks.length > 0 && state.chains.length > 0, chainCount: state.chains.length, scanTaskCount: tasks.length, totalScans: state.totalScans, integrations: [nadirIntegrationStatus(), manuelFlashArbStatus(BOT_MANUEL_FLASH_ARB_ENABLED)], flashLoanProviders: flashloanProviderStatus(), agentTeam: bullxAgentTeamStatus(process.env), tradingEngines, tradingEngineSummary: tradingEngineSummary(tradingEngines), liveExecutionEnabled: false });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/engines') {
      const engines = await probeTradingEngineIntegrations(process.env);
      sendJson(res, 200, { mode: 'READ_ONLY_EXTERNAL_ENGINE_DISCOVERY', ...tradingEngineSummary(engines), engines });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/agents') {
      sendJson(res, 200, {
        mode: 'READ_ONLY_MULTI_AGENT',
        agentCount: bullxAgentTeamStatus(process.env).length,
        agents: bullxAgentTeamStatus(process.env),
        recentRuns: state.totalAgentRuns,
        rejectedByRiskGate: state.totalAgentRejected,
        liveExecutionEnabled: false,
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/providers') {
      sendJson(res, 200, {
        mode: 'READ_ONLY_PROVIDER_CATALOG',
        source: 'BULLX_FLASH_PROVIDER_REGISTRY',
        liveExecutionEnabled: false,
        note: 'Provider catalog and read-source map only; exact per-chain capacity comes from the authenticated BULLX Finance API and must be refreshed before simulation.',
        providers: flashloanProviderStatus(),
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/strategies') {
      sendJson(res, 200, { mode: 'MONITOR_ONLY', strategies: strategyRegistry() });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/analyze') {
      if (!INTERNAL_SERVICE_TOKEN) {
        sendJson(res, 503, { error: 'Internal analysis authentication is not configured' });
        return;
      }
      let payload;
      try {
        payload = await readJsonBody(req);
      } catch (error) {
        sendJson(res, error.status || 400, { error: error.status === 413 ? 'Request too large' : 'Invalid JSON' });
        return;
      }
      const authorized = authorizeAndParseAgentAnalysis({
        suppliedToken: req.headers['x-bullx-internal-service-token'],
        expectedToken: INTERNAL_SERVICE_TOKEN,
        payload,
      });
      if (!authorized.ok) {
        sendJson(res, authorized.status, { error: authorized.error });
        return;
      }
      try {
        const { task, opportunity, event, includeAi } = authorized.value;
        const agentTeam = await runBullxAgentTeam({
          task,
          opportunity,
          event,
          apiRequest,
          env: process.env,
          includeAi: includeAi && BOT_AI_TELEGRAM_BRIEF,
        });
        state.totalAgentRuns += 1;
        if (agentTeam.verdict === 'REJECT') state.totalAgentRejected += 1;
        if (agentTeam.supervisor?.aiProvider && agentTeam.supervisor.aiProvider !== 'DETERMINISTIC_ONLY') {
          state.totalAiReviews += 1;
        }
        const assessment = {
          source: 'BULLX_CLOUD_MONITOR',
          trigger: 'AUTHENTICATED_ANDROID_SCAN',
          ...agentTeam,
          executionAuthorized: false,
          liveExecutionEnabled: false,
        };
        state.recentOpportunities.unshift({
          ...(event || {}),
          chain: task.chain,
          pair: opportunity.pair || (task.tokenIn + '/' + task.tokenOut),
          status: 'AGENT_ASSESSMENT_NOT_EXECUTED',
          agentTeam: assessment,
        });
        state.recentOpportunities = state.recentOpportunities.slice(0, 25);
        log('android_scan_agent_assessment', {
          chain: task.chain,
          pair: opportunity.pair || (task.tokenIn + '/' + task.tokenOut),
          verdict: agentTeam.verdict,
          executionAuthorized: false,
        });
        sendJson(res, 200, assessment);
      } catch (error) {
        log('android_scan_agent_assessment_failed', { error: String(error?.message || error).slice(0, 180) });
        sendJson(res, 502, {
          source: 'BULLX_CLOUD_MONITOR',
          status: 'AGENT_ANALYSIS_FAILED',
          error: 'Agent analysis is temporarily unavailable',
          executionAuthorized: false,
          liveExecutionEnabled: false,
        });
      }
      return;
    }
    if (req.method === 'POST' && (url.pathname === '/control/pause' || url.pathname === '/control/resume')) {
      if (!authorizedControl(req)) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return;
      }
      state.paused = url.pathname.endsWith('/pause');
      state.status = state.paused ? 'paused' : 'active';
      sendJson(res, 200, {
        paused: state.paused,
        liveExecutionEnabled: false,
        agentExecutionPolicy: 'ON_EACH_QUALIFIED_CANDIDATE',
        notificationRateLimitScope: 'TELEGRAM_ONLY',
      });
      return;
    }
    sendJson(res, 404, { error: 'Not found' });
  } catch (error) {
    log('http_handler_error', { error: String(error?.message || error).slice(0, 180) });
    sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => log('http_server_started', { port: PORT, mode: state.mode }));
function shutdown() {
  state.status = 'stopping';
  capacityWatcher?.stop();
  scanWorkerPool?.stop();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

state.paused = !BOT_ENABLED;
runLoop().catch((error) => {
  state.status = 'fatal';
  state.lastError = String(error?.stack || error).slice(0, 1000);
  log('fatal_error', { error: state.lastError });
  process.exitCode = 1;
});
