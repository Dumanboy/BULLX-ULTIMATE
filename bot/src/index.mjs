import http from 'node:http';
import { createRequire } from 'node:module';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { hasAaveFlashCapacity, hasSupportedFlashCapacity, liveExecutionGate, makeOpportunityKey } from './risk.mjs';
import { buildScanTasks, parsePairSet } from './universe.mjs';
import { createBullxWorkerConnector } from './market-connector.mjs';
import { appendScanSample, readScanSamples } from './scan-journal.mjs';
import { classifyOpportunity, evaluateStrategyOpportunity, strategyRegistry } from './strategy-engine.mjs';
import { calibrateThresholds, summarizeQuoteHistory } from './backtest.mjs';
import { buildAstraTelegramBrief } from './ai-brief.mjs';
import { classifyManuelFlashArb, manuelFlashArbStatus } from './manuel-flash-arb.mjs';
import { flashloanProviderStatus } from './flashloan-provider-status.mjs';
const require = createRequire(import.meta.url);
const { enqueueWorkerTask, getWorkerTask, listWorkerTasks, processWorkerQueue, workerCapabilities } = require('./task-worker.cjs');
import { flashloanProviderStatus } from './flashloan-provider-status.mjs';

const API_BASE = String(process.env.BULLX_API_BASE_URL || 'https://bullx-ai-console.bullx-console.workers.dev').replace(/\/+$/, '');
const ACCESS_CODE = process.env.BULLX_ACCESS_CODE || '';
const DEVICE_ID = process.env.BULLX_DEVICE_ID || '';
const INTERNAL_SERVICE_TOKEN = process.env.BULLX_INTERNAL_SERVICE_TOKEN || '';
const PORT = Number(process.env.PORT || 8080);
const SCAN_INTERVAL_MS = Math.max(15_500, Number(process.env.BOT_SCAN_INTERVAL_MS || 16_000));
const CAPACITY_REFRESH_MS = Math.max(60_000, Number(process.env.BOT_CAPACITY_REFRESH_MS || 600_000));
const MIN_NET_USD = Math.max(1, Number(process.env.BOT_MIN_NET_PROFIT_USD || 1));
const MIN_NET_PERCENT = Math.max(1, Number(process.env.BOT_MIN_NET_PROFIT_PERCENT || 1));
const OPTIONS_REFRESH_MS = Math.max(60_000, Number(process.env.BOT_OPTIONS_REFRESH_MS || 900_000));
const OPTIONS_REFRESH_RETRY_MS = Math.max(30_000, Number(process.env.BOT_OPTIONS_REFRESH_RETRY_MS || 60_000));
const ALERT_COOLDOWN_MS = Math.max(30_000, Number(process.env.BOT_ALERT_COOLDOWN_MS || 180_000));
const MAX_ALERTS_PER_HOUR = Math.max(1, Number(process.env.BOT_MAX_ALERTS_PER_HOUR || 12));
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const CONTROL_TOKEN = process.env.BOT_CONTROL_TOKEN || '';
const BOT_ENABLED = String(process.env.BOT_ENABLED ?? 'true').toLowerCase() !== 'false';
const BOT_AI_TELEGRAM_BRIEF = String(process.env.BOT_AI_TELEGRAM_BRIEF ?? 'true').toLowerCase() !== 'false';
const BOT_MANUEL_FLASH_ARB_ENABLED = String(process.env.BOT_MANUEL_FLASH_ARB_ENABLED ?? 'true').toLowerCase() !== 'false';
const DATA_DIR = path.resolve(process.env.BOT_DATA_DIR || './bot/data');

const PAIR_WHITELIST = parsePairSet(process.env.BOT_PAIR_WHITELIST || '');
const PAIR_BLACKLIST = parsePairSet(process.env.BOT_PAIR_BLACKLIST || '');

function apiHeaders() {
  const headers = { accept: 'application/json', 'content-type': 'application/json' };
  if (INTERNAL_SERVICE_TOKEN) headers.authorization = 'Bearer ' + INTERNAL_SERVICE_TOKEN;
  // The currently deployed Worker validates the licensed device headers; send them
  // alongside the scoped token so the monitor remains compatible during rollout.
  if (ACCESS_CODE) headers['x-bullx-access-code'] = ACCESS_CODE;
  if (DEVICE_ID) headers['x-bullx-device-id'] = DEVICE_ID;
  return headers;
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
  universeScope: 'ALL_CONFIGURED_WORKER_TOKENS_AND_SCAN_SIZES',
  universeRefreshedAt: null,
  universeRefreshCount: 0,
  status: 'starting',
  startedAt: new Date().toISOString(),
  lastHeartbeat: null,
  lastScanAt: null,
  lastError: null,
  totalScans: 0,
  totalPositiveCandidates: 0,
  totalCapacityConfirmed: 0,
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
const alertCooldowns = new Map();
let hourlyAlerts = [];
let tasks = [];
let taskCursor = 0;
let optionsRefreshAt = 0;
let optionsRefreshAttemptAt = 0;
let loopStarted = false;

function log(event, details = {}) {
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), event, ...details }) + '\n');
}

