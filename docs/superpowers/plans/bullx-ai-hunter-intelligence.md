# BULLX AI Hunter Intelligence — Implementation Plan

## Phase 1 — Evidence and TDD
- Inspect Base44 Hunter, HuntSignal schema, Railway scanner, current AI fallback and all existing release gates.
- Add unit tests for deterministic score, capacity/strategy hard gates, allowlisted signal projection, OpenAI Responses request shape and provider priority.
- Verify that test fixtures include adversarial privateKey and intent_json values and prove they are excluded.

## Phase 2 — Base44 console
- Add deterministic evidence-quality scoring when HuntSignal records are created.
- Persist score, tier and reason list in HuntSignal.
- Add a feed badge clearly labelled as a data-quality score.
- Add an admin-only, on-demand Base44 AI analysis function using the Base44 AI gateway and a strict output schema.
- Render model verdict, risks, missing fields and next checks without changing execution state.

## Phase 3 — Persistent cloud scanner
- Add a deterministic evidence score after the existing strategy and capacity checks.
- Attach the score and factors to the sanitized opportunity event.
- Add OpenAI Responses API adapter using server-side OPENAI_API_KEY, strict JSON Schema and store=false.
- Keep provider order OpenAI → NVIDIA NIM → BULLX AI.
- Run the AI analyst only for candidates above BOT_AI_MIN_SCORE; never use its output as a trade gate.
- Update version/docs to 1.12.0.

## Phase 4 — Verification and release
- Run Base44 tests, lint and production build.
- Run npm run test:bot and verify the GitHub Actions Cloud Monitor workflow.
- Review changed source and test results, then merge into the Railway-tracked branch.
- Verify Railway deployment and /health after release.
- Keep live signing and broadcasting disabled.
- Request the user to enter OPENAI_API_KEY directly in Railway Secrets; never transfer it through chat or source control.
