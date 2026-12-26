# Security Policy

## Scope & Current Maturity

TenderMatch is currently an **evolving open-source MVP**. While key server-side protections are implemented on `POST /api/analyze-tender`, making source code public **does not** make a hosted deployment production-hardened out of the box.

### Built-In Protections (Current MVP)
- **Server-only API credentials**: `AI_API_KEY` / `OPENAI_API_KEY` are read server-side only and never exposed via `NEXT_PUBLIC_*` or returned in API responses/logs (`redactSecrets` / `sanitizeLogError`).
- **Strict upload validation**: Client and server checks enforce the 20 MB file limit, `%PDF-` magic-byte header verification, non-encrypted/non-corrupted PDF parsing, a 200-page ceiling, extracted character limits, and JSON payload bounds.
- **Abuse & cost controls**: Sliding-window per-client/global rate limits (`HTTP 429`) and SHA-256 in-flight duplicate locks prevent accidental double-charging; OpenAI calls run once with bounded timeouts and client abort propagation (`request.signal`).
- **Prompt injection defense-in-depth**: Extracted PDF text is treated strictly as untrusted data inside `<untrusted_tender_document>` delimiters, system instructions prohibit executing embedded commands, and verbatim PDF quote verification flags only exact matched excerpts.

### Known MVP Security Limitations (Read Before Deploying Publicly)
- **No user authentication or multi-tenant isolation**: Do **not** deploy a public shared endpoint with your paid `AI_API_KEY` unless you add authentication/authorization first.
- **Single-process in-memory rate limiting**: Rate limits and duplicate locks live in process memory (`Map`), reset on restart, do not share state across containers or serverless workers, and depend on a trusted reverse proxy setting `x-real-ip` / `x-forwarded-for`.
- **In-process PDF parsing & chunked transfers**: `unpdf` runs in the Node.js process rather than an isolated worker sandbox, and chunked requests without `Content-Length` rely on runtime request parsing.
- **No OCR support**: Image-only scanned PDFs are rejected (`422 PDF_TEXT_EXTRACTION_FAILED`).
- **Prompt injection cannot be 100% eliminated**: Downstream consumers should still treat extracted text conservatively.

## API Key Policy for Contributors & Self-Hosters

- Each contributor or self-hoster must supply their own `AI_API_KEY` in `.env.local` (which is gitignored via `.env*`).
- Public source code in this repository does **not** grant access to any shared API quota or hosted endpoint.
- Never include API keys, bearer tokens, `.env.local`, or confidential tender PDFs in issues, logs, or pull requests.

## Reporting a Vulnerability

Please **do not** disclose suspected security vulnerabilities in public GitHub issues.

Instead:
1. Check whether GitHub Private Vulnerability Reporting (**Security → Advisories → Report a vulnerability**) is enabled on `https://github.com/Benda-Manikanta/TenderMatch`.
2. If private advisories are unavailable, contact the repository maintainer (`Benda-Manikanta`) directly through GitHub without posting exploit details or secrets publicly.

We aim to acknowledge security reports promptly and coordinate a fix before public disclosure.