function buildTasks(chains) {
  return buildScanTasks(chains, { whitelist: PAIR_WHITELIST, blacklist: PAIR_BLACKLIST });
}

async function loadScanOptions() {
  optionsRefreshAttemptAt = Date.now();
  if (!INTERNAL_SERVICE_TOKEN && (!ACCESS_CODE || !DEVICE_ID)) throw new Error('BULLX service token or a valid activation code and device ID must be configured');
  const chains = await connector.getScanOptions();
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('BULLX did not return configured scan networks');
  state.chains = chains.map((chain) => ({ id: chain.id, label: chain.label }));
  tasks = buildTasks(chains);
  taskCursor = tasks.length ? taskCursor % tasks.length : 0;
  state.taskCount = tasks.length;
  state.universeRefreshedAt = new Date().toISOString();
  state.universeRefreshCount += 1;
  optionsRefreshAt = Date.now();
  if (!tasks.length) throw new Error('No token pairs remain after the configured whitelist/blacklist filters');
  log('scan_options_loaded', { chains: state.chains.length, pairsAndSizes: tasks.length, refreshCount: state.universeRefreshCount });
}

async function refreshProviderSnapshot(chain) {
  const now = Date.now();
  const last = capacityRefreshAt.get(chain) || 0;
  if (now - last < CAPACITY_REFRESH_MS) return state.providerSnapshots[chain] || null;
  const results = await Promise.allSettled([
    connector.getFlashLiquidity(chain),
    connector.getProviderSnapshot(chain),
  ]);
  const snapshot = {
    checkedAt: new Date().toISOString(),
    aave: results[0].status === 'fulfilled' ? results[0].value : { error: String(results[0].reason?.message || results[0].reason) },
    providers: results[1].status === 'fulfilled' ? results[1].value : { error: String(results[1].reason?.message || results[1].reason) },
  };
  state.providerSnapshots[chain] = snapshot;
  capacityRefreshAt.set(chain, now);
  log('provider_capacity_refresh', {
    chain,
    aaveStatus: snapshot.aave?.mode || (snapshot.aave?.error ? 'ERROR' : 'UNKNOWN'),
    providersStatus: snapshot.providers?.mode || (snapshot.providers?.error ? 'ERROR' : 'UNKNOWN'),
  });
  return snapshot;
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

function formatOpportunity(chain, opportunity, provider, strategy) {
  return [
    'BULLX · نامزد آربیتراژ (پایش فقط‌خواندنی)',
    chain + ' · ' + opportunity.pair,
    'راهبرد: ' + (strategy === 'MANUEL_AAVE_V3_UNISWAP_V3_SUSHISWAP_V2' ? 'Manuel Flash Arb · Arbitrum · Aave V3 · Uniswap V3 / SushiSwap V2' : strategy),
    'سود خالص تخمینی: ' + opportunity.netProfitUsd + ' USD (' + opportunity.netProfitPercent + '%)',
    'مقدار: ' + opportunity.inputAmount + ' ' + opportunity.inputToken,
    'خرید: ' + opportunity.buy?.dex + ' → فروش: ' + opportunity.sell?.dex,
    'وام‌دهندهٔ بررسی‌شده: ' + provider,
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
  for (const opportunity of opportunities) {
    const manuelRoute = BOT_MANUEL_FLASH_ARB_ENABLED
      ? classifyManuelFlashArb(task.chain, opportunity)
      : null;
    const strategy = manuelRoute
      ? manuelRoute.strategy
      : classifyOpportunity(opportunity);
    state.strategyCounts[strategy] = (state.strategyCounts[strategy] || 0) + 1;
    const strategyDecision = evaluateStrategyOpportunity(opportunity, {
      minNetProfitUsd: MIN_NET_USD,
      minNetProfitPercent: MIN_NET_PERCENT,
    });
    if (!strategyDecision.eligible) continue;
    state.totalPositiveCandidates += 1;
    // Manuel's route is Aave V3-specific. Other BULLX strategies continue to use
    // the provider-aware read-only capacity selector already used by the scanner.
    const aaveCapacity = manuelRoute
      ? hasAaveFlashCapacity(opportunity, capacity?.aave)
      : null;
    const capacityCheck = manuelRoute
      ? (aaveCapacity.available ? { ...aaveCapacity, provider: 'Aave V3' } : aaveCapacity)
      : hasSupportedFlashCapacity(opportunity, capacity);
    if (!capacityCheck.available) continue;
    confirmed += 1;
    state.totalCapacityConfirmed += 1;
    const key = makeOpportunityKey(task.chain, opportunity);
    const previous = alertCooldowns.get(key) || 0;
    const now = Date.now();
    if (now - previous < ALERT_COOLDOWN_MS) continue;
    hourlyAlerts = hourlyAlerts.filter((time) => now - time < 3_600_000);
    if (hourlyAlerts.length >= MAX_ALERTS_PER_HOUR) continue;
    alertCooldowns.set(key, now);
    hourlyAlerts.push(now);
    const event = {
      id: key,
      detectedAt: new Date(now).toISOString(),
      chain: task.chain,
      pair: opportunity.pair,
      strategy,
      inputAmount: opportunity.inputAmount,
      inputToken: opportunity.inputToken,
      netProfitUsd: opportunity.netProfitUsd,
      netProfitPercent: opportunity.netProfitPercent,
      buy: opportunity.buy,
      sell: opportunity.sell,
      provider: capacityCheck.provider,
      capacity: capacityCheck.asset?.availableLiquidity,
      status: 'OPPORTUNITY_DETECTED_NOT_EXECUTED',
      integration: manuelRoute ? 'MANUEL_FLASH_ARB' : null,
    };
    state.recentOpportunities.unshift(event);
    state.recentOpportunities = state.recentOpportunities.slice(0, 25);
    log('positive_net_candidate', event);
    try {
      let telegramText = formatOpportunity(task.chain, opportunity, capacityCheck.provider, strategy);
      if (BOT_AI_TELEGRAM_BRIEF) {
        try {
          const aiBrief = await buildAstraTelegramBrief(apiRequest, event);
          if (aiBrief?.answer) {
            const label = aiBrief.provider === 'VERCEL_AI_GATEWAY' ? 'GPT-6.3 Astra' : 'BULLX AI';
            telegramText += '\n\n' + label + ': ' + aiBrief.answer;
          }
        } catch (aiError) {
          log('astra_telegram_brief_failed', { error: String(aiError?.message || aiError).slice(0, 180) });
        }
      }
      if (await sendTelegramMessage(telegramText)) {
        state.totalAlertsSent += 1;
        log('telegram_alert_delivered', { chain: task.chain, pair: opportunity.pair, strategy });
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
  while (true) {
    state.lastHeartbeat = new Date().toISOString();
    if (state.paused) {
      state.status = 'paused';
      await sleep(5_000);
      continue;
    }
    const nowForRefresh = Date.now();
    const universeRefreshDue = !tasks.length ||
      nowForRefresh - optionsRefreshAt >= OPTIONS_REFRESH_MS ||
      nowForRefresh - optionsRefreshAttemptAt >= OPTIONS_REFRESH_RETRY_MS;
    if (universeRefreshDue) {
      try { await loadScanOptions(); }
      catch (error) {
        state.lastError = String(error?.message || error).slice(0, 240);
        state.status = tasks.length ? 'degraded' : 'configuration_error';
        log('scan_options_refresh_failed', { error: state.lastError, retainingPreviousUniverse: tasks.length > 0 });
        if (!tasks.length) {
          await sleep(30_000);
          continue;
        }
      }
    }
    const task = tasks[taskCursor % tasks.length];
    taskCursor = (taskCursor + 1) % tasks.length;
    state.taskIndex = taskCursor;
    const started = Date.now();
    state.status = 'scanning';
    state.currentTask = task;
    try {
      await refreshProviderSnapshot(task.chain);
      await scanOneTask(task);
      state.status = 'active';
      state.lastError = null;
    } catch (error) {
      state.lastError = String(error?.message || error).slice(0, 240);
      state.status = error.status === 401 || error.status === 403 ? 'authorization_error' : 'degraded';
      log('scan_failed', { chain: task.chain, pair: task.pair, status: error.status || null, error: state.lastError });
      if (error.status === 401 || error.status === 403) state.paused = true;
    }
    state.lastHeartbeat = new Date().toISOString();
    const wait = Math.max(0, SCAN_INTERVAL_MS - (Date.now() - started));
    if (wait) await sleep(wait);
  }
}

function safeStatus() {
  return {
    ...state,
    apiConfigured: Boolean(INTERNAL_SERVICE_TOKEN || (ACCESS_CODE && DEVICE_ID)),
    apiAuthMode: INTERNAL_SERVICE_TOKEN ? 'SCOPED_SERVICE_TOKEN' : (ACCESS_CODE && DEVICE_ID ? 'LICENSE' : 'MISSING'),
    telegramConfigured: Boolean(TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID),
    liveExecutionEnabled: false,
    executionStatus: 'BLOCKED: no independently verified deployed Executor and no approved remote signer',
    scanIntervalMs: SCAN_INTERVAL_MS,
    capacityRefreshMs: CAPACITY_REFRESH_MS,
    minimumNetProfitUsd: MIN_NET_USD,
    minimumNetProfitPercent: MIN_NET_PERCENT,
    optionsRefreshMs: OPTIONS_REFRESH_MS,
    universeRefreshedAt: state.universeRefreshedAt,
    universeRefreshCount: state.universeRefreshCount,
    pairWhitelistCount: PAIR_WHITELIST.size,
    pairBlacklistCount: PAIR_BLACKLIST.size,
    manuelFlashArb: manuelFlashArbStatus(BOT_MANUEL_FLASH_ARB_ENABLED),
    flashLoanProviders: flashloanProviderStatus(),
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

async function readJsonBody(req, maxBytes = 8192) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > maxBytes) throw new Error('Request body too large'); chunks.push(chunk); }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('JSON object required');
  return parsed;
}

async function runWorkerCommand(task) {
  const handlers = {
    STATUS: async () => safeStatus(),
    PAUSE_SCANNER: async () => { state.paused = true; state.status = 'paused'; return { paused: true }; },
    RESUME_SCANNER: async () => { state.paused = false; state.status = 'active'; return { paused: false }; },
    SCAN_NEXT: async () => {
      if (!tasks.length) throw new Error('Scan universe is not ready');
      const scanTask = tasks[taskCursor % tasks.length]; taskCursor = (taskCursor + 1) % tasks.length;
      await refreshProviderSnapshot(scanTask.chain); await scanOneTask(scanTask);
      return { scanned: { chain: scanTask.chain, pair: scanTask.pair, amount: scanTask.amount }, totalScans: state.totalScans };
    },
    ANALYTICS: async () => { const records = await readScanSamples(DATA_DIR, 5000); return { source: 'BULLX_WORKER_QUOTE_HISTORY', summary: summarizeQuoteHistory(records, MIN_NET_USD, MIN_NET_PERCENT), calibration: calibrateThresholds(records) }; },
    LIST_STRATEGIES: async () => ({ strategies: strategyRegistry() }),
    LIST_FLASH_PROVIDERS: async () => ({ providers: flashloanProviderStatus() }),
  };
  return handlers;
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
      sendJson(res, 200, { ok: true, mode: state.mode, status: state.status, liveExecutionEnabled: false });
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
    if (url.pathname.startsWith('/worker/')) {
      if (!authorizedControl(req)) { sendJson(res, 401, { error: 'Unauthorized' }); return; }
      if (req.method === 'GET' && url.pathname === '/worker') { sendJson(res, 200, { ...workerCapabilities(), queue: listWorkerTasks(30) }); return; }
      if (req.method === 'GET' && url.pathname.startsWith('/worker/tasks/')) {
        const id = decodeURIComponent(url.pathname.slice('/worker/tasks/'.length));
        const task = getWorkerTask(id); sendJson(res, task ? 200 : 404, task || { error: 'Task not found' }); return;
      }
      if (req.method === 'POST' && url.pathname === '/worker/tasks') {
        const body = await readJsonBody(req); const task = enqueueWorkerTask(body);
        processWorkerQueue(runWorkerCommand).catch((error) => log('worker_queue_failed', { error: String(error?.message || error) }));
        sendJson(res, 202, task); return;
      }
    }
    if (req.method === 'GET' && url.pathname === '/strategies') {
      sendJson(res, 200, { mode: 'AUTONOMOUS_SCAN_ONLY', strategies: strategyRegistry() });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/integrations') {
      sendJson(res, 200, {
        mode: 'AUTONOMOUS_SCAN_ONLY',
        liveExecutionEnabled: false,
        integrations: [manuelFlashArbStatus(BOT_MANUEL_FLASH_ARB_ENABLED)],
        flashLoanProviders: flashloanProviderStatus(),
      });
      return;
    }
    if (req.method === 'POST' && (url.pathname === '/control/pause' || url.pathname === '/control/resume')) {
      if (!authorizedControl(req)) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return;
      }
      state.paused = url.pathname.endsWith('/pause');
      state.status = state.paused ? 'paused' : 'active';
      sendJson(res, 200, { paused: state.paused, liveExecutionEnabled: false });
      return;
    }
    sendJson(res, 404, { error: 'Not found' });
  } catch (error) {
    log('http_handler_error', { error: String(error?.message || error).slice(0, 180) });
    sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => log('http_server_started', { port: PORT, mode: state.mode }));
process.on('SIGTERM', () => { state.status = 'stopping'; server.close(() => process.exit(0)); });
process.on('SIGINT', () => { state.status = 'stopping'; server.close(() => process.exit(0)); });

state.paused = !BOT_ENABLED;
runLoop().catch((error) => {
  state.status = 'fatal';
  state.lastError = String(error?.stack || error).slice(0, 1000);
  log('fatal_error', { error: state.lastError });
  process.exitCode = 1;
});
