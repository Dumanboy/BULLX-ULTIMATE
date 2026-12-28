function finite(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function safeLabel(value, max = 60) {
  if (typeof value !== 'string') return '';
  return [...value].map((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : character;
  }).join('').trim().slice(0, max);
}

function clamp(value) {
  return Math.min(1, Math.max(0, value));
}

/**
 * Deterministic candidate-quality score. This is not a probability of profit
 * and is never an execution permission. Eligibility remains controlled by
 * strategy and verified lender-capacity checks outside this module.
 */
export function scoreOpportunityIntelligence({ opportunity, strategyDecision, capacityCheck, strategy }) {
  const op = opportunity && typeof opportunity === 'object' ? opportunity : {};
  const netUsd = finite(op.netProfitUsd);
  const netPct = finite(op.netProfitPercent);
  const inputAmount = finite(op.inputAmount);
  const supportedStrategy = Boolean(strategy && strategy !== 'UNCLASSIFIED');
  const capacityVerified = capacityCheck?.available === true && Boolean(safeLabel(capacityCheck.provider, 80));
  const distinctVenues = Boolean(
    safeLabel(op.buy?.dex, 80) && safeLabel(op.sell?.dex, 80) &&
    safeLabel(op.buy?.dex, 80).toLowerCase() !== safeLabel(op.sell?.dex, 80).toLowerCase(),
  );
  const poolEvidence = Boolean(safeLabel(op.buy?.pool, 100) && safeLabel(op.sell?.pool, 100));
  const costEvidence = op.positiveNet === true &&
    op.profitability === 'ESTIMATED_NET_PROFIT' &&
    !op.notEvaluableReason && netUsd !== null && netUsd > 0 && netPct !== null && netPct > 0;
  const amountEvidence = inputAmount !== null && inputAmount > 0 &&
    Boolean(safeLabel(op.inputToken, 24) && safeLabel(op.outputToken, 24));
  const components = {
    netMargin: costEvidence
      ? Math.round((clamp(netUsd / 25) * 10 + clamp(netPct / 2) * 15) * 10) / 10
      : 0,
    capacityEvidence: capacityVerified ? 25 : 0,
    strategyEvidence: supportedStrategy ? 15 : 0,
    routeEvidence: distinctVenues ? (poolEvidence ? 20 : 12) : 0,
    inputIntegrity: amountEvidence ? 15 : 0,
    costModelEvidence: costEvidence ? 15 : 0,
  };
  const score = Math.min(100, Math.round(Object.values(components).reduce((sum, value) => sum + value, 0)));
  const tier = score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
  const reasons = [];
  if (!costEvidence) reasons.push('Positive estimated net profit and complete cost fields are not confirmed.');
  if (!capacityVerified) reasons.push('No supported lender capacity confirmation for this exact asset and amount.');
  if (!supportedStrategy) reasons.push('Strategy metadata is incomplete or unsupported.');
  if (!distinctVenues) reasons.push('Two distinct trading venues are not established.');
  if (!poolEvidence) reasons.push('Pool identifiers are missing from one or both venue quotes.');
  if (!amountEvidence) reasons.push('Input amount or token identity is missing.');
  if (!reasons.length) reasons.push('Required monitor-quality evidence is present; final on-chain execution checks are still separate.');

  return Object.freeze({
    score,
    tier,
    components: Object.freeze(components),
    reasons: Object.freeze(reasons.slice(0, 6)),
    scoreMeaning: 'Deterministic evidence-quality rank, not a profit probability or realized P&L.',
    monitorEligible: strategyDecision?.eligible === true && capacityCheck?.available === true,
    executionAuthorized: false,
  });
}
