export function parseUnits(value, decimals) {
  const text = String(value ?? '').trim();
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw new RangeError('Token decimals must be an integer from 0 to 36');
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new TypeError('Amount must be a non-negative decimal string');
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > decimals) throw new RangeError('Amount has too many decimal places');
  return BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

export function evaluateNetOpportunity(opportunity, minNetProfitUsd = 0.5, minNetProfitPercent = 0.1) {
  if (!opportunity || opportunity.positiveNet !== true) return { eligible: false, reason: 'NET_NOT_POSITIVE' };
  if (opportunity.profitability !== 'ESTIMATED_NET_PROFIT') return { eligible: false, reason: 'NET_NOT_EVALUABLE' };
  const netUsd = Number(opportunity.netProfitUsd);
  const netPercent = Number(opportunity.netProfitPercent);
  if (!Number.isFinite(netUsd) || !Number.isFinite(netPercent)) return { eligible: false, reason: 'NET_FIELDS_MISSING' };
  if (netUsd < minNetProfitUsd) return { eligible: false, reason: 'BELOW_MIN_NET_USD', netUsd, netPercent };
  if (netPercent < minNetProfitPercent) return { eligible: false, reason: 'BELOW_MIN_NET_PERCENT', netUsd, netPercent };
  if (opportunity.notEvaluableReason) return { eligible: false, reason: 'COST_MODEL_INCOMPLETE' };
  return { eligible: true, reason: 'ESTIMATED_NET_PROFIT', netUsd, netPercent };
}

export function hasAaveFlashCapacity(opportunity, liquiditySnapshot) {
  if (!opportunity || !liquiditySnapshot || !Array.isArray(liquiditySnapshot.assets)) return { available: false, reason: 'AAVE_CAPACITY_SNAPSHOT_MISSING' };
  const symbol = String(opportunity.inputToken || '').toUpperCase();
  const asset = liquiditySnapshot.assets.find((item) => String(item.symbol || '').toUpperCase() === symbol);
  if (!asset) return { available: false, reason: 'ASSET_NOT_IN_AAVE_RESERVES' };
  if (asset.flashLoanEnabled !== true || asset.eligible !== true || asset.meetsApplicationMinimum !== true) return { available: false, reason: 'AAVE_FLASH_LOAN_NOT_ELIGIBLE', asset };
  try {
    const decimals = Number(asset.decimals);
    const amount = parseUnits(opportunity.inputAmount, decimals);
    const available = parseUnits(asset.availableLiquidity, decimals);
    if (amount <= 0n || amount > available) return { available: false, reason: 'AAVE_LIQUIDITY_TOO_LOW', asset };
    return { available: true, reason: 'AAVE_FLASH_LIQUIDITY_CONFIRMED', asset };
  } catch {
    return { available: false, reason: 'AAVE_CAPACITY_DATA_INVALID', asset };
  }
}

export function hasSupportedFlashCapacity(opportunity, snapshot) {
  const aave = hasAaveFlashCapacity(opportunity, snapshot?.aave);
  if (aave.available) return { ...aave, provider: 'Aave V3' };
  const providers = Array.isArray(snapshot?.providers?.providers) ? snapshot.providers.providers : [];
  const symbol = String(opportunity?.inputToken || '').toUpperCase();
  const supported = [
    { source: 'MORPHO_BLUE', borrowType: 'FLASH_LOAN', feeModel: 'ZERO_FEE', label: 'Morpho Blue', reason: 'MORPHO_BLUE_FLASH_LIQUIDITY_CONFIRMED' },
    { source: 'CURVE_CRVUSD_FLASH', borrowType: 'ERC3156_FLASH_LOAN', feeModel: 'ERC3156_FEE', label: 'Curve crvUSD FlashLender', reason: 'CURVE_ERC3156_FLASH_LIQUIDITY_CONFIRMED' },
    { source: 'AAVE_GHO_FLASHMINTER', borrowType: 'ERC3156_FLASH_MINT', feeModel: 'GHO_FLASHMINT_FEE', label: 'Aave GHO FlashMinter', reason: 'GHO_FLASHMINT_CAPACITY_CONFIRMED' },
  ];
  for (const provider of providers) {
    for (const asset of Array.isArray(provider.assets) ? provider.assets : []) {
      if (String(asset.symbol || '').toUpperCase() !== symbol) continue;
      const match = supported.find((item) =>
        asset.source === item.source && asset.borrowType === item.borrowType && asset.feeModel === item.feeModel);
      if (!match) continue;
      try {
        const decimals = Number(asset.decimals);
        const amount = parseUnits(opportunity.inputAmount, decimals);
        const availableText = asset.availableLiquidity ?? asset.maxLoanAmount;
        const available = parseUnits(availableText, decimals);
        if (amount > 0n && amount <= available) {
          return { available: true, reason: match.reason, provider: match.label, asset };
        }
      } catch {
        // Malformed provider rows cannot authorize a capacity alert.
      }
    }
  }
  return { available: false, reason: aave.reason || 'NO_SUPPORTED_FLASH_LIQUIDITY' };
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
