import { mkdir, readFile, writeFile, appendFile, stat, chmod, rename, unlink } from 'node:fs/promises';
import path from 'node:path';

const MAX_SAMPLES = 5000;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

function pickVenue(venue) {
  if (!venue || typeof venue !== 'object') return null;
  return {
    dex: String(venue.dex || venue.protocol || venue.venue || '').slice(0, 80),
    pool: String(venue.pool || '').slice(0, 100),
    feeTier: venue.feeTier ?? venue.feeTierBps ?? venue.fee ?? null,
  };
}

function safeOpportunity(opportunity) {
  return {
    pair: String(opportunity?.pair || '').slice(0, 40),
    inputToken: String(opportunity?.inputToken || '').slice(0, 24),
    outputToken: String(opportunity?.outputToken || '').slice(0, 24),
    inputAmount: String(opportunity?.inputAmount || '').slice(0, 80),
    positiveNet: opportunity?.positiveNet === true,
    profitability: String(opportunity?.profitability || '').slice(0, 64),
    netProfitUsd: String(opportunity?.netProfitUsd ?? '').slice(0, 48),
    netProfitPercent: String(opportunity?.netProfitPercent ?? '').slice(0, 48),
    notEvaluableReason: String(opportunity?.notEvaluableReason || '').slice(0, 120),
    buy: pickVenue(opportunity?.buy),
    sell: pickVenue(opportunity?.sell),
  };
}

let appendQueue = Promise.resolve();

async function appendAndCompact(directory, record) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const safe = {
    capturedAt: new Date().toISOString(),
    chain: String(record.chain || '').slice(0, 24),
    pair: String(record.pair || '').slice(0, 40),
    taskAmount: String(record.taskAmount || '').slice(0, 80),
    opportunities: (Array.isArray(record.opportunities) ? record.opportunities : []).slice(0, 80).map(safeOpportunity),
  };
  const file = path.join(directory, 'quote-history.jsonl');
  await appendFile(file, JSON.stringify(safe) + '\n', { encoding: 'utf8', mode: 0o600 });
  await chmod(file, 0o600);
  const info = await stat(file);
  if (info.size > MAX_FILE_BYTES) {
    const records = await readScanSamples(directory, MAX_SAMPLES);
    const temporaryFile = file + '.' + process.pid + '.tmp';
    try {
      await writeFile(temporaryFile, records.map((entry) => JSON.stringify(entry)).join('\n') + (records.length ? '\n' : ''), { encoding: 'utf8', mode: 0o600 });
      await chmod(temporaryFile, 0o600);
      await rename(temporaryFile, file);
    } catch (error) {
      await unlink(temporaryFile).catch(() => undefined);
      throw error;
    }
  }
  return safe;
}

export function appendScanSample(directory, record) {
  const operation = appendQueue.catch(() => undefined).then(() => appendAndCompact(directory, record));
  appendQueue = operation.catch(() => undefined);
  return operation;
}

export async function readScanSamples(directory, limit = MAX_SAMPLES) {
  const file = path.join(directory, 'quote-history.jsonl');
  try {
    const data = await readFile(file, 'utf8');
    return data.split(/\r?\n/).filter(Boolean).slice(-Math.max(1, limit)).flatMap((line) => {
      try {
        const value = JSON.parse(line);
        return value && Array.isArray(value.opportunities) ? [value] : [];
      } catch {
        return [];
      }
    });
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}
