# Changelog

All notable changes to BriefReady are documented here for Round 2 and Round 3 judging verification.

## [Unreleased]
### Added — 2026-12-07 (Phase A: 3-Layer Verification Pipeline)
- Implemented `src/lib/pipeline/hygiene.ts` enforcing `MAX_INPUT_CHARS` (10,000), empty-input checks, `U+E0000`–`U+E007F` Unicode tag stripping on an isolated analysis copy, and `<client_request>` XML delimiter escaping/wrapping (OWASP LLM01).
- Implemented `src/lib/pipeline/smell-scanner.ts` deterministic ISO/IEC/IEEE 29148 regex scanner with `[start, end]` offsets across vague adjectives/adverbs, comparatives, loopholes, and totality terms.
- Implemented `src/lib/pipeline/schema.ts` Zod v4 contracts for the 8 canonical domains, `source_quote`-first extraction candidates, 4–7 P1/P2 questions, and Gemini-compatible JSON schema generation.
- Implemented `src/lib/pipeline/llm-client.ts` with Google Gemini (`gemini-2.5-flash`, `temperature: 0`), automatic Groq (`llama-3.3-70b-versatile`) failover, and deterministic offline fallback.
- Implemented `src/lib/pipeline/span-verifier.ts` with exact-first and normalized-exact substring verification, bounded `>= 0.90` fuzzy matching (`needs_human_check: true`), hard downgrade of unverified quotes to `Missing` / `To be confirmed`, and deterministic `editable_brief` + `deliverables_checklist` assembly.
- Implemented `src/lib/pipeline/rate-limit.ts` and `src/app/api/analyze/route.ts` executing the strict 3-layer pipeline with per-IP rate limiting.
- Added `tests/verifier.test.ts` (`npm test`) covering span verification, quote downgrades, ISO 29148 smell scanning, Unicode/delimiter hygiene, LLM failover, and rate limiting.

### Added — Initial Setup
- Initialized project repository, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, and `docs/PROGRESS.md`.
- Configured 100% free-tier environment template (`.env.example`) supporting Gemini Free Tier, Groq Free Tier fallback, and Supabase Free Tier.

### Changed
- Standardized UI design system to a strictly flat, zero-gradient editorial palette meeting WCAG 2.2 AA contrast.