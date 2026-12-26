# Contributing to TenderMatch

Thank you for your interest in contributing to **TenderMatch**. Contributions of bug fixes, test coverage, eligibility rules, accessibility improvements, and documentation updates are welcome.

## Project Scope & Ethics

TenderMatch is an open-source procurement discovery and eligibility pre-screening MVP. Because businesses rely on accurate pre-qualification assessments:

- **Never fabricate eligibility matches or AI outputs.** Ambiguous or missing requirements must remain `review` or `not_available`.
- **Preserve mock vs. live AI provenance.** Never silently fall back to mock templates when a live AI request fails.
- **Protect user secrets.** Never commit `.env.local`, API keys, tokens, or real confidential bidder documents.

## Local Development Setup

1. Fork this repository and clone your fork locally.
2. Install Node.js `>= 20` (tested with Node `v22`) and `npm`.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Create a local environment file from the template:
   ```bash
   cp .env.example .env.local
   ```
   Leave `DOCUMENT_ANALYSIS_PROVIDER=mock` to run without an OpenAI key, or supply your own `AI_API_KEY` for live PDF clause extraction.

## Coding Guidelines

- Respect Next.js 16 App Router conventions (see `AGENTS.md` and `node_modules/next/dist/docs/`).
- Keep matching weights, canonical match tiers (`Strong Match`, `Potential Match`, `Needs Review`, `Low Match`), and shared comparisons in `src/lib/matcher.ts` and `src/lib/eligibility.ts` consistent—do not duplicate comparison logic across components.
- Validate both client and server inputs on `POST /api/analyze-tender` and strip/sanitize untrusted PDF text before passing to LLMs.
- Ensure interactive form controls and modals remain keyboard-accessible (`Tab`, `Space`, `Enter`) with semantic labels (`htmlFor`/`id`).

## Pull Request Checklist

Before opening a pull request, run all local checks and confirm every check exits `0`:

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

Additionally verify:
- Regression tests are added or updated in `tests/` for bug fixes or new behavior.
- Existing tests remain intact and passing without weakened assertions.
- No `.env*` secrets or unrelated files are included in your diff.
- Any API, provider, or UI changes are documented clearly in the PR description.
