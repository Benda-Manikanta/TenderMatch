# TenderMatch

**AI-assisted government tender discovery, preliminary eligibility evaluation, and bid compliance checklist platform for businesses.**

> **Project Notice:** TenderMatch is an **evolving open-source MVP**. It provides preliminary informational pre-screening based on uploaded PDF documents and user-declared company capabilities. It is **not** a certified legal advisor, compliance guarantor, or official government procurement determination system. Always verify final eligibility against official Gazette notices, GeM/CPPP portals, and Chartered Accountant-certified documents.

---

## Application Preview

All screenshots below are real browser captures from TenderMatch running locally in Demo Mode (`1440×900` desktop, plus `375×812` mobile below).

### Matching Dashboard

![TenderMatch Dashboard](docs/screenshots/dashboard.png)

Displays the active company profile banner, score tier distribution across all 12 catalog notices, deadline lifecycle status notice, multi-criteria filtering, and tenders ranked by heuristic profile match score.

### Government & PSU Tenders Directory

![Government & PSU Tenders Directory](docs/screenshots/tender-directory.png)

Search and filter demonstration public-sector tenders by domain category, region, deadline lifecycle (`Closed` / `Expired`), and canonical match classification (`Strong Match`, `Potential Match`, `Needs Review`, `Low Match`).

### Tender Details & Eligibility Breakdown

![Tender Details & Profile Match Breakdown](docs/screenshots/tender-details.png)

Shows estimated tender value, closing date, EMD/document fee details, and a criterion-by-criterion profile match breakdown (`100/100`) mapped directly to declared business credentials.

### PDF Upload & Document Analysis Interface (Demo Mode)

![PDF Upload & Document Analysis Interface](docs/screenshots/document-upload.png)

Displays the active analyzer mode banner (`Demo Analysis Mode`), 20 MB client/server PDF upload dropzone, privacy notice, and extracted tender scope/eligibility targets. Uploading a text-based tender PDF navigates to `/tenders/[id]/analysis` for structured eligibility evaluation and dynamic bid checklist generation.

---

## Problem Statement

Public-sector procurement (such as Indian Central Public Procurement Portal / CPPP and GeM tenders) involves dense Notice Inviting Tenders (NITs), Requests for Proposal (RFPs), and Instructions to Bidders (ITBs) spanning dozens or hundreds of pages. Small, medium, and mid-market enterprises frequently waste executive and bid-desk hours discovering mismatched tenders or overlooking subtle disqualifiers—such as single work-order thresholds, net worth requirements, district office mandates, or sector-specific ISO/statutory accreditations.

---

## What TenderMatch Does

TenderMatch streamlines the pre-bid qualification workflow before you invest effort in preparing a bid:

1. **Company Profile Modeling**: Captures business sector, headquarters, operating states, average turnover bracket, years in business, team size, optional net worth, working capital, past work-order values/counts, Govt/PSU track record, and standard + custom certifications.
2. **Canonical Tender Discovery & Scoring**: Evaluates every catalog tender against your active profile using one shared 100-point rubric (`Strong Match`, `Potential Match`, `Needs Review`, `Low Match`) with transparent point-by-point breakdowns.
3. **Deadline Lifecycle Tracking**: Classifies notices as `Open`, `Closing Soon`, `Closed`, `Expired`, or `Upcoming` relative to the current calendar date and labels historical demonstration tenders clearly.
4. **Two-Stage PDF Document Intelligence**: Validates uploaded tender PDFs, extracts text page-by-page (`unpdf`), runs Stage-1 clause extraction (via **Demo Mode** or your own **OpenAI API key**), and runs deterministic Stage-2 eligibility comparisons without silently fabricating missing data.
5. **Dynamic Submission Checklists**: Generates tender-specific checklists directly from extracted `requiredDocuments`, uncovered eligibility clauses, and EMD/fee requirements, tracking progress per tender and detecting outdated profiles or replaced analyses.

---

## Key Features

- **Dual Operating Modes with Explicit Provenance**: Clearly separates **Live AI Extraction (OpenAI)**, **Demo / Mock Output**, and **AI Configuration Unavailable** (`HTTP 503` without silent fallback to mock results).
- **Deterministic Numerical & Conservative Comparisons** (`src/lib/eligibility.ts`):
  - Compares INR Crores/Lakhs/Rupee thresholds against turnover, net worth, working capital, and largest completed work orders without substituting turnover for other metrics.
  - Parses tenure thresholds while excluding lookback windows (`"past 4 years"`) and warranty durations.
  - Evaluates geographical, regional, district, local-office, registered-office, and exclusion rules without assuming eligibility solely from same-state headquarters.
  - Defaults ambiguous, conflicting, or uncaptured criteria to `review` or `not_available` instead of inflating matches.
