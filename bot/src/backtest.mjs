import { evaluateNetOpportunity } from './risk.mjs';

function percentile(values, ratio) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return Number(sorted[index].toFixed(6));
}

function flatten(records) {
  const rows = [];
  for (const record of Array.isArray(records) ? records : []) {
    for (const opportunity of Array.isArray(record.opportunities) ? record.opportunities : []) {
      rows.push({ capturedAt: record.capturedAt || null, chain: record.chain || null,
        pair: record.pair || opportunity.pair || null, opportunity });
    }
  }
  return rows;
}

export function summarizeQuoteHistory(records, minNetProfitUsd = 0.5, minNetProfitPercent = 0.1) {
  const rows = flatten(records);
  const evaluated = rows.map((row) => ({ ...row,
    decision: evaluateNetOpportunity(row.opportunity, minNetProfitUsd, minNetProfitPercent) }));
  const eligible = evaluated.filter((row) => row.decision.eligible);
  const values = eligible.map((row) => row.decision.netUsd).filter(Number.isFinite);
  const negatives = evaluated.map((row) => Number(row.opportunity?.netProfitUsd)).filter((value) => Number.isFinite(value) && value < 0);
  return {
    mode: 'HISTORICAL_QUOTE_REPLAY_ONLY',
    disclaimer: 'این آمار بازپخش Quoteهای ذخیره‌شده است؛ هیچ Fill یا P/L تحقق‌یافته‌ای ثبت نشده است.',
    scanSamples: records.length,
    quoteObservations: rows.length,
    candidatesAboveConfiguredThreshold: eligible.length,
    observedQuotePassRatePercent: rows.length ? Number((eligible.length / rows.length * 100).toFixed(3)) : null,
    meanQualifiedNetQuoteUsd: values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(6)) : null,
    medianQualifiedNetQuoteUsd: percentile(values, 0.5),
    p95QualifiedNetQuoteUsd: percentile(values, 0.95),
    bestQualifiedNetQuoteUsd: values.length ? Number(Math.max(...values).toFixed(6)) : null,
    worstObservedNegativeNetQuoteUsd: negatives.length ? Number(Math.min(...negatives).toFixed(6)) : null,
    realizedPnlUsd: null,
    minNetProfitUsd,
    minNetProfitPercent,
  };
}

export function calibrateThresholds(records, candidateThresholds = [0.25, 0.5, 1, 2, 5], minObservations = 30) {
  const rows = flatten(records).filter((row) => {
    const op = row.opportunity;
    return op?.positiveNet === true && op?.profitability === 'ESTIMATED_NET_PROFIT' &&
      Number.isFinite(Number(op.netProfitUsd)) && Number.isFinite(Number(op.netProfitPercent)) && !op.notEvaluableReason;
  });
  if (rows.length < minObservations) return {
    status: 'INSUFFICIENT_OBSERVATIONS', observationCount: rows.length, minimumRequired: minObservations,
    suggestedMinNetProfitUsd: null, candidates: [],
  };
  const split = Math.max(1, Math.floor(rows.length * 0.7));
  const validation = rows.slice(split);
  const candidates = candidateThresholds
    .filter((value) => Number.isFinite(Number(value)) && Number(value) >= 0)
    .map((threshold) => {
      const accepted = validation.filter((row) => Number(row.opportunity.netProfitUsd) >= threshold);
      const average = accepted.length ? accepted.reduce((sum, row) => sum + Number(row.opportunity.netProfitUsd), 0) / accepted.length : null;
      return {
        thresholdUsd: Number(threshold), validationObservations: validation.length,
        acceptedObservations: accepted.length,
        validationPassRatePercent: validation.length ? Number((accepted.length / validation.length * 100).toFixed(3)) : 0,
        meanAcceptedQuoteUsd: average === null ? null : Number(average.toFixed(6)),
      };
    })
    .filter((candidate) => candidate.acceptedObservations >= 3 && candidate.meanAcceptedQuoteUsd !== null)
    .sort((a, b) => b.meanAcceptedQuoteUsd - a.meanAcceptedQuoteUsd || b.thresholdUsd - a.thresholdUsd);
  return {
    status: candidates.length ? 'HOLDOUT_HEURISTIC_READY' : 'NO_VALID_HOLDOUT_CANDIDATE',
    observationCount: rows.length, trainingObservations: split, validationObservations: validation.length,
    suggestedMinNetProfitUsd: candidates[0]?.thresholdUsd ?? null, candidates,
    disclaimer: 'پیشنهاد آستانه بر پایه Quote است، نه سود اجرای واقعی؛ قبل از تغییر تنظیمات باید دستی بازبینی شود.',
  };
}
