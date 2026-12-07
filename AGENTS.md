# AGENTS.md — BriefReady Development & Architecture Rules

## 1. Project Identity
- **Product:** BriefReady — Project Brief Review
- **Team:** Loosers (Solo Builder: Jeetu Kumar)
- **Core Mission:** Turn one pasted client message into an evidence-grounded, editable project brief without silent assumptions.
- **Golden Rule (Verify-Before-Write):** NEVER allow unverified LLM claims into the `Confirmed` state or the editable brief. Unresolved fields MUST default to `To be confirmed`.

## 2. Mandatory Context Files
Before writing code, read:
1. `docs/ARCHITECTURE.md` — 3-layer pipeline, 8 brief domains, and Supabase RLS schema.
2. `docs/DESIGN_SYSTEM.md` — Strict flat color palette, typography, and WCAG 2.2 AA rules.
3. `docs/PROGRESS.md` — Current build phase and active tasks.

After completing any feature or bugfix, you MUST update:
- `docs/PROGRESS.md` (check off completed items, log blockers).
- `docs/CHANGELOG.md` (add a dated entry under `[Unreleased]` for judge auditability).

## 3. Non-Negotiable Engineering Rules
- **3-Layer Pipeline Order:** Every `/api/analyze` call must execute in strict sequence:
  1. `hygiene.ts` (strip hidden Unicode tags `U+E0000–U+E007F`, enforce 10,000-char cap, wrap in untrusted delimiters).
  2. `smell-scanner.ts` (deterministic ISO/IEC/IEEE 29148 vague-term regex scan).
  3. `llm-client.ts` (strict JSON output at `temperature: 0`, Zod-validated).
  4. `span-verifier.ts` (mechanical exact-first substring verification; downgrade ungrounded quotes to `Missing` / `To be confirmed`).
- **Guest Mode First:** The core paste -> audit -> edit -> copy workflow MUST work with zero login and zero database writes. Supabase Auth + Postgres is strictly opt-in for saving brief history.
- **No Unapproved Dependencies:** Do not install heavy UI kits, animation libraries, or paid SDKs. Stick to Next.js, React, TypeScript, Tailwind CSS, Lucide Icons, Zod, and Supabase.

## 4. Anti-"Vibe-Coded" UI Rules (STRICT)
- **ZERO GRADIENTS:** Never use `bg-gradient-to-*`, `from-*`, `via-*`, `to-*`, or CSS `linear-gradient` / `radial-gradient` anywhere in the codebase.
- **NO AI-SLOP AESTHETICS:** No purple/indigo glowing buttons, no glassmorphism (`backdrop-blur`), no floating neon shadows (`shadow-xl`/`shadow-2xl`), no decorative blobs.
- **Editorial Utilitarian Style:** Use flat solid surfaces (`#FFFFFF`, `#F8F9FA`), crisp `1px solid` borders (`#D0D7DE`), clear typographic hierarchy, and high-contrast solid status badges.
- **WCAG 2.2 AA Accessibility:** Every `Confirmed`, `Unclear`, and `Missing` badge MUST pair a Lucide icon + text label + solid high-contrast colors (≥4.5:1 text contrast). Never rely on color alone.

## 5. Testing & Commit Hygiene
- Run `npm test` (Node test runner) after modifying anything in `src/lib/pipeline/`.
- Keep commits atomic and descriptive (e.g., `feat(verifier): add exact-first normalized substring matcher`).
- Never commit `.env.local` or real API keys.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