- **Hardened PDF Upload Pipeline** (`POST /api/analyze-tender`):
  - Client + server `%PDF-` magic-byte verification, 20 MB upload cap, 200-page ceiling, encryption detection, and selectable-text validation in both Demo and OpenAI modes.
  - Genuine XHR upload percentage progress + NDJSON stage events (`extracting`, `analyzing`, `completed`), client abort/cancellation propagation (`request.signal`), and in-memory sliding-window rate limits + duplicate request locking.
- **Evidence Traceability**: Retains clause source citations, page numbers, ambiguity/conflict flags, omitted-page coverage alerts (`documentCoverage`), and programmatically verified verbatim PDF excerpts (`quoteVerified`).
- **Keyboard-Accessible UI**: Accessible form controls (`htmlFor`/`id`, native keyboard-toggleable checkboxes, visible focus rings, `aria-invalid`, inline validation alerts) and confirmation-gated profile clearing back to guest mode.

---

## How the Matching & Eligibility Workflow Works

```text
Company Profile (localStorage) ─┐
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │ 1. Catalog Discovery (src/lib/matcher.ts)                │
  │    • Canonical 100-pt rubric across /dashboard &         │
  │      /tenders & /tenders/[id]                            │
  │    • Tiers: 80-100 Strong | 60-79 Potential |            │
  │      50-59 Needs Review | <50 Low                        │
  └──────────────────────────────────────────────────────────┘
                                │
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │ 2. PDF Ingestion & Validation (/api/analyze-tender)      │
  │    • %PDF- signature, <= 20 MB, <= 200 pages, text check │
  │    • Rate limit + in-flight duplicate lock (429)         │
  └──────────────────────────────────────────────────────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          ▼                                           ▼
[Mock / Demo Mode]                           [Live OpenAI Mode]
Validated PDF text;                     Stage 1: gpt-4o-mini extracts
structured template facts               facts inside untrusted boundary
          │                             (<untrusted_tender_document>)
          └─────────────────────┬─────────────────────┘
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │ 3. Deterministic Stage 2 Comparison (eligibility.ts)     │
  │    • Numerical INR, work-order, cert, and geo checks     │
  │    • Programmatic quote & page verification              │
  └──────────────────────────────────────────────────────────┘
                                │
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │ 4. Persistent Results & Dynamic Checklist (localStorage) │
  │    • 7-day TTL per tender + profile fingerprint drift    │
  │    • Tender-specific bid checklist (checklist.ts)        │
  └──────────────────────────────────────────────────────────┘
```

---

## Technology Stack

- **Framework**: Next.js `16.3.4` (App Router, Turbopack, TypeScript `5`)
- **UI**: React `19.2.8`, Tailwind CSS `v4`, `lucide-react`
- **PDF Parsing**: `unpdf` (`^1.8.1` — in-memory server text extraction)
- **AI Provider**: Server-side OpenAI Chat Completions (`gpt-4o-mini` default) or built-in offline Demo Provider
- **Persistence (MVP)**: Browser `localStorage` via `useSyncExternalStore` (hydration-safe, tender-isolated keys)
- **Testing**: Node.js built-in test runner (`node --test`) compiled with `tsc`, ESLint `9` (`eslint-config-next`)

---

## Architecture Overview

