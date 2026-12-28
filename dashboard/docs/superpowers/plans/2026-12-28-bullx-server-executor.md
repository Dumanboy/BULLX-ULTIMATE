# BULLX Server-Signed Executor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace BULLX's misleading browser-only execution switch and public signal endpoints with a server-authoritative, auditable, fail-closed execution foundation, then enable external scheduling and signed EVM execution only after its secrets, contracts, RPCs and signer dependencies are verified.

**Architecture:** Keep market discovery separate from execution. Add a server-owned control plane and append-only execution journal; secure every privileged route; use a Cloudflare Cron Worker only as a signed wake-up caller; keep quote validation, risk checks, signing and transaction accounting on the Base44 server. Ship Paper Mode first. Live mode remains blocked until required secrets and verified on-chain configuration exist.

**Tech Stack:** TanStack Start, React 19, Base44 entities and server routes, Cloudflare Workers, Web Crypto APIs, Zod, Node.js built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-28-bullx-server-executor-design.md`

## Global Constraints

- Preserve the current TanStack Start / React 19 architecture and project conventions.
- Never edit generated `src/routeTree.gen.ts`, managed `src/server.js`, `src/api/base44Client.js`, or Vite plugin order.
- Never expose private keys, seed phrases, RPC credentials or scheduler HMAC secrets to browser code, entities, responses, logs, APKs or chat.
- The initial EVM scope is Ethereum, Base, Arbitrum, BNB Chain and Polygon; Solana needs a separate signer/transaction adapter. TRON and TON are not in this app's current chain selector.
- Base44 Workflows are unavailable on this workspace plan; do not rely on the existing rejected `Hunt Tick` workflow.
- Public routes are untrusted ingress. Require an authenticated admin or a verified HMAC caller before any privileged read, write, tick, claim or execution.
- Default state is `kill_switch=true`, `live_armed=false`, and `mode="paper"`; a browser toggle is never authoritative.
- DexScreener discovery prices and the current fixed fee estimates are not executable quotes and must never authorize a real transaction.
- No transaction is signed or broadcast unless the exact route is allowlisted, the quote is fresh, the exact transaction simulation succeeds, and the deployed executor/provider contracts are verified.
- Use only dependencies already installed. No new signing package may be installed without the owner's explicit approval of the exact package.
- The current Base44 Secrets list is empty. Do not write server code that reads a secret until the owner has added the required named secret(s) in Dashboard → Secrets and confirmed that setup.
- A successful lint/build is not proof of on-chain readiness. Never describe Paper Mode or a queued signal as a completed transaction.

## Review Focus

- **Unauthenticated or non-admin callers:** cannot run a hunt tick, inspect signal contents, claim signals or modify execution control; test anonymous 401 and signed-in non-admin 403.
- **Duplicate and replayed scheduler requests:** the same request ID cannot start two runs, including concurrent retries; test duplicate, stale timestamp and racing request deliveries.
- **Stale or non-executable market data:** DexScreener-only prices, stale quotes, unsupported chain IDs, missing decimals or missing provider capacity must be rejected; test each missing/invalid input.
- **Risk-limit boundary conditions:** kill switch, notional caps, daily loss, trade count, gas, slippage and minimum net profit fail closed at and beyond their limits; test exact boundaries and non-finite numbers.
- **Partial or ambiguous transaction outcomes:** RPC timeout, nonce conflict, revert, pending receipt and missing balance delta must remain distinguishable; test that no uncertain result is marked successful or counted as realized profit.

---

### Task 1: Pure execution math and risk-policy core

**Files:**
- Create: `src/lib/execution-core.js`
- Create: `src/lib/execution-core.test.js`
- Modify: `package.json` (add a `test` script using Node's built-in test runner)
- Test: `src/lib/execution-core.test.js`

**Interfaces:**
- Produces `calculateNetPnl(input)`, `validateExecutionPolicy(policy)`, and `evaluateExecutionGuards(input)`.
- `calculateNetPnl` returns gross profit, each explicit cost component, total cost, net profit and net percentage.
- `evaluateExecutionGuards` returns `{ allowed, reasons, metrics }`; it never signs, calls an RPC or sends a transaction.

- [ ] **Step 1: Write failing tests** for positive/negative P&L, zero notional, missing/non-finite values, loan fee + gas + L1 + slippage + MEV buffer, stale quote, insufficient capacity, unsupported chain and kill switch.
- [ ] **Step 2: Run** `npm test`; expected: failures because the core module and script do not exist yet.
- [ ] **Step 3: Implement** the three pure functions with explicit units (USD, basis points, milliseconds), strict finite-number checks and fail-closed defaults.
- [ ] **Step 4: Run** `npm test`; expected: all new core tests pass.
- [ ] **Step 5: Run** `npm run lint`; expected: no lint errors from the new module/tests.

### Task 2: Server-owned controls and immutable execution journal

**Files:**
- Create: `base44/entities/ExecutionControl.jsonc`
- Create: `base44/entities/ExecutionRun.jsonc`
- Create: `src/lib/execution-control-core.js` (pure normalization and transition rules)
- Create: `src/lib/execution-control.server.js`
- Create: `src/lib/execution-fns.js`
- Create: `src/lib/execution-control.test.js`

**Interfaces:**
- `ExecutionControl` stores the single global control record: mode, kill switch, live arm, allowed chains, per-chain notional ceilings, daily loss ceiling, trade-count ceiling, gas ceiling, slippage ceiling and minimum net-profit threshold.
- `ExecutionRun` stores signal ID, chain, mode, idempotency key, decision, rejection reasons, timestamps, expected P&L, transaction hash, receipt state, actual gas and realized P&L. It stores no secrets.
- Server functions: `getExecutionStatus()` (admin only), `updateExecutionControl(data)` (admin only), and `listExecutionRuns(data)` (admin only).
- Server-side defaults are always kill switch ON, live arm OFF and Paper Mode.

- [ ] **Step 1: Test** pure policy normalization, invalid updates, forbidden state transitions and default-off behavior in `execution-control.test.js`.
- [ ] **Step 2: Run** `npm test`; expected: the new tests fail before implementation.
- [ ] **Step 3: Implement** `normalizeExecutionControl(input)` and `canTransitionExecutionState(from, to)` in `execution-control-core.js`; re-run the tests and expect them to pass.
- [ ] **Step 4: Create** both complete entity schemas with admin-only RLS for read/create/update/delete; the server uses service role only after checking the caller's admin role.
- [ ] **Step 5: Implement** `execution-control.server.js` and `execution-fns.js` with `getExecutionStatus()`, `updateExecutionControl(data)` and `listExecutionRuns(data)`. Do not allow clients to set transaction status, transaction hash or realized P&L.
- [ ] **Step 6: Run** `npm test` and `npm run lint`; expected: tests pass and lint is clean.

### Task 3: Lock down the currently public hunt endpoints

**Files:**
- Modify: `src/routes/api/public-routes/hunt/tick.js`
- Modify: `src/routes/api/public-routes/hunt/next.js`
- Reuse: `src/lib/auth-middleware.js`
- Create: `src/lib/admin-authorization.js`
- Create: `src/lib/hunt-route-auth.test.js`

**Interfaces:**
- `assertAdminUser(user)` returns the verified admin user or throws a 403 error.
- Both existing endpoints require a signed-in admin using `requireUserRoute` plus `assertAdminUser(context.user)`.
- The `next` endpoint must not return `intent_json` or private signal details to anonymous/non-admin callers.
- A signal claim must be idempotent and must not silently convert a signal to an executable transaction.

- [ ] **Step 1: Add failing tests** for `assertAdminUser` with anonymous, user-role and admin inputs.
- [ ] **Step 2: Run** `npm test`; expected: authorization tests fail before the helper exists.
- [ ] **Step 3: Implement** `assertAdminUser(user)` in `admin-authorization.js`; expected: anonymous/non-admin inputs throw 403 and admin returns the user.
- [ ] **Step 4: Add** `requireUserRoute` and role checks to both routes; middleware returns 401 for anonymous callers and the helper returns 403 for non-admin callers.
- [ ] **Step 5: Remove** the public `?claim=1` trust path. Keep signal delivery separate from execution state and return only the minimal response to an authorized admin.
- [ ] **Step 6: Run** `npm test`, `npm run lint` and `npm run build`; expected: security tests pass and the app builds.

### Task 4: Paper execution orchestration and audit trail

**Files:**
- Create: `src/lib/execution-service.server.js`
- Create: `src/lib/execution-service.test.js`
- Create: `base44/actors/ExecutionGate/entry.ts` (durable serialized idempotency gate)
- Modify: `src/lib/hunter.js`
- Reuse: `src/lib/execution-core.js`
- Reuse: `ExecutionControl` and `ExecutionRun` entities

**Interfaces:**
- `evaluateSignalForExecution({ base44, signalId, now })` loads the signal and server-owned control, re-evaluates all guards, and writes one audit record.
- `runPaperExecution({ base44, signalId })` can produce a simulated decision only; it cannot read wallet keys or broadcast.
- The executor consumes a fresh executable quote/provider-capacity object. A DexScreener opportunity alone is always rejected with reason `EXECUTABLE_QUOTE_REQUIRED`.
- Stable idempotency key is derived from signal identity + chain + approved route + source block/quote identity; retries reuse the same key.
- The durable `ExecutionGate` actor serializes claims and persists reservations in actor storage; it exposes only service-callable `claim`, `complete` and `release` methods and rejects non-service identities.

- [ ] **Step 1: Write tests** for missing signal, already-processed signal, stale quote, quote-only discovery feed, rejected risk policy, kill switch, duplicate delivery and successful Paper Mode audit.
- [ ] **Step 2: Run** `npm test`; expected: orchestration tests fail before implementation.
- [ ] **Step 3: Implement** the server-only evaluator and paper runner. Do not change any record to `submitted` or `confirmed` in Paper Mode.
- [ ] **Step 4: Implement** the `ExecutionGate` actor with a single fixed room ID and service-only callable methods; persist reservations before returning and expire them only after the configured retention window.
- [ ] **Step 5: Add** a per-signal idempotency claim through the actor before writing the journal; return the existing run for duplicates, never start a second run.
- [ ] **Step 6: Run** `npm test`, `npm run lint` and `npm run build`; expected: all tests pass and build succeeds.

### Task 5: Secret readiness and signed scheduler ingress (blocked on owner configuration)

**Files:**
- Create: `src/lib/scheduler-auth.server.js`
- Create: `src/lib/scheduler-auth.test.js`
- Create: `src/routes/api/public-routes/automation/hunt/tick.js`
- Create: `cloudflare/bullx-scheduler/worker.js`
- Create: `cloudflare/bullx-scheduler/wrangler.toml`
- Create: `docs/operations/bullx-scheduler-setup.md`

**Interfaces:**
- Required Base44 secret: `BULLX_SCHEDULER_HMAC_SECRET`.
- Cloudflare Worker environment requires the same secret plus `BULLX_BASE44_TICK_URL`; it stores no wallet key.
- The same `ExecutionGate` actor records scheduler request IDs under a separate `scheduler` namespace to reject replayed requests.
- The signed route accepts timestamp + unique request ID + HMAC-SHA256; it rejects invalid signatures, malformed headers, requests outside the allowed clock skew and replayed IDs.
- The signature covers the exact raw request body and canonical timestamp/request-ID fields.
- The scheduler can wake only the server-side Paper Mode evaluator; it cannot choose routers, tokens, trade size, arbitrary calldata or live-mode state.

- [ ] **Step 1: Owner gate —** verify `BULLX_SCHEDULER_HMAC_SECRET` appears in Base44 Dashboard → Secrets. If missing, stop this task and ask the owner to add it; do not write code that reads it yet.
- [ ] **Step 2: Write failing tests** for valid HMAC, bad signature, modified body, stale timestamp, malformed request ID and duplicate/replayed request ID.
- [ ] **Step 3: Implement** server-side HMAC verification with Web Crypto; after verification, reserve the request ID through `base44.asServiceRole.actors.ExecutionGate("global").claim({ namespace: "scheduler", key: requestId, expiresAt })`. The actor serializes claims and persists them, so concurrent duplicate requests cannot start a second run. Keep the route disabled if the actor reservation fails.
- [ ] **Step 4: Implement** the Cloudflare scheduled Worker using only the scheduler HMAC secret and the fixed Base44 endpoint; no wallet secret or transaction logic belongs in the Worker.
- [ ] **Step 5: Document** the Cron trigger, secret names and health-check steps. Do not deploy the Worker or publish the app without owner authorization.
- [ ] **Step 6: Run** `npm test`, `npm run lint` and `npm run build`; expected: scheduler authentication tests pass.

### Task 6: Honest readiness and finance/execution UI

**Files:**
- Modify: `src/routes/finance.jsx`
- Modify: `src/routes/bot.jsx`
- Modify: `src/components/console/ExecutionPanel.jsx`
- Modify: `src/components/console/ExecutionPlanDialog.jsx`
- Create: `src/components/console/ExecutionReadiness.jsx`
- Create: `src/components/console/ExecutionRunTable.jsx`
- Reuse: `getExecutionStatus`, `updateExecutionControl`, `listExecutionRuns`

**Interfaces:**
- Show each chain's state as `not_configured`, `paper_ready`, `blocked` or `live_ready` from server facts, not hard-coded labels.
- Remove any implication that the local-storage `armed` flag can authorize or execute trades.
- Finance shows actual configured/not-configured provider status, capacity freshness timestamp and explicit unknown state when no live quote source exists.
- Admin controls update server-owned policy. UI cannot set `live_ready` or bypass kill switch/guardrails.
- Show a chronological execution journal with decision/rejection, tx hash when present, receipt state, gas and realized P&L.

- [ ] **Step 1: Add UI tests or pure view-model tests** for empty status, missing secrets, missing contracts, Paper Mode and blocked/live-disabled states.
- [ ] **Step 2: Replace** local-storage execution activation with server-loaded status and explicit Paper Mode text.
- [ ] **Step 3: Update** Finance so Aave/EIP-3156/Morpho/Balancer capacities are marked live only when actually fetched and timestamped; never invent capacity or fees.
- [ ] **Step 4: Add** the journal and block/disabled explanations for incomplete configuration.
- [ ] **Step 5: Run** `npm run lint` and `npm run build`; expected: all routes compile and no UI claims live execution is enabled.

### Task 7: EVM signing adapter and transaction broadcast (release-blocked)

**Files:**
- Create only after dependency and configuration approval: `src/lib/signers/evm-signer.server.js`
- Create only after dependency and configuration approval: `src/lib/executors/evm-executor.server.js`
- Create: `docs/operations/evm-live-readiness.md`
- Test: chain-specific fork/simulation tests in an owner-approved test environment.

**Interfaces:**
- The signer is server-only and accepts only an allowlisted transaction request produced by the execution service; it never accepts arbitrary browser-supplied calldata.
- The executor validates chain ID, signer address, target contract bytecode hash, router/provider allowlists, exact calldata simulation, nonce lock, minimum profit and per-chain limits before signing.
- Broadcast uses only the configured chain RPC. Receipt reconciliation derives actual gas and realized token-balance delta.

- [ ] **Step 1: Owner gate —** verify these Base44 secrets are present: `BULLX_RPC_ETHEREUM_URL`, `BULLX_RPC_BASE_URL`, `BULLX_RPC_ARBITRUM_URL`, `BULLX_RPC_BNB_URL`, `BULLX_RPC_POLYGON_URL`, and the corresponding `BULLX_SIGNER_ETHEREUM_PRIVATE_KEY`, `BULLX_SIGNER_BASE_PRIVATE_KEY`, `BULLX_SIGNER_ARBITRUM_PRIVATE_KEY`, `BULLX_SIGNER_BNB_PRIVATE_KEY`, `BULLX_SIGNER_POLYGON_PRIVATE_KEY`. Never request private keys in chat.
- [ ] **Step 2: Owner gate —** obtain and verify each chain's deployed executor address, ABI and bytecode hash, approved routers and flash-loan providers.
- [ ] **Step 3: Dependency gate —** the project currently has no installed EVM signing package. Stop before implementing a signer until the owner explicitly approves the exact signing dependency.
- [ ] **Step 4: Implement** one chain adapter at a time, beginning with a test chain/fork. Keep all other chains disabled.
- [ ] **Step 5: Test** successful simulation, revert, stale quote, insufficient liquidity, wrong chain ID, fake provider, nonce race, duplicate request and kill switch.
- [ ] **Step 6: Keep live mode OFF** until a separate owner release approval after review of test evidence and configuration.

### Task 8: Final verification and checkpoint

**Files:**
- All files changed above.
- Create checkpoint: `BULLX secure server executor — Paper Mode release`

- [ ] **Step 1: Run** `npm test`; expected: all unit/security/policy tests pass.
- [ ] **Step 2: Run** `npm run lint`; expected: exit code 0.
- [ ] **Step 3: Run** `npm run build`; expected: exit code 0.
- [ ] **Step 4: Verify** unauthenticated calls to both legacy hunt endpoints return 401 and non-admin calls return 403.
- [ ] **Step 5: Verify** no secret value or private key appears in source, entity schemas, logs, browser bundles or API responses.
- [ ] **Step 6: Create** a Base44 checkpoint. Do not deploy or arm live trading as part of this checkpoint.