import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getProviderCatalog } = require('../../flashloan/src/provider-catalog.js');

export function flashloanProviderStatus() {
  return getProviderCatalog().map((provider) => ({
    ...provider,
    liveExecutionEnabled: false,
  }));
}
