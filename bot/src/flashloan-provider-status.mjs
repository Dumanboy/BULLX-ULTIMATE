import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getProviderCatalog } = require('../../flashloan/src/provider-catalog.js');

export function flashloanProviderStatus() {
  return getProviderCatalog().map((provider) => ({
    ...provider,
    liveExecutionEnabled: false,
    mode: provider.mode || (provider.executorSource === 'NOT_SUPPORTED' ? 'UNSUPPORTED' : 'READ_ONLY_OR_SOURCE_ONLY'),
  }));
}
