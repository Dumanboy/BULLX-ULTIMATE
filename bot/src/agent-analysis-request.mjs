import { timingSafeEqual } from 'node:crypto';

const MAX_PAYLOAD_BYTES = 24 * 1024;
const SECRET_FIELD = /(?:private.?key|secret|password|mnemonic|seed.?phrase|authorization|access.?token|api.?key|internal.?service.?token)/i;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function safeJsonValue(value, depth = 0) {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value.slice(0, 1_000);
  if (depth >= 5) return undefined;
  if (Array.isArray(value)) {
    return value.slice(0, 40).map((item) => safeJsonValue(item, depth + 1)).filter((item) => item !== undefined);
  }
  if (!isPlainObject(value)) return undefined;
  const output = {};
  for (const [key, item] of Object.entries(value).slice(0, 60)) {
    if (SECRET_FIELD.test(key)) continue;
    const safe = safeJsonValue(item, depth + 1);
    if (safe !== undefined) output[key.slice(0, 80)] = safe;
  }
  return output;
}

function equalSecret(supplied, expected) {
  const left = Buffer.from(String(supplied || ''), 'utf8');
  const right = Buffer.from(String(expected || ''), 'utf8');
  if (!right.length || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function validSymbol(value) {
  return typeof value === 'string' && /^[A-Z0-9][A-Z0-9._-]{0,19}$/.test(value);
}

function validAmount(value) {
  const raw = String(value ?? '');
  if (!/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(raw)) return false;
  return /[1-9]/.test(raw);
}

export function authorizeAndParseAgentAnalysis({ suppliedToken, expectedToken, payload } = {}) {
  if (!equalSecret(suppliedToken, expectedToken)) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  if (!isPlainObject(payload)) return { ok: false, status: 400, error: 'Invalid analysis request' };
  let encoded;
  try { encoded = JSON.stringify(payload); }
  catch { return { ok: false, status: 400, error: 'Invalid analysis request' }; }
  if (Buffer.byteLength(encoded || '', 'utf8') > MAX_PAYLOAD_BYTES) {
    return { ok: false, status: 413, error: 'Analysis request is too large' };
  }

  const task = payload.task;
  const opportunity = payload.opportunity;
  if (!isPlainObject(task) || !isPlainObject(opportunity)) {
    return { ok: false, status: 400, error: 'A task and opportunity are required' };
  }

  const chain = String(task.chain ?? '').trim().toLowerCase();
  const tokenIn = String(task.tokenIn ?? '').trim().toUpperCase();
  const tokenOut = String(task.tokenOut ?? '').trim().toUpperCase();
  const amount = String(task.amount ?? '').trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,29}$/.test(chain)
      || !validSymbol(tokenIn)
      || !validSymbol(tokenOut)
      || tokenIn === tokenOut
      || !validAmount(amount)) {
    return { ok: false, status: 400, error: 'Invalid BULLX scan task' };
  }

  if (opportunity.positiveNet !== true || opportunity.profitability !== 'ESTIMATED_NET_PROFIT') {
    return { ok: false, status: 400, error: 'Only BULLX-qualified positive-net candidates can be analyzed' };
  }

  const safeTask = { chain, tokenIn, tokenOut, amount };
  const safeOpportunity = safeJsonValue(opportunity);
  if (!isPlainObject(safeOpportunity)) {
    return { ok: false, status: 400, error: 'Invalid opportunity evidence' };
  }
  const safeEvent = isPlainObject(payload.event) ? safeJsonValue(payload.event) : null;

  return {
    ok: true,
    value: {
      task: safeTask,
      opportunity: safeOpportunity,
      event: safeEvent,
      includeAi: payload.includeAi === true,
      source: 'AUTHENTICATED_BULLX_SCAN',
    },
  };
}