```text
src/
├── app/
│   ├── api/analyze-tender/route.ts   # Multipart PDF validation, rate limiting, NDJSON streaming
│   ├── dashboard/page.tsx            # Personalized matching overview, metrics, filters
│   ├── profile/page.tsx              # Company profile onboarding & editing
│   ├── tenders/page.tsx              # Full tender directory with dynamic filters/sorting
│   ├── tenders/[id]/page.tsx         # Server wrapper + HTTP 404 notFound() handling
│   └── tenders/[id]/analysis/page.tsx# Server wrapper for analysis results view
├── components/                       # Modular React client components & accessible modals
├── data/                             # 12 demonstration tenders, sample profile, mock templates
├── lib/
│   ├── ai/                           # Provider factory, OpenAI Stage 1/2, prompts, schema validation
│   ├── document/                     # %PDF- validation, unpdf extraction, 28k context chunker
│   ├── security/                     # Secret redaction, input sanitization, in-memory rate limiter
│   ├── analysisStorage.ts            # Persisted analysis records, TTL & profile drift detection
│   ├── checklist.ts                  # Dynamic bid checklist generator & versioned state
│   ├── eligibility.ts                # Deterministic INR, experience, cert & geo comparison engine
│   ├── matcher.ts                    # Canonical 100-pt catalog matching & dynamic filter derivation
│   ├── storage.ts                    # Profile & saved-tender localStorage hooks
│   └── tenderLifecycle.ts            # Hydration-safe deadline lifecycle classification
└── types/index.ts                    # Core TypeScript domain & document analysis contracts
tests/                                # 6 automated test suites (36 tests total)
```

---

## Local Installation & Setup

### Prerequisites
- **Node.js `>= 20.x`** (developed and verified on Node `v22`)
- **`npm`** (bundled with Node.js)

### 1. Clone and Install

```bash
git clone https://github.com/Benda-Manikanta/TenderMatch.git
cd TenderMatch
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` into a gitignored `.env.local` file:

**macOS / Linux (`bash` / `zsh`):**
```bash
cp .env.example .env.local
```

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env.local
```

**Windows (Command Prompt):**
```cmd
copy .env.example .env.local
```

Available variables in [`.env.example`](.env.example):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `DOCUMENT_ANALYSIS_PROVIDER` | `mock` | `"mock"` for offline demo mode, `"openai"` for live PDF analysis |
| `AI_API_KEY` *(or `OPENAI_API_KEY`)* | *(empty)* | Server-only OpenAI key (required only when provider is `"openai"`) |
| `AI_MODEL` | `gpt-4o-mini` | Optional OpenAI chat model identifier |
| `AI_REQUEST_TIMEOUT_MS` | `45000` | Upstream OpenAI timeout (`5000`–`60000` ms) |
| `ANALYSIS_RATE_LIMIT_MAX_REQUESTS` | `15` | Per-client sliding-window request limit (`1`–`10000`) |
| `ANALYSIS_RATE_LIMIT_WINDOW_MS` | `900000` | Sliding-window duration in ms (15 minutes default) |
| `ANALYSIS_GLOBAL_RATE_LIMIT_MAX` | `60` | Per-process aggregate rate limit across all clients |

### 3. Option A — Run in Zero-Cost Demo Mode (Recommended for First Setup)

Ensure `.env.local` uses:

```env
DOCUMENT_ANALYSIS_PROVIDER=mock
AI_API_KEY=
```

Demo mode validates real PDF headers, structure, page count limits, and readable text layers locally before returning clearly labeled demonstration analysis templates—**zero paid API key required**.

### 4. Option B — Configure Your Own OpenAI API Key (Live AI Analysis)

> **Security & Cost Notice:** This public repository does **not** include any shared API key or free hosted AI quota. Every contributor and self-hoster must supply their own OpenAI credentials. Never commit `.env.local` or expose secrets with `NEXT_PUBLIC_*`.

In `.env.local`:

```env
DOCUMENT_ANALYSIS_PROVIDER=openai
AI_API_KEY=your-own-openai-api-key-here
AI_MODEL=gpt-4o-mini
```

If `DOCUMENT_ANALYSIS_PROVIDER=openai` is set without `AI_API_KEY`, the server safely refuses live analysis (`HTTP 503`) rather than silently faking live results, while letting users explicitly opt in to a Demo Preview in the UI if desired.

### 5. Run Locally

**Development server:**
```bash
npm run dev
```

**Production build & server:**
```bash
npm run build
npm run start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Testing & Verification

Run the full local quality suite:

```bash
npm run lint          # ESLint checks
npx tsc --noEmit      # Strict TypeScript type checking
npm test              # Runs 36 automated tests across 6 suites via node --test
npm run build         # Next.js production build
```

