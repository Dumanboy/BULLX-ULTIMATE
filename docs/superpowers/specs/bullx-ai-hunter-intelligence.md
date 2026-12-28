# BULLX AI Hunter Intelligence — Product Specification

## Goal
Upgrade the BULLX market hunter with deterministic opportunity-quality ranking and bounded AI risk explanations while preserving the existing market-data and execution guardrails.

## System boundaries
- Base44 remains the admin console, signal store, public claim control plane, and on-demand AI explainer.
- Railway remains the persistent market scanner and alert worker.
- The BULLX Worker API and verified lender snapshots remain the source of market quote and capacity facts.
- OpenAI Responses is the preferred optional analyst; NVIDIA NIM and BULLX Worker AI are fallbacks.
- Superpowers workflow: define acceptance criteria, add tests before implementation, validate each boundary, then stage release.

## Deterministic ranking
Score each qualifying candidate from 0 to 100 using explicit evidence only:
- Estimated net margin: 0–25 points.
- Exact supported lender-capacity evidence: 0 or 25 points.
- Supported strategy classification: 0 or 15 points.
- Distinct venues and pool evidence: 0–20 points.
- Input amount and token identity: 0 or 15 points.
- Complete positive-net and cost-model evidence: 0 or 15 points.

The score is an evidence-quality rank only. It is not a probability of profit, executable quote, simulation, fill, or permission to trade. Deterministic strategy, capacity and server risk guards remain authoritative.

## AI analysis contract
- OpenAI uses the Responses API and strict JSON Schema output.
- Provider order: OpenAI Responses → NVIDIA NIM → BULLX Worker AI.
- AI call is bounded and only made after deterministic strategy and capacity gates, and only for candidates at or above BOT_AI_MIN_SCORE.
- AI receives allowlisted market metadata; no private key, wallet credentials, activation code, raw intent JSON, signing material or arbitrary request headers.
- OpenAI requests set store=false.
- The model can explain risk, gaps and next checks; it cannot change the deterministic score, quote, capacity, eligibility or execution state.
- Base44 AI analysis is admin-only and on-demand. It is billed to the Base44 AI credit account and uses the server-side AI gateway.

## Non-goals / release locks
- No autonomous trade signing or broadcasting.
- No enabling Flashbots bundle submission.
- No private-mempool or websocket indexer claim unless a source and implementation are added and verified.
- No activation of triangular or new-pool discovery without the required multi-leg quotes, event indexer, honeypot controls and sell simulation.
- No automatic adjustment of risk limits from model output.
- No claim that quote-replay is realized P&L.

## Acceptance criteria
1. Scores are deterministic, bounded 0–100, and include reason codes.
2. Missing strategy or lender-capacity evidence cannot be promoted by AI.
3. No API key, wallet credential or intent JSON appears in provider payloads or logs.
4. OpenAI Responses strictly parses verdict, confidence, summary, risks and data gaps.
5. Provider failure falls back to NVIDIA NIM, then BULLX Worker AI.
6. Base44 AI explainer is admin-only and has no execution tools.
7. Test suite, lint and build pass before release.
8. Railway release remains monitor-only and execution gate remains false.
