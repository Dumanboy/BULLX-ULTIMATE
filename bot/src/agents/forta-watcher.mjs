import { agentResult, chainIdFor, fetchJson, isAddress, safeText, tokenDetails } from './agent-utils.mjs';

const QUERY = `query BullxRecentAlerts($input: AlertsInput) {
  alerts(input: $input) {
    alerts {
      alertId
      addresses
      createdAt
      description
      name
      severity
      findingType
      chainId
      scanNodeCount
      source {
        transactionHash
        block { number timestamp hash chainId }
      }
    }
    pageInfo { hasNextPage totalAlerts { value relation } }
  }
}`;

export async function runFortaWatcher({ task, opportunity, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (String(env.FORTA_ENABLED ?? 'true').toLowerCase() === 'false') {
    return agentResult('FORTA_WATCHER', 'DISABLED', { reason: 'Forta screening was disabled by FORTA_ENABLED=false.' });
  }
  const apiKey = String(env.FORTA_API_KEY || '').trim();
  if (!apiKey) {
    return agentResult('FORTA_WATCHER', 'NOT_CONFIGURED', {
      reason: 'Forta GraphQL alerts require an active subscription or trial and an API key.',
      window: 'last 60 minutes',
    });
  }
  const chainId = chainIdFor(task?.chain ?? opportunity?.chain ?? opportunity?.chainId);
  const addresses = [...new Set([
    tokenDetails(opportunity, 'input', task, env).address,
    tokenDetails(opportunity, 'output', task, env).address,
    opportunity?.buy?.pool,
    opportunity?.sell?.pool,
    opportunity?.buy?.poolAddress,
    opportunity?.sell?.poolAddress,
  ].filter(isAddress).map((value) => value.toLowerCase()))].slice(0, 8);
  if (!chainId || !addresses.length) {
    return agentResult('FORTA_WATCHER', 'MISSING_ADDRESSES', {
      chainId,
      reason: 'Forta needs a chain ID and one or more exact contract addresses to search for related alerts.',
      window: 'last 60 minutes',
    });
  }
  try {
    const payload = await fetchJson('https://api.forta.network/graphql', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { input: { addresses, chainId, createdSince: 3_600_000, first: 25, blockSortDirection: 'desc' } },
      }),
    }, 8_000, fetchImpl);
    if (Array.isArray(payload?.errors) && payload.errors.length) {
      throw new Error('Forta GraphQL query returned an error');
    }
    const alerts = Array.isArray(payload?.data?.alerts?.alerts) ? payload.data.alerts.alerts : [];
    const criticalCount = alerts.filter((alert) => String(alert.severity).toUpperCase() === 'CRITICAL').length;
    const highCount = alerts.filter((alert) => String(alert.severity).toUpperCase() === 'HIGH').length;
    const mediumCount = alerts.filter((alert) => String(alert.severity).toUpperCase() === 'MEDIUM').length;
    const recent = alerts.slice(0, 10).map((alert) => ({
      alertId: safeText(alert.alertId, 100),
      name: safeText(alert.name, 140),
      severity: safeText(alert.severity, 24),
      findingType: safeText(alert.findingType, 32),
      description: safeText(alert.description, 240),
      createdAt: safeText(alert.createdAt, 64),
      chainId: alert.chainId,
      scanNodeCount: Number.isFinite(Number(alert.scanNodeCount)) ? Number(alert.scanNodeCount) : null,
      transactionHash: safeText(alert.source?.transactionHash, 80),
      blockNumber: alert.source?.block?.number ?? null,
    }));
    return agentResult('FORTA_WATCHER', criticalCount ? 'CRITICAL_ALERTS' : highCount ? 'HIGH_ALERTS' : alerts.length ? 'ALERTS_FOUND' : 'NO_RECENT_ALERTS', {
      chainId,
      addressesChecked: addresses,
      window: 'last 60 minutes',
      alertCount: alerts.length,
      criticalCount,
      highCount,
      mediumCount,
      alerts: recent,
      hasMore: payload?.data?.alerts?.pageInfo?.hasNextPage === true,
      highRisk: criticalCount > 0,
    });
  } catch (error) {
    return agentResult('FORTA_WATCHER', 'DEGRADED', {
      chainId,
      addressesChecked: addresses,
      reason: safeText(error?.message || String(error), 180),
    });
  }
}
