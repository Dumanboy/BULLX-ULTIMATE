import { agentResult, safeText } from './agent-utils.mjs';

export function getAgentTeamStatus(env = process.env) {
  const hummingbot = Boolean(env.HUMMINGBOT_API_URL && env.HUMMINGBOT_API_USER && env.HUMMINGBOT_API_PASS);
  const zeroX = Boolean(env.ZEROX_API_KEY);
  const goplus = String(env.GOPLUS_ENABLED ?? 'true').toLowerCase() !== 'false';
  const forta = String(env.FORTA_ENABLED ?? 'true').toLowerCase() !== 'false' && Boolean(env.FORTA_API_KEY);
  const tenderly = Boolean(env.TENDERLY_NODE_RPC_URL ||
    (env.TENDERLY_ACCOUNT_SLUG && env.TENDERLY_PROJECT_SLUG && env.TENDERLY_ACCESS_KEY));
  const mev = true; // BULLX supports a public RPC fallback for each configured EVM chain.
  return [
    { id: 'HUMMINGBOT_SCOUT', name: 'Hummingbot Scout', status: hummingbot ? 'CONFIGURED' : 'NOT_CONFIGURED', mode: 'READ_ONLY_MARKET_DATA' },
    { id: 'ZEROX_QUOTE_AUDITOR', name: '0x Quote Auditor', status: zeroX ? 'CONFIGURED' : 'NOT_CONFIGURED', mode: 'INDICATIVE_PRICE_ONLY' },
    { id: 'GOPLUS_SECURITY', name: 'GoPlus Security', status: goplus ? 'READY_PUBLIC_API' : 'DISABLED', mode: 'TOKEN_RISK_SCREENING' },
    { id: 'FORTA_WATCHER', name: 'Forta Watcher', status: forta ? 'CONFIGURED' : (String(env.FORTA_ENABLED ?? 'true').toLowerCase() === 'false' ? 'DISABLED' : 'NOT_CONFIGURED'), mode: 'RECENT_ONCHAIN_ALERTS' },
    { id: 'TENDERLY_SIMULATOR', name: 'Tenderly Simulator', status: tenderly ? 'CONFIGURED' : 'NOT_CONFIGURED', mode: 'SIMULATION_ONLY' },
    { id: 'MEV_GUARDIAN', name: 'MEV Guardian', status: mev ? 'READY_PUBLIC_RPC_FALLBACK' : 'NOT_CONFIGURED', mode: 'PUBLIC_GAS_AND_MEV_ANALYSIS' },
    { id: 'BULLX_AI_SUPERVISOR', name: 'BULLX AI Supervisor', status: 'READY_VIA_BULLX_AI_GATEWAY', mode: 'DETERMINISTIC_ORCHESTRATION_PLUS_AI_COMMENTARY' },
  ];
}

function reviewReasons(results) {
  const reasons = [];
  if (results.GOPLUS_SECURITY?.highRisk) reasons.push('GoPlus reported one or more high-risk token flags.');
  if (results.FORTA_WATCHER?.criticalCount > 0) reasons.push('Forta reported critical on-chain alerts for candidate addresses.');
  if (results.FORTA_WATCHER?.highCount > 0) reasons.push('Forta reported high-severity on-chain alerts.');
  if (results.TENDERLY_SIMULATOR?.status === 'REVERTED') reasons.push('Tenderly simulation reverted.');
  for (const [id, result] of Object.entries(results)) {
    if (['NOT_CONFIGURED', 'DEGRADED', 'MISSING_TOKEN_ADDRESSES', 'MISSING_ADDRESSES', 'INSUFFICIENT_TOKEN_METADATA', 'AWAITING_EXECUTION_PAYLOAD', 'NO_PAIR_TICKER', 'NO_LIQUIDITY', 'INCOMPLETE_COVERAGE', 'NO_SECURITY_RESULT'].includes(result?.status)) {
      reasons.push(id + ': ' + (result?.reason || result?.status || 'evidence incomplete'));
    }
  }
  return reasons.slice(0, 10);
}

