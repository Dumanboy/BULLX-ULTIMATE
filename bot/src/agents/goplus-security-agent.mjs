import { agentResult, chainIdFor, fetchJson, safeText, tokenDetails } from './agent-utils.mjs';

function yes(value) {
  return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
}

export async function runGoPlusSecurityAgent({ task, opportunity, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (String(env.GOPLUS_ENABLED ?? 'true').toLowerCase() === 'false') {
    return agentResult('GOPLUS_SECURITY', 'DISABLED', { reason: 'GoPlus screening was disabled by GOPLUS_ENABLED=false.' });
  }
  const chainId = chainIdFor(task?.chain ?? opportunity?.chain ?? opportunity?.chainId);
  const tokens = [
    tokenDetails(opportunity, 'input', task, env),
    tokenDetails(opportunity, 'output', task, env),
  ].filter((token) => token.address);
  const addresses = [...new Set(tokens.map((token) => token.address))];
  if (!chainId || !addresses.length) {
    return agentResult('GOPLUS_SECURITY', 'MISSING_TOKEN_ADDRESSES', {
      chainId,
      reason: 'Token contract addresses are required; symbol-only data is not sufficient for a security check.',
    });
  }

  const url = new URL('https://api.gopluslabs.io/api/v1/token_security/' + chainId);
  url.searchParams.set('contract_addresses', addresses.join(','));
  try {
    const headers = { accept: 'application/json' };
    if (env.GOPLUS_ACCESS_TOKEN) headers.authorization = 'Bearer ' + String(env.GOPLUS_ACCESS_TOKEN).trim();
    const payload = await fetchJson(url.toString(), { headers }, 7_000, fetchImpl);
    if (String(payload?.code) !== '1' || !payload?.result || typeof payload.result !== 'object') {
      return agentResult('GOPLUS_SECURITY', 'NO_SECURITY_RESULT', {
        chainId,
        tokenCount: addresses.length,
        reason: safeText(payload?.message || 'GoPlus did not return token security results.', 180),
      });
    }
    const assessments = addresses.map((address) => {
      const row = payload.result[address] || payload.result[address.toLowerCase()] || {};
      const has = (key) => row[key] !== undefined && row[key] !== null && row[key] !== '';
      const flags = [];
      if (yes(row.is_honeypot)) flags.push('HONEYPOT');
      if (yes(row.is_blacklisted)) flags.push('BLACKLISTED');
      if (yes(row.cannot_sell_all)) flags.push('CANNOT_SELL_ALL');
      if (yes(row.can_take_back_ownership)) flags.push('OWNER_CAN_RETAKE_OWNERSHIP');
      if (yes(row.hidden_owner)) flags.push('HIDDEN_OWNER');
      if (yes(row.is_mintable)) flags.push('MINTABLE');
      if (has('is_open_source') && !yes(row.is_open_source)) flags.push('SOURCE_NOT_OPEN');
      const buyTax = Number(row.buy_tax);
      const sellTax = Number(row.sell_tax);
      if (Number.isFinite(sellTax) && sellTax > 10) flags.push('HIGH_SELL_TAX');
      return {
        address,
        isOpenSource: has('is_open_source') ? yes(row.is_open_source) : null,
        isProxy: has('is_proxy') ? yes(row.is_proxy) : null,
        isHoneypot: has('is_honeypot') ? yes(row.is_honeypot) : null,
        isBlacklisted: has('is_blacklisted') ? yes(row.is_blacklisted) : null,
        isMintable: has('is_mintable') ? yes(row.is_mintable) : null,
        buyTax: Number.isFinite(buyTax) ? buyTax : null,
        sellTax: Number.isFinite(sellTax) ? sellTax : null,
        holderCount: row.holder_count ? String(row.holder_count).slice(0, 24) : null,
        fieldsPresent: ['is_honeypot', 'is_blacklisted', 'is_open_source', 'is_mintable'].filter(has),
        flags,
      };
    });
    const flags = [...new Set(assessments.flatMap((item) => item.flags))];
    const critical = flags.some((flag) => ['HONEYPOT', 'BLACKLISTED', 'CANNOT_SELL_ALL'].includes(flag));
    const coverageComplete = assessments.length === addresses.length && assessments.every((row) => row.fieldsPresent.length === 4);
    const status = critical ? 'HIGH_RISK' : !coverageComplete ? 'INCOMPLETE_COVERAGE' : flags.length ? 'REVIEW' : 'ASSESSED_NO_FLAGGED_RISK';
    return agentResult('GOPLUS_SECURITY', status, {
      chainId,
      tokenAssessments: assessments,
      coverageComplete,
      riskFlags: flags,
      highRisk: critical,
      note: coverageComplete ? 'Automated token-security screening is a signal, not a substitute for source review or a transaction-level sell simulation.' : 'Required security fields were missing for one or more tokens. Missing fields are not a clean result.'
    });
  } catch (error) {
    return agentResult('GOPLUS_SECURITY', 'DEGRADED', {
      chainId,
      reason: safeText(error?.message || String(error), 180),
    });
  }
}
