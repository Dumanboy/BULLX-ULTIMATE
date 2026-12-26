export function buildWorkerApiHeaders({
  internalServiceToken = '',
  accessCode = '',
  deviceId = '',
} = {}) {
  const headers = { accept: 'application/json', 'content-type': 'application/json' };
  const token = String(internalServiceToken || '');
  const license = String(accessCode || '');
  const device = String(deviceId || '');

  // The BULLX Worker uses this dedicated header for the scoped service token.
  // A Bearer Authorization header is not equivalent and falls back to license validation.
  if (token) headers['x-bullx-internal-service-token'] = token;
  if (license) headers['x-bullx-access-code'] = license;
  if (device) headers['x-bullx-device-id'] = device;
  return headers;
}
