import { Actor, ActorError } from "base44:runtime/actors";

const STORAGE_KEY = "execution-reservations";
const ALLOWED_NAMESPACES = new Set(["signal", "scheduler", "public-signal"]);

export default class ExecutionGate extends Actor {
  static callable = ["claim", "complete", "release"];

  reservations = new Map();
  lockTail = Promise.resolve();

  async handleStart() {
    const saved = await this.storage.get(STORAGE_KEY);
    if (Array.isArray(saved)) this.reservations = new Map(saved);
    await this.pruneExpired();
  }

  requireService(identity) {
    if (identity?.type !== "service") {
      throw new ActorError(403, "Service identity required");
    }
  }

  async serial(work) {
    const previous = this.lockTail;
    let release;
    this.lockTail = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }

  validate(input, requireExpiry = false) {
    if (!input || typeof input !== "object") {
      throw new ActorError(400, "Invalid reservation payload");
    }
    const { namespace, key, expiresAt } = input;
    if (!ALLOWED_NAMESPACES.has(namespace)) {
      throw new ActorError(400, "Unsupported reservation namespace");
    }
    if (typeof key !== "string" || key.length < 1 || key.length > 256) {
      throw new ActorError(400, "Invalid idempotency key");
    }
    if (requireExpiry && (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + 31 * 24 * 60 * 60 * 1000)) {
      throw new ActorError(400, "Invalid reservation expiry");
    }
    return { namespace, key, expiresAt };
  }

  async pruneExpired() {
    const now = Date.now();
    let changed = false;
    for (const [composite, record] of this.reservations.entries()) {
      if (!record || record.expiresAt <= now) {
        this.reservations.delete(composite);
        changed = true;
      }
    }
    if (changed) await this.persist();
  }

  async persist() {
    await this.storage.put(STORAGE_KEY, [...this.reservations.entries()]);
  }

  async claim(input, { identity }) {
    this.requireService(identity);
    const { namespace, key, expiresAt } = this.validate(input, true);
    return this.serial(async () => {
      await this.pruneExpired();
      const composite = `${namespace}:${key}`;
      const existing = this.reservations.get(composite);
      if (existing) {
        return { claimed: false, state: existing.state, result: existing.result ?? null };
      }

      this.reservations.set(composite, {
        namespace,
        key,
        state: "reserved",
        createdAt: Date.now(),
        expiresAt,
      });
      await this.persist();
      return { claimed: true, state: "reserved" };
    });
  }

  async complete(input, { identity }) {
    this.requireService(identity);
    const { namespace, key } = this.validate(input);
    return this.serial(async () => {
      const composite = `${namespace}:${key}`;
      const existing = this.reservations.get(composite);
      if (!existing || existing.expiresAt <= Date.now()) {
        throw new ActorError(409, "Reservation does not exist or has expired");
      }
      const result = input.result && typeof input.result === "object" ? input.result : null;
      this.reservations.set(composite, {
        ...existing,
        state: "complete",
        result,
        completedAt: Date.now(),
      });
      await this.persist();
      return { completed: true };
    });
  }

  async release(input, { identity }) {
    this.requireService(identity);
    const { namespace, key } = this.validate(input);
    return this.serial(async () => {
      const composite = `${namespace}:${key}`;
      const existing = this.reservations.get(composite);
      if (!existing || existing.state !== "reserved") return { released: false };
      this.reservations.delete(composite);
      await this.persist();
      return { released: true };
    });
  }
}