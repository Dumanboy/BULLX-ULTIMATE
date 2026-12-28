const REQUEST_TIMEOUT_MS = 6_000;

function text(value, max = 120) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function baseUrl(value) {
  const raw = String(value ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString().replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
}

function configured(id, name, config) {
  return {
    id,
    name,
    category: config.category,
    role: config.role,
    status: config.ready ? 'CONFIGURED_UNVERIFIED' : 'NOT_CONFIGURED',
    configured: Boolean(config.ready),
    connection: config.connection,
    required: config.required,
    limitation: config.limitation,
    executionEnabled: false,
    canPlaceOrders: false,
  };
}

function basicAuth(env, userKey, passKey) {
  const user = String(env[userKey] || '');
  const pass = String(env[passKey] || '');
  if (!user || !pass) return null;
  return 'Basic ' + Buffer.from(user + ':' + pass).toString('base64');
}

async function request(url, { headers = {}, fetchImpl = globalThis.fetch } = {}) {
  const safeUrl = baseUrl(url);
  if (!safeUrl) throw new Error('Configured service URL must be a valid HTTP(S) URL');
  const response = await fetchImpl(safeUrl, {
    method: 'GET',
    headers: { accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const raw = await response.text().catch(() => '');
  let payload = null;
  if (raw) {
    try { payload = JSON.parse(raw); } catch { payload = null; }
  }
  return { ok: response.ok, statusCode: response.status, payload };
}

function responseState(payload) {
  return text(payload?.status || payload?.state || payload?.health || '', 48).toLowerCase();
}

function probeResult(entry, status, details = {}) {
  return {
    ...entry,
    status,
    checkedAt: new Date().toISOString(),
    ...details,
    executionEnabled: false,
    canPlaceOrders: false,
  };
}

export function tradingEngineConfigStatus(env = process.env) {
  const gatewayReady = Boolean(baseUrl(env.HUMMINGBOT_API_URL) && env.HUMMINGBOT_API_USER && env.HUMMINGBOT_API_PASS);
  return [
    configured('HUMMINGBOT_CONDOR', 'Hummingbot Condor', {
      category: 'AI_AGENT_ORCHESTRATOR',
      role: 'Runs/manages the external AI-agent workspace through Hummingbot API.',
      connection: 'Optional operator-owned CONDOR_HEALTH_URL health probe; Condor itself is a separate deployment.',
      required: ['CONDOR_HEALTH_URL'],
      ready: Boolean(baseUrl(env.CONDOR_HEALTH_URL)),
      limitation: 'No Condor control or order endpoint is called by BULLX.',
    }),
    configured('HUMMINGBOT_GATEWAY', 'Hummingbot Gateway', {
      category: 'DEX_MIDDLEWARE',
      role: 'Read Gateway state and available DEX connector inventory through Hummingbot API.',
      connection: 'HUMMINGBOT_API_URL + Basic Auth; GET /gateway/status and GET /gateway/connectors.',
      required: ['HUMMINGBOT_API_URL', 'HUMMINGBOT_API_USER', 'HUMMINGBOT_API_PASS'],
      ready: gatewayReady,
      limitation: 'Only GET endpoints are used; Gateway swap/execute routes are never called.',
    }),
    configured('FREQTRADE_FREQAI', 'Freqtrade + FreqAI', {
      category: 'STRATEGY_ENGINE',
      role: 'Verify the external Freqtrade API is reachable; FreqAI model readiness requires separate runtime evidence.',
      connection: 'FREQTRADE_API_URL; GET /api/v1/ping.',
      required: ['FREQTRADE_API_URL'],
      ready: Boolean(baseUrl(env.FREQTRADE_API_URL)),
      limitation: 'Ping does not prove that FreqAI is trained, active or profitable; no start/stop/order endpoint is called.',
    }),
    configured('OCTOBOT', 'OctoBot', {
      category: 'AUTOMATION_ENGINE',
      role: 'Check the external OctoBot node web interface is reachable.',
      connection: 'OCTOBOT_NODE_URL; GET /.',
      required: ['OCTOBOT_NODE_URL'],
      ready: Boolean(baseUrl(env.OCTOBOT_NODE_URL)),
      limitation: 'HTTP reachability does not prove that a live automation is configured or trading.',
    }),
    configured('NAUTILUS_TRADER', 'NautilusTrader', {
      category: 'EXECUTION_FRAMEWORK',
      role: 'Check an operator-provided NautilusTrader bridge health endpoint.',
      connection: 'NAUTILUS_HEALTH_URL; GET to the custom read-only health endpoint.',
      required: ['NAUTILUS_HEALTH_URL'],
      ready: Boolean(baseUrl(env.NAUTILUS_HEALTH_URL)),
      limitation: 'NautilusTrader is a Python/Rust framework, not a generic HTTP service; a separate bridge process is required.',
    }),
    configured('CCXT_BRIDGE', 'CCXT Exchange Adapter', {
      category: 'EXCHANGE_CONNECTIVITY_LIBRARY',
      role: 'Check an operator-provided bridge built with the CCXT library.',
      connection: 'CCXT_BRIDGE_HEALTH_URL; GET to the custom read-only bridge health endpoint.',
      required: ['CCXT_BRIDGE_HEALTH_URL'],
      ready: Boolean(baseUrl(env.CCXT_BRIDGE_HEALTH_URL)),
      limitation: 'CCXT is a library, not a standalone agent/API; a bridge and exchange credentials are required for private account access.',
    }),
  ];
}

export async function probeTradingEngineIntegrations(env = process.env, fetchImpl = globalThis.fetch) {
  const entries = tradingEngineConfigStatus(env);
  const results = await Promise.all(entries.map(async (entry) => {
    if (!entry.configured) return probeResult(entry, entry.status);
    try {
      if (entry.id === 'HUMMINGBOT_CONDOR') {
        const response = await request(env.CONDOR_HEALTH_URL, { fetchImpl });
        if (!response.ok) return probeResult(entry, 'DEGRADED', { httpStatus: response.statusCode });
        return probeResult(entry, 'HEALTHY_EXTERNAL_HARNESS', {
          runtimeStatus: responseState(response.payload) || 'HTTP_OK',
        });
      }
      if (entry.id === 'HUMMINGBOT_GATEWAY') {
        const auth = basicAuth(env, 'HUMMINGBOT_API_USER', 'HUMMINGBOT_API_PASS');
        const base = baseUrl(env.HUMMINGBOT_API_URL);
        const headers = auth ? { authorization: auth } : {};
        const [gateway, connectors] = await Promise.all([
          request(base + '/gateway/status', { headers, fetchImpl }),
          request(base + '/gateway/connectors', { headers, fetchImpl }),
        ]);
        if (!gateway.ok || !connectors.ok) {
          return probeResult(entry, 'DEGRADED', {
            gatewayHttpStatus: gateway.statusCode,
            connectorsHttpStatus: connectors.statusCode,
          });
        }
        const payload = connectors.payload;
        const connectorRows = Array.isArray(payload) ? payload
          : Array.isArray(payload?.data) ? payload.data
            : Array.isArray(payload?.connectors) ? payload.connectors : [];
        const gatewayState = responseState(gateway.payload);
        const active = gateway.payload?.running === true || gateway.payload?.ready === true
          || ['running', 'active', 'healthy', 'started', 'ready'].includes(gatewayState);
        return probeResult(entry, active ? 'GATEWAY_READY' : 'API_CONNECTED_GATEWAY_STATE_UNCONFIRMED', {
          gatewayRuntimeStatus: gatewayState || 'UNSPECIFIED',
          connectorCount: connectorRows.length,
        });
      }
      if (entry.id === 'FREQTRADE_FREQAI') {
        const base = baseUrl(env.FREQTRADE_API_URL);
        const endpoint = base.endsWith('/api/v1') ? base + '/ping' : base + '/api/v1/ping';
        const auth = basicAuth(env, 'FREQTRADE_API_USER', 'FREQTRADE_API_PASS');
        const response = await request(endpoint, { headers: auth ? { authorization: auth } : {}, fetchImpl });
        const pong = String(response.payload?.status || '').toLowerCase() === 'pong';
        return probeResult(entry, response.ok && pong ? 'API_CONNECTED' : 'DEGRADED', {
          httpStatus: response.statusCode,
          ping: pong ? 'pong' : 'unconfirmed',
          freqAiModelStatus: 'UNVERIFIED',
        });
      }
      if (entry.id === 'OCTOBOT') {
        const response = await request(baseUrl(env.OCTOBOT_NODE_URL) + '/', { fetchImpl });
        return probeResult(entry, response.ok ? 'NODE_UI_REACHABLE' : 'DEGRADED', {
          httpStatus: response.statusCode,
          tradingState: 'NOT_EXPOSED_BY_NODE_ROOT_CHECK',
        });
      }
      if (entry.id === 'NAUTILUS_TRADER') {
        const response = await request(env.NAUTILUS_HEALTH_URL, { fetchImpl });
        if (!response.ok) return probeResult(entry, 'DEGRADED', { httpStatus: response.statusCode });
        const state = responseState(response.payload);
        const healthy = response.payload?.ok === true || response.payload?.healthy === true
          || ['ok', 'healthy', 'ready', 'active'].includes(state);
        return probeResult(entry, healthy ? 'BRIDGE_HEALTHY' : 'BRIDGE_HTTP_REACHABLE_STATE_UNCONFIRMED', {
          runtimeStatus: state || 'UNSPECIFIED',
        });
      }
      if (entry.id === 'CCXT_BRIDGE') {
        const response = await request(env.CCXT_BRIDGE_HEALTH_URL, { fetchImpl });
        if (!response.ok) return probeResult(entry, 'DEGRADED', { httpStatus: response.statusCode });
        const ccxtAvailable = response.payload?.ccxtAvailable === true || response.payload?.ccxt_available === true;
        return probeResult(entry, ccxtAvailable ? 'CCXT_BRIDGE_HEALTHY' : 'BRIDGE_HTTP_REACHABLE_RUNTIME_UNVERIFIED', {
          ccxtAvailable,
          runtimeStatus: responseState(response.payload) || 'UNSPECIFIED',
        });
      }
      return probeResult(entry, 'UNSUPPORTED');
    } catch (error) {
      return probeResult(entry, 'DEGRADED', { reason: text(error?.message || error, 160) });
    }
  }));
  return results;
}

export function tradingEngineSummary(results = []) {
  const rows = Array.isArray(results) ? results : [];
  const readyStatuses = new Set([
    'HEALTHY_EXTERNAL_HARNESS',
    'GATEWAY_READY',
    'API_CONNECTED',
    'NODE_UI_REACHABLE',
    'BRIDGE_HEALTHY',
    'CCXT_BRIDGE_HEALTHY',
  ]);
  return {
    engineCount: rows.length,
    configuredCount: rows.filter((row) => row.configured).length,
    reachableCount: rows.filter((row) => readyStatuses.has(row.status)).length,
    executionEnabled: false,
    canPlaceOrders: false,
  };
}
