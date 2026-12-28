'use strict';

const ALLOWED_COMMANDS = new Set([
  'STATUS',
  'PAUSE_SCANNER',
  'RESUME_SCANNER',
  'SCAN_NEXT',
  'ANALYTICS',
  'LIST_STRATEGIES',
  'LIST_FLASH_PROVIDERS',
]);

const MAX_TASKS = 100;
const MAX_TASK_TEXT = 600;
const tasks = [];
const byId = new Map();
let sequence = 0;
let processing = false;

function cleanText(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_TASK_TEXT)
    : '';
}

function enqueueWorkerTask(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('task must be an object');
  }
  const command = String(input.command || '').trim().toUpperCase();
  if (!ALLOWED_COMMANDS.has(command)) {
    throw new TypeError('Unsupported worker command');
  }
  if (tasks.length >= MAX_TASKS) {
    const removable = tasks.findIndex((task) => ['done', 'failed'].includes(task.status));
    if (removable < 0) throw new Error('Worker queue is full');
    const [removed] = tasks.splice(removable, 1);
    byId.delete(removed.id);
  }
  const id = 'wrk_' + (++sequence).toString(36) + '_' + Date.now().toString(36);
  const task = Object.freeze({
    id,
    command,
    text: cleanText(input.text),
    status: 'queued',
    createdAt: new Date().toISOString(),
  });
  const mutable = { ...task };
  tasks.push(mutable);
  byId.set(id, mutable);
  return { ...mutable };
}

function getWorkerTask(id) {
  const task = byId.get(String(id || ''));
  return task ? { ...task } : null;
}

function listWorkerTasks(limit = 20) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  return tasks.slice(-safeLimit).reverse().map((task) => ({ ...task }));
}

async function processWorkerQueue(handlers) {
  if (processing) return;
  processing = true;
  try {
    while (tasks.some((task) => task.status === 'queued')) {
      const task = tasks.find((item) => item.status === 'queued');
      task.status = 'running';
      task.startedAt = new Date().toISOString();
      try {
        const handler = handlers[task.command];
        if (typeof handler !== 'function') throw new Error('Worker handler unavailable');
        task.result = await handler(task);
        task.status = 'done';
      } catch (error) {
        task.error = cleanText(String(error?.message || error));
        task.status = 'failed';
      }
      task.finishedAt = new Date().toISOString();
    }
  } finally {
    processing = false;
  }
}

function workerCapabilities() {
  return {
    service: 'BULLX Task Worker',
    mode: 'ALLOWLISTED_COMMAND_EXECUTION',
    commands: [...ALLOWED_COMMANDS],
    acceptsArbitraryShell: false,
    signsTransactions: false,
    broadcastsTransactions: false,
    requiresAuthenticatedControlToken: true,
  };
}

module.exports = {
  enqueueWorkerTask,
  getWorkerTask,
  listWorkerTasks,
  processWorkerQueue,
  workerCapabilities,
};
