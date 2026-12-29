export function parseUnits(value, decimals) {
  const text = String(value ?? '').trim();
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw new RangeError('Token decimals must be an integer from 0 to 36');
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new TypeError('Amount must be a non-negative decimal string');
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > decimals) throw new RangeError('Amount has too many decimal places');
  return BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

export function evaluateNetOpportunity(opportunity, minNetProfitUsd = 5, minNetProfitPercent = 0) {
  // Hard business floor: neither caller nor environment may lower net profit below USD 5.
  const effectiveMinNetProfitUsd = Math.max(5, Number.isFinite(Number(minNetProfitUsd)) ? Number(minNetProfitUsd) : 5);
  const effectiveMinNetProfitPercent = Math.max(0, Number.isFinite(Number(minNetProfitPercent)) ? Number(minNetProfitPercent) : 0);
  if (!opportunity || opportunity.positiveNet !== true) return { eligible: false, reason: 'NET_NOT_POSITIVE' };
  if (opportunity.profitability !== 'ESTIMATED_NET_PROFIT') return { eligible: false, reason: 'NET_NOT_EVALUABLE' };
  const netUsd = Number(opportunity.netProfitUsd);
  const netPercent = Number(opportunity.netProfitPercent);
  if (!Number.isFinite(netUsd) || !Number.isFinite(netPercent)) return { eligible: false, reason: 'NET_FIELDS_MISSING' };
  if (netUsd <= 0 || netPercent < 0) return { eligible: false, reason: 'NET_NOT_POSITIVE', netUsd, netPercent };
  if (netUsd < effectiveMinNetProfitUsd) return { eligible: false, reason: 'BELOW_MIN_NET_USD', netUsd, netPercent };
  if (netPercent < effectiveMinNetProfitPercent) return { eligible: false, reason: 'BELOW_MIN_NET_PERCENT', netUsd, netPercent };
  if (opportunity.notEvaluableReason) return { eligible: false, reason: 'COST_MODEL_INCOMPLETE' };
  return { eligible: true, reason: 'ESTIMATED_NET_PROFIT', netUsd, netPercent };
}

function inspectSnapshotFreshness(snapshot, timestampField, { now = Date.now(), maxAgeMs = 180_000 } = {}) {
  if (!snapshot || typeof snapshot !== 'object') return { fresh: false, reason: 'SNAPSHOT_MISSING', ageMs: null, observedAt: null };
  const observedAt = snapshot[timestampField];
  const timestamp = Date.parse(String(observedAt || ''));
  if (!Number.isFinite(timestamp)) return { fresh: false, reason: 'SNAPSHOT_TIMESTAMP_MISSING', ageMs: null, observedAt: null };
  const ageMs = now - timestamp;
  if (ageMs < -30_000) return { fresh: false, reason: 'SNAPSHOT_TIMESTAMP_IN_FUTURE', ageMs, observedAt: new Date(timestamp).toISOString() };
  if (ageMs > maxAgeMs) return { fresh: false, reason: 'SNAPSHOT_STALE', ageMs, observedAt: new Date(timestamp).toISOString() };
  return { fresh: true, reason: 'SNAPSHOT_FRESH', ageMs: Math.max(0, ageMs), observedAt: new Date(timestamp).toISOString() };
}

function contractAddress(value) {
  const address = String(value || '').trim().toLowerCase();
  return /^0x[a-f0-9]{40}$/.test(address) ? address : null;
}

