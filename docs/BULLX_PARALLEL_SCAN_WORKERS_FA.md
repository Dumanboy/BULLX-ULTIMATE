# BULLX Parallel Scan Worker Pool — v1.23.0

## What runs in parallel

The Cloud Monitor no longer uses the old single-task sequential loop. It leases unique chain/token/direction/amount tasks from a round-robin queue and executes them concurrently. Multiple tasks on the same EVM chain may run in parallel; the picker prevents the same task from being leased twice. Flash-liquidity/provider snapshots are refreshed once per chain per refresh window and concurrent refreshes share one in-flight request.

## Worker sizing

- Initial target: BOT_SCAN_WORKERS, or max(24, available CPU parallelism × BOT_SCAN_WORKERS_PER_CPU).
- Default BOT_SCAN_WORKERS_PER_CPU: 12.
- Backpressure recovery floor: BOT_SCAN_WORKERS_MIN (default 1).
- Maximum available worker slots: the number of unique configured scan tasks (there is no arbitrary global 8-worker cap).
- If more tasks are configured, the pool can scale up one worker after each BOT_SCAN_SCALE_UP_AFTER stable successful scans (default 20).
- Default per-worker pause: BOT_SCAN_INTERVAL_MS=750 ms, with a minimum 250 ms.
- The pool reports configuredWorkers, activeWorkerLimit, maxAvailableWorkers, activeWorkers, completedTasks, failedTasks, providerThrottleEvents and cooldownRemainingMs through the authenticated status and health summary.

## Adaptive backpressure

HTTP 429/503 or recognizable provider rate-limit errors reduce the active worker limit and apply a cooldown based on Retry-After (or BOT_SCAN_BACKOFF_MS, default 2 seconds). A burst of concurrent failures is treated as one backpressure wave: only the first failure in a cooldown window halves the pool, while subsequent failures extend the cooldown without cascading the worker count to one. When scans succeed consistently, workers are restored one at a time. This allows many workers without permanently pinning the process to a low fixed limit.

Cloudflare's per-installation scan token bucket now allows a burst of 32 scans and then refills at 4 scans/second. It replaces the prior fixed 15-second delay. That ingress budget protects public RPCs and the shared Worker while enabling parallel bursts; provider-specific throttling may lower the active pool further.

## Important boundaries

A worker slot is an asynchronous scan task, not a separate Railway server or CPU core. The practical maximum is the number of configured tasks, process memory/CPU, Cloudflare execution capacity, and upstream RPC quotas. Creating infinitely many workers would exhaust resources and reduce throughput. Additional Railway replicas require additional capacity/cost and a distributed task lease so replicas do not duplicate the same tasks; this release does not create paid replicas automatically.

All scans remain read-only. Candidate processing still requires a complete cost model, positive estimated net profit and capacity checks. Live execution remains disabled.


## Public RPC provider resilience

Cloudflare's read-only EVM scanner uses a rotating primary pool across PublicNode, 1RPC, dRPC, chain-operated public RPC endpoints, and SolidRPC's keyless endpoints for all six configured EVM networks. RPCFree's keyless Ethereum, Base, Polygon and Arbitrum endpoints are configured as lower-priority failover only. Providers that return rate-limit or temporary-unavailability responses are cooled down before reuse. These public endpoints are best-effort shared infrastructure; they do not provide unlimited throughput or an SLA.
