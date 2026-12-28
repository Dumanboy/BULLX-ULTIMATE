import { agentResult, fetchJson, safeText } from './agent-utils.mjs';

function normalizePair(value) {
  return String(value ?? '').toUpperCase().replaceAll('/', '-').replaceAll('_', '-').replaceAll(' ', '');
}

function valuesFrom(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (payload && typeof payload === 'object') {
    return Object.entries(payload).map(([tradingPair, value]) => (
      value && typeof value === 'object' ? { trading_pair: tradingPair, ...value } : null
    )).filter(Boolean);
  }
  return [];
}

function readTicker(row) {
  const pair = row?.trading_pair ?? row?.tradingPair ?? row?.symbol ?? row?.market;
  const bid = Number(row?.bid ?? row?.bid_price ?? row?.bidPrice ?? row?.best_bid ?? row?.bestBid);
  const ask = Number(row?.ask ?? row?.ask_price ?? row?.askPrice ?? row?.best_ask ?? row?.bestAsk);
  if (!pair || !Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0 || ask < bid) return null;
  return { pair: normalizePair(pair), bid, ask, mid: (bid + ask) / 2 };
}

export async function runHummingbotScout({ task, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const baseUrl = String(env.HUMMINGBOT_API_URL || '').trim().replace(/\/+$/, '');
  const username = String(env.HUMMINGBOT_API_USER || '').trim();
  const password = String(env.HUMMINGBOT_API_PASS || '');
  if (!baseUrl || !username || !password) {
    return agentResult('HUMMINGBOT_SCOUT', 'NOT_CONFIGURED', {
      reason: 'HUMMINGBOT_API_URL, HUMMINGBOT_API_USER and HUMMINGBOT_API_PASS are required.',
      mode: 'READ_ONLY_MARKET_DATA',
    });
  }

  const authorization = 'Basic ' + Buffer.from(username + ':' + password).toString('base64');
  const headers = { authorization, accept: 'application/json' };
  try {
    const connectorPayload = await fetchJson(baseUrl + '/connectors/', { headers }, 6_000, fetchImpl);
    const available = Array.isArray(connectorPayload) ? connectorPayload
      : Array.isArray(connectorPayload?.data) ? connectorPayload.data
        : Array.isArray(connectorPayload?.connectors) ? connectorPayload.connectors : [];
    const configured = String(env.HUMMINGBOT_CONNECTORS || '').split(',').map((item) => item.trim()).filter(Boolean);
    const connectors = (configured.length ? configured : available)
      .map((item) => typeof item === 'string' ? item : item?.name || item?.connector_name)
      .filter((item) => typeof item === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item))
      .slice(0, 8);
    if (!connectors.length) {
      return agentResult('HUMMINGBOT_SCOUT', 'NO_CONNECTORS', {
        reason: 'Hummingbot API responded, but no connector names were available.',
        mode: 'READ_ONLY_MARKET_DATA',
      });
    }

    const wanted = new Set([
      normalizePair(task?.tokenIn + '-' + task?.tokenOut),
      normalizePair(task?.tokenOut + '-' + task?.tokenIn),
    ]);
    const results = await Promise.allSettled(connectors.map(async (connector) => {
      const payload = await fetchJson(
        baseUrl + '/market-data/tickers/' + encodeURIComponent(connector),
        { headers },
        6_000,
        fetchImpl,
      );
      return { connector, rows: valuesFrom(payload).map(readTicker).filter(Boolean).filter((row) => wanted.has(row.pair)) };
    }));
    const quotes = results.flatMap((result) => result.status === 'fulfilled'
      ? result.value.rows.map((row) => ({ connector: result.value.connector, ...row }))
      : []);
    const failedConnectors = results.filter((result) => result.status === 'rejected').length;
    if (!quotes.length) {
      return agentResult('HUMMINGBOT_SCOUT', failedConnectors === connectors.length ? 'DEGRADED' : 'NO_PAIR_TICKER', {
        connectorsQueried: connectors,
        failedConnectors,
        reason: 'No matching cached ticker was returned for the requested token pair.',
        mode: 'READ_ONLY_MARKET_DATA',
      });
    }
    let bestCrossConnector = null;
    for (const bid of quotes) {
      for (const ask of quotes) {
        if (bid.connector === ask.connector || bid.pair !== ask.pair || ask.ask <= 0) continue;
        const spreadBps = ((bid.bid - ask.ask) / ask.ask) * 10_000;
        if (!bestCrossConnector || spreadBps > bestCrossConnector.spreadBps) {
          bestCrossConnector = {
            pair: bid.pair,
            buyConnector: ask.connector,
            buyAsk: ask.ask,
            sellConnector: bid.connector,
            sellBid: bid.bid,
            spreadBps: Math.round(spreadBps * 100) / 100,
          };
        }
      }
    }
    const bestBid = [...quotes].sort((a, b) => b.bid - a.bid)[0];
    const bestAsk = [...quotes].sort((a, b) => a.ask - b.ask)[0];
    return agentResult('HUMMINGBOT_SCOUT', 'OBSERVED', {
      mode: 'READ_ONLY_MARKET_DATA',
      connectorsQueried: connectors,
      failedConnectors,
      quotes: quotes.slice(0, 12),
      bestBid,
      bestAsk,
      bestCrossConnector,
      crossConnectorSpreadBps: bestCrossConnector?.spreadBps ?? null,
      note: 'Ticker snapshots are indicative; they are not executable depth-aware fills and no order endpoint is called.',
    });
  } catch (error) {
    return agentResult('HUMMINGBOT_SCOUT', 'DEGRADED', {
      reason: safeText(error?.message || String(error), 180),
      mode: 'READ_ONLY_MARKET_DATA',
    });
  }
}