export function hasAaveFlashCapacity(opportunity, liquiditySnapshot, options = {}) {
  if (!opportunity || !liquiditySnapshot || !Array.isArray(liquiditySnapshot.assets)) return { available: false, reason: 'AAVE_CAPACITY_SNAPSHOT_MISSING' };
  const freshness = inspectSnapshotFreshness(liquiditySnapshot, 'observedAt', options);
  if (!freshness.fresh) return {
    available: false,
    reason: freshness.reason === 'SNAPSHOT_STALE' ? 'AAVE_CAPACITY_SNAPSHOT_STALE'
      : freshness.reason === 'SNAPSHOT_TIMESTAMP_MISSING' ? 'AAVE_CAPACITY_TIMESTAMP_MISSING'
        : freshness.reason === 'SNAPSHOT_TIMESTAMP_IN_FUTURE' ? 'AAVE_CAPACITY_TIMESTAMP_INVALID'
          : 'AAVE_CAPACITY_SNAPSHOT_MISSING',
    observedAt: freshness.observedAt,
    ageMs: freshness.ageMs,
  };
  const symbol = String(opportunity.inputToken || '').toUpperCase();
  const requestedAddress = contractAddress(opportunity.inputTokenAddress);
  if (!requestedAddress) return { available: false, reason: 'TOKEN_CONTRACT_ADDRESS_MISSING' };
  const asset = liquiditySnapshot.assets.find((item) => String(item.symbol || '').toUpperCase() === symbol);
  if (!asset) return { available: false, reason: 'ASSET_NOT_IN_AAVE_RESERVES' };
  const reserveAddress = contractAddress(asset.address || asset.asset);
  if (!reserveAddress || reserveAddress !== requestedAddress) return { available: false, reason: 'AAVE_ASSET_ADDRESS_MISMATCH', asset };
  if (asset.flashLoanEnabled !== true || asset.eligible !== true || asset.meetsApplicationMinimum !== true) return { available: false, reason: 'AAVE_FLASH_LOAN_NOT_ELIGIBLE', asset };
  try {
    const decimals = Number(asset.decimals);
    const amount = parseUnits(opportunity.inputAmount, decimals);
    const available = parseUnits(asset.availableLiquidity, decimals);
    if (amount <= 0n || amount > available) return { available: false, reason: 'AAVE_LIQUIDITY_TOO_LOW', asset };
    return { available: true, reason: 'AAVE_FLASH_LIQUIDITY_CONFIRMED', asset, capacityObservedAt: freshness.observedAt, capacityAgeMs: freshness.ageMs, assetAddress: reserveAddress };
  } catch {
    return { available: false, reason: 'AAVE_CAPACITY_DATA_INVALID', asset };
  }
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function assetMatchesOpportunity(asset, opportunity) {
  if (String(asset?.symbol || '').toUpperCase() !== String(opportunity?.inputToken || '').toUpperCase()) return false;
  const requestedAddress = contractAddress(opportunity?.inputTokenAddress);
  const providerAddress = contractAddress(asset?.address || asset?.asset);
  return Boolean(requestedAddress && providerAddress && requestedAddress === providerAddress);
}

function verifiedProviderFeeRate(asset) {
  const source = String(asset?.source || '').toUpperCase();
  const borrowType = String(asset?.borrowType || '').toUpperCase();
  const feeModel = String(asset?.feeModel || '').toUpperCase();

  if (source === 'MORPHO_BLUE' && borrowType === 'FLASH_LOAN' && feeModel === 'ZERO_FEE') {
    return { rate: 0, feeModel, source };
  }
  if (source === 'SPARK_LEND' && borrowType === 'FLASH_LOAN' &&
      asset.flashLoanEnabled === true && asset.eligible === true &&
      asset.meetsApplicationMinimum === true && asset.isActive !== false &&
      asset.isPaused !== true && asset.isFrozen !== true) {
    const bps = finiteNumber(asset.feeBps);
    if (bps !== null && bps >= 0 && bps <= 10_000) return { rate: bps / 10_000, feeModel: 'SPARK_LEND_POOL_PREMIUM', source };
  }
  if (source === 'CURVE_CRVUSD_FLASH' && borrowType === 'ERC3156_FLASH_LOAN' && feeModel === 'ERC3156_FEE') {
    const percent = finiteNumber(asset.feePercent);
    if (percent !== null && percent >= 0 && percent <= 100) return { rate: percent / 100, feeModel, source };
  }
  if (source === 'AAVE_GHO_FLASHMINTER' && borrowType === 'ERC3156_FLASH_MINT' && feeModel === 'GHO_FLASHMINT_FEE') {
    const percent = finiteNumber(asset.feePercent);
    if (percent !== null && percent >= 0 && percent <= 100) return { rate: percent / 100, feeModel, source };
  }
  if (source === 'UNISWAP_V3_FLASH' && borrowType === 'AMM_FLASH_SWAP' && feeModel === 'POOL_FLASH_FEE') {
    const poolFee = finiteNumber(asset.poolFee);
    let activeLiquidity = 0n;
    try { activeLiquidity = BigInt(asset.activeLiquidity ?? 0); } catch { return null; }
    if (poolFee !== null && Number.isInteger(poolFee) && poolFee >= 0 && poolFee <= 1_000_000 && activeLiquidity > 0n) {
      return { rate: poolFee / 1_000_000, feeModel, source };
    }
  }
  // DODO V2 needs a same-pool execution fee preview; Balancer exposes only a vault-balance upper bound.
  // Neither is promoted to confirmed loan capacity until exact fee/capacity semantics are returned.
  return null;
}

function providerEconomics(opportunity, feeRate) {
  const baseNetUsd = finiteNumber(opportunity?.netProfitUsd);
  const baseNetPercent = finiteNumber(opportunity?.netProfitPercent);
  if (baseNetUsd === null || baseNetPercent === null || !Number.isFinite(feeRate) || feeRate < 0) return null;

  const inputAmount = finiteNumber(opportunity?.inputAmount);
  if (inputAmount === null || inputAmount <= 0) return null;

  const baselineFeeUsdValue = finiteNumber(opportunity?.flashLoanFeeUsd);
  const baselineFeeUsd = baselineFeeUsdValue ?? 0;
  const baselineFeeAmount = finiteNumber(opportunity?.flashLoanFee);
  let tokenPriceUsd = null;
  if (baselineFeeAmount !== null && baselineFeeAmount > 0 && baselineFeeUsd > 0) {
    tokenPriceUsd = baselineFeeUsd / baselineFeeAmount;
  } else {
    const grossToken = finiteNumber(opportunity?.grossProfit);
    const grossUsd = finiteNumber(opportunity?.grossProfitUsd);
    if (grossToken !== null && grossToken > 0 && grossUsd !== null && grossUsd > 0) tokenPriceUsd = grossUsd / grossToken;
  }

  if (feeRate > 0 && !(tokenPriceUsd > 0 && Number.isFinite(tokenPriceUsd))) return null;
  const inputNotionalUsd = tokenPriceUsd > 0 ? inputAmount * tokenPriceUsd : null;
  const providerFeeUsd = inputNotionalUsd === null ? 0 : inputNotionalUsd * feeRate;
  const adjustedNetUsd = baseNetUsd - (providerFeeUsd - baselineFeeUsd);
  const adjustedNetPercent = inputNotionalUsd && inputNotionalUsd > 0
    ? (adjustedNetUsd / inputNotionalUsd) * 100
    : baseNetPercent;

  if (!Number.isFinite(adjustedNetUsd) || !Number.isFinite(adjustedNetPercent)) return null;
  return {
    adjustedNetProfitUsd: adjustedNetUsd,
    adjustedNetProfitPercent: adjustedNetPercent,
    providerFeeUsd,
    providerFeeRate: feeRate,
    baselineAaveFeeUsd: baselineFeeUsd,
    providerFeeModel: null,
  };
}

function capacityForAsset(opportunity, asset) {
  if (!assetMatchesOpportunity(asset, opportunity)) return { available: false, reason: 'ASSET_MISMATCH' };
  try {
    const decimals = Number(asset.decimals);
    const amount = parseUnits(opportunity.inputAmount, decimals);
    const available = parseUnits(asset.availableLiquidity, decimals);
    if (amount <= 0n || amount > available) return { available: false, reason: 'LIQUIDITY_TOO_LOW', asset };
    return { available: true, reason: 'PROVIDER_LIQUIDITY_CONFIRMED', asset };
  } catch {
    return { available: false, reason: 'PROVIDER_CAPACITY_DATA_INVALID', asset };
  }
}

function addProviderCandidate(candidates, opportunity, providerName, asset, feeInfo) {
  const capacity = capacityForAsset(opportunity, asset);
  if (!capacity.available) return;
  const economics = providerEconomics(opportunity, feeInfo.rate);
  if (!economics || economics.adjustedNetProfitUsd < 5 || economics.adjustedNetProfitPercent < 0) return;
  candidates.push({
    available: true,
    reason: 'PROVIDER_CAPACITY_AND_FEE_CONFIRMED',
    provider: providerName,
    asset,
    ...economics,
    providerFeeModel: feeInfo.feeModel,
    capacitySource: feeInfo.source,
  });
}

export function hasSupportedFlashCapacity(opportunity, snapshot, options = {}) {
  const candidates = [];
  const aave = hasAaveFlashCapacity(opportunity, snapshot?.aave, options);
  const providersFreshness = inspectSnapshotFreshness(snapshot?.providers, 'checkedAt', options);
  if (aave.available) {
    const baseNetUsd = finiteNumber(opportunity?.netProfitUsd);
    const baseNetPercent = finiteNumber(opportunity?.netProfitPercent);
    if (baseNetUsd !== null && baseNetPercent !== null && baseNetUsd >= 5 && baseNetPercent >= 0) {
      candidates.push({
        ...aave,
        provider: 'Aave V3',
        adjustedNetProfitUsd: baseNetUsd,
        adjustedNetProfitPercent: baseNetPercent,
        providerFeeUsd: finiteNumber(opportunity?.flashLoanFeeUsd) ?? 0,
        providerFeeModel: 'AAVE_V3_POOL_PREMIUM_ALREADY_INCLUDED',
        capacitySource: 'AAVE_V3_RESERVE',
      });
    }
  }

  const providers = providersFreshness.fresh && Array.isArray(snapshot?.providers?.providers) ? snapshot.providers.providers : [];
  for (const provider of providers) {
    if (!provider || ['READ_ERROR', 'NOT_DEPLOYED_ON_CHAIN', 'NO_LIQUIDITY'].includes(String(provider.status || '').toUpperCase())) continue;
    const providerName = String(provider.protocol || provider.name || 'Unknown provider');
    for (const asset of Array.isArray(provider.assets) ? provider.assets : []) {
      const feeInfo = verifiedProviderFeeRate(asset);
      if (!feeInfo || !assetMatchesOpportunity(asset, opportunity)) continue;
      const name = feeInfo.source === 'MORPHO_BLUE' ? 'Morpho Blue'
        : feeInfo.source === 'SPARK_LEND' ? 'SparkLend'
          : feeInfo.source === 'CURVE_CRVUSD_FLASH' ? 'Curve crvUSD FlashLender'
            : feeInfo.source === 'AAVE_GHO_FLASHMINTER' ? 'Aave GHO FlashMinter'
              : providerName;
      addProviderCandidate(candidates, opportunity, name, asset, feeInfo);
    }
  }

  if (!candidates.length) {
    const staleReasons = new Set(['AAVE_CAPACITY_SNAPSHOT_STALE', 'AAVE_CAPACITY_TIMESTAMP_MISSING', 'AAVE_CAPACITY_TIMESTAMP_INVALID']);
    if (staleReasons.has(aave.reason) || providersFreshness.reason === 'SNAPSHOT_STALE' || providersFreshness.reason === 'SNAPSHOT_TIMESTAMP_MISSING' || providersFreshness.reason === 'SNAPSHOT_TIMESTAMP_IN_FUTURE') {
      return {
        available: false,
        reason: 'CAPACITY_SNAPSHOT_STALE_OR_UNVERIFIABLE',
        aaveReason: aave.reason,
        providerReason: providersFreshness.reason,
        providerAgeMs: providersFreshness.ageMs,
      };
    }
    return {
      available: false,
      reason: aave.reason === 'AAVE_CAPACITY_SNAPSHOT_MISSING' && !snapshot?.providers
        ? 'ALL_PROVIDER_CAPACITY_SNAPSHOTS_MISSING'
        : 'NO_SUPPORTED_PROFITABLE_FLASH_CAPACITY',
      aaveReason: aave.reason,
      providerReason: providersFreshness.reason,
    };
  }
  candidates.sort((left, right) => right.adjustedNetProfitUsd - left.adjustedNetProfitUsd);
  return candidates[0];
}

export function makeOpportunityKey(chain, opportunity) {
  return [
    String(chain || '').toLowerCase(),
    String(opportunity?.inputToken || '').toUpperCase(),
    String(opportunity?.outputToken || '').toUpperCase(),
    String(opportunity?.inputAmount || ''),
    String(opportunity?.buy?.pool || '').toLowerCase(),
    String(opportunity?.sell?.pool || '').toLowerCase(),
  ].join('|');
}

// No transaction-signing or broadcasting path exists in this build.
export function liveExecutionGate() {
  return { enabled: false, reason: 'NO_VERIFIED_DEPLOYED_EXECUTOR_OR_APPROVED_SIGNER' };
}