export function superviseAgentEvidence(agentResults = {}) {
  const results = agentResults && typeof agentResults === 'object' ? agentResults : {};
  const specialists = ['HUMMINGBOT_SCOUT', 'ZEROX_QUOTE_AUDITOR', 'GOPLUS_SECURITY', 'FORTA_WATCHER', 'TENDERLY_SIMULATOR', 'MEV_GUARDIAN'];
  const completedStates = {
    HUMMINGBOT_SCOUT: ['OBSERVED'],
    ZEROX_QUOTE_AUDITOR: ['INDICATIVE_QUOTE', 'NO_LIQUIDITY'],
    GOPLUS_SECURITY: ['ASSESSED_NO_FLAGGED_RISK', 'REVIEW', 'HIGH_RISK'],
    FORTA_WATCHER: ['CRITICAL_ALERTS', 'HIGH_ALERTS', 'ALERTS_FOUND', 'NO_RECENT_ALERTS'],
    TENDERLY_SIMULATOR: ['SIMULATED_SUCCESS', 'REVERTED'],
    MEV_GUARDIAN: ['FEE_WINDOW_OBSERVED', 'ELEVATED_TIP_PRESSURE'],
  };
  const configured = specialists.filter((id) => completedStates[id].includes(results[id]?.status)).length;
  const critical = Boolean(
    results.GOPLUS_SECURITY?.highRisk ||
    Number(results.FORTA_WATCHER?.criticalCount || 0) > 0 ||
    results.TENDERLY_SIMULATOR?.status === 'REVERTED',
  );
  const high = Number(results.FORTA_WATCHER?.highCount || 0) > 0 ||
    Number(results.FORTA_WATCHER?.mediumCount || 0) > 0 ||
    ['HIGH_RISK', 'REVIEW', 'ELEVATED_TIP_PRESSURE'].includes(results.GOPLUS_SECURITY?.status) ||
    results.ZEROX_QUOTE_AUDITOR?.simulationIncomplete === true ||
    results.MEV_GUARDIAN?.elevatedTipPressure === true;
  const incompleteStatuses = new Set(['NOT_CONFIGURED', 'DEGRADED', 'MISSING_TOKEN_ADDRESSES', 'MISSING_ADDRESSES', 'INSUFFICIENT_TOKEN_METADATA', 'AWAITING_EXECUTION_PAYLOAD', 'NO_PAIR_TICKER', 'NO_LIQUIDITY', 'INCOMPLETE_COVERAGE', 'NO_SECURITY_RESULT', 'SIMULATION_RESULT_UNCLEAR']);
  const incomplete = specialists.some((id) => incompleteStatuses.has(results[id]?.status));
  const reasons = reviewReasons(results);
  const verdict = critical ? 'REJECT'
    : high || configured < specialists.length || incomplete ? 'REVIEW'
      : 'MONITOR_ONLY';
  return agentResult('BULLX_AI_SUPERVISOR', verdict, {
    configuredSpecialists: configured,
    totalSpecialists: specialists.length,
    evidenceCoveragePercent: Math.round((configured / specialists.length) * 100),
    hardRiskGate: critical ? 'BLOCK_CANDIDATE_ALERT' : configured === specialists.length ? 'NO_CRITICAL_FLAG_IN_COMPLETED_EVIDENCE' : 'INCOMPLETE_EVIDENCE_NO_CLEARANCE',
    reasons,
    executionAuthorized: false,
    note: 'The supervisor only combines evidence and requests explanatory AI commentary. It cannot change quotes, capacity, deterministic economics, or execution permission.',
  });
}

export function formatSupervisorSummary(supervisor, agentResults = {}) {
  const verdictText = {
    REJECT: 'رد توسط دروازهٔ ریسک',
    REVIEW: 'نیازمند بازبینی بیشتر',
    MONITOR_ONLY: 'فقط پایش؛ ریسک بحرانی گزارش نشد',
  }[supervisor?.status] || 'وضعیت نامشخص';
  const rows = Object.entries(agentResults).map(([id, result]) => id + ': ' + (result?.status || 'UNKNOWN'));
  return [
    'مدیر مرکزی BULLX: ' + verdictText,
    'پوشش شواهد: ' + (supervisor?.evidenceCoveragePercent ?? 0) + '%',
    ...(supervisor?.reasons || []).map((reason) => 'هشدار: ' + safeText(reason, 160)),
    ...rows.map((row) => 'ایجنت: ' + safeText(row, 120)),
    'این نتیجه فقط برای پایش است؛ معامله‌ای امضا یا ارسال نشده است.',
  ].join('\n');
}