Test suites live under [`tests/`](tests/):
- `pdf-upload.test.ts` — Magic-byte validation, corrupted/scanned PDF checks, guest uploads, NDJSON streaming
- `matching-consistency.test.ts` — Score thresholds, cross-view parity across all 12 catalog tenders, filter/sort behavior
- `analysis-results.test.ts` — `localStorage` persistence, tender isolation, TTL expiry, provenance, profile drift
- `bid-checklist.test.ts` — Requirement-driven generation, mandatory/optional/unclear classification, version invalidation
- `api-security.test.ts` — Per-client/global `429` limits, duplicate locking, prompt injection tags, timeouts, redaction
- `pre-beta-stabilization.test.ts` — Unconfigured `503` quota preservation, mock scanned PDF rejection, net worth / working capital / Govt-PSU fields, geographical rules, lifecycle states, cancellation locks, verified PDF quote matching

---

## Screenshots

Verified captures from every primary route are stored in [`docs/screenshots/`](docs/screenshots/):

### Landing Page (`/`)

![TenderMatch Landing Page](docs/screenshots/landing-page.png)

Introduces the 3-step qualification workflow, sample demonstration catalog cards, and eligibility pre-check methodology.

### Company Profile Setup (`/profile`)

![Company Profile Setup](docs/screenshots/company-profile.png)

Collects business identity, annual turnover, optional audited net worth and working capital, completed project track record, GST/MSME/ISO registrations, custom certifications, and includes a one-click sample data filler for evaluation.

### Mobile Responsive Dashboard (`/dashboard`, 375×812)

![TenderMatch Mobile Dashboard](docs/screenshots/dashboard-mobile.png)

Responsive mobile layout verified at `375×812` with collapsible navigation, stacked profile actions, and metric grid cards.

### Route Reference

- `/` — Landing page & historical demo catalog preview ([`landing-page.png`](docs/screenshots/landing-page.png))
- `/profile` — Company profile setup, project track record, financials, and custom certifications ([`company-profile.png`](docs/screenshots/company-profile.png))
- `/dashboard` — Match tier metrics, profile completeness, and filtered opportunities ([`dashboard.png`](docs/screenshots/dashboard.png), [`dashboard-mobile.png`](docs/screenshots/dashboard-mobile.png))
- `/tenders` — Full procurement directory with deadline lifecycle & dynamic filters ([`tender-directory.png`](docs/screenshots/tender-directory.png))
- `/tenders/[id]` — Profile match breakdown, points modal, bid checklist, and hardened PDF uploader ([`tender-details.png`](docs/screenshots/tender-details.png), [`document-upload.png`](docs/screenshots/document-upload.png))
- `/tenders/[id]/analysis` — Post-upload clause-by-clause extracted eligibility report, verified PDF quotes, dates, EMD, and risk flags (rendered after uploading a text-based PDF from `/tenders/[id]`)

---

## Current Limitations

- **No OCR support**: Image-only / scanned PDFs without an embedded text layer cannot be read and are rejected (`HTTP 422`).
- **Demo catalog data**: The 12 built-in tender records (`src/data/mockTenders.ts`) are illustrative notices with 2026 historical dates rather than live government portal feeds.
- **Browser-only persistence**: Profiles, saved tenders, analysis snapshots, and checklists are stored in `localStorage` (no PostgreSQL database or multi-user authentication yet).
- **Single-process rate limiting**: In-memory rate limits and duplicate locks do not share state across multiple server containers/serverless instances or survive restarts. **Do not expose an unauthenticated public deployment connected to a paid API key.**
- **Advisory output only**: Large PDFs exceeding the `28,000`-character prompt context window omit lower-priority pages (reported in UI under omitted pages); automated outputs are never legal determinations.

---

## Roadmap

- **Phase 2 — Persistence & Auth**: User authentication, multi-company tenancy, PostgreSQL storage, saved bid workspaces, and audit logs.
- **Phase 3 — Production Hardening**: Redis/Upstash distributed rate limiting, isolated PDF worker sandboxing, OCR support for scanned NITs, and telemetry.
- **Phase 4 — Live Procurement Feeds**: CPPP (`eprocure.gov.in`) and GeM tender ingestion, automated corrigenda alerts, and exportable compliance reports.

---

## Contributing

Contributions are warmly welcome! Please review [`CONTRIBUTING.md`](CONTRIBUTING.md), follow our [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), and read [`SECURITY.md`](SECURITY.md) before opening issues or pull requests.

## License & Acknowledgements

Licensed under the [MIT License](LICENSE). Built with Next.js, React, TypeScript, Tailwind CSS, Lucide Icons, and `unpdf`.
