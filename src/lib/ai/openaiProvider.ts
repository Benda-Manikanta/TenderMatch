import {
  TenderDocumentAnalysis,
  ExtractedRequirement,
  ComparisonItem,
  CriterionStatus,
  CompanyProfile,
} from "@/types";
import { DocumentAnalysisInput, DocumentAnalysisProvider } from "./types";
import { extractPdfText, ExtractedPdfPage } from "@/lib/document/pdfExtractor";
import { buildTenderAnalysisContext, ChunkedAnalysisContext } from "@/lib/document/chunker";
import {
  TENDER_ANALYSIS_SYSTEM_PROMPT,
  buildExtractionUserPrompt,
  ExtractedTenderFacts,
} from "./prompts";
import { validateDocumentAnalysis } from "./validation";
import {
  evaluateCertificationRequirement,
  evaluateExperienceRequirement,
  evaluateFinancialRequirement,
  evaluateGeographicalRequirement,
  evaluateIndustryMatch,
  evaluateLegalRequirement,
  evaluateTechnicalRequirement,
} from "@/lib/eligibility";
import { sanitizeLogError, sanitizeUntrustedText } from "@/lib/security/sanitize";

const DEFAULT_AI_MODEL = "gpt-4o-mini";
const SAFE_MODEL_PATTERN = /^[a-zA-Z0-9._:-]{1,64}$/;
const DEFAULT_TIMEOUT_MS = 45000;
const MIN_TIMEOUT_MS = 5000;
const MAX_TIMEOUT_MS = 60000;
const MAX_COMPLETION_TOKENS = 4096;

export class OpenAIConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAIConfigError";
  }
}

export class OpenAIRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAIRateLimitError";
  }
}

export class OpenAITimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAITimeoutError";
  }
}

export class OpenAICancelledError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAICancelledError";
  }
}

export class OpenAIUpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAIUpstreamError";
  }
}

function normalizeForMatch(text: string): string {
  return (text || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Verifies an AI-provided snippet & page citation strictly against extracted PDF text.
 * Never treats unverified AI text as a direct PDF quotation.
 */
function verifyEvidenceAgainstPdf(
  pages: ExtractedPdfPage[],
  rawPage?: number,
  rawSnippet?: string
): {
  sourcePage?: number;
  sourceSnippet?: string;
  quoteVerified: boolean;
} {
  const validPage =
    typeof rawPage === "number" &&
    Number.isInteger(rawPage) &&
    rawPage >= 1 &&
    rawPage <= pages.length
      ? rawPage
      : undefined;

  const trimmedSnippet = (rawSnippet || "")
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  const normSnippet = normalizeForMatch(trimmedSnippet);

  if (normSnippet.length < 10) {
    return {
      sourcePage: validPage,
      quoteVerified: false,
    };
  }

  if (validPage !== undefined) {
    const citedPageObj = pages.find((p) => p.pageNumber === validPage);
    if (citedPageObj && normalizeForMatch(citedPageObj.text).includes(normSnippet)) {
      return {
        sourcePage: validPage,
        sourceSnippet: sanitizeUntrustedText(trimmedSnippet, 280),
        quoteVerified: true,
      };
    }
  }

  const matchedPage = pages.find((p) =>
    normalizeForMatch(p.text).includes(normSnippet)
  );
  if (matchedPage) {
    return {
      sourcePage: matchedPage.pageNumber,
      sourceSnippet: sanitizeUntrustedText(trimmedSnippet, 280),
      quoteVerified: true,
    };
  }

  return {
    sourcePage: validPage,
    quoteVerified: false,
  };
}

/**
 * Real AI Document Analysis Provider using OpenAI.
 * Executes server-side only. Never touches client code.
 *
 * Stage 1: Extracts factual criteria, geographical rules, and verifiable citations.
 * Stage 2: Performs deterministic numerical and conservative comparison against
 *          the company profile using shared eligibility helpers.
 */
export class OpenAIDocumentAnalysisProvider implements DocumentAnalysisProvider {
  readonly name = "OpenAIDocumentAnalysisProvider";
  readonly version = "1.0.0";

  private getApiKey(): string {
    // Server-only environment variable. NEVER use NEXT_PUBLIC_*
    const key = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
    if (!key || !key.trim()) {
      throw new OpenAIConfigError("Live AI provider credentials are not configured.");
    }
    return key.trim();
  }

  private getModelName(): string {
    const raw = (process.env.AI_MODEL || "").trim();
    if (!raw || !SAFE_MODEL_PATTERN.test(raw)) {
      return DEFAULT_AI_MODEL;
    }
    return raw;
  }

  private getTimeoutMs(): number {
    const raw = (process.env.AI_REQUEST_TIMEOUT_MS || "").trim();
    if (!raw) return DEFAULT_TIMEOUT_MS;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return DEFAULT_TIMEOUT_MS;
    return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, parsed));
  }

  async analyzeDocument(input: DocumentAnalysisInput): Promise<TenderDocumentAnalysis> {
    const apiKey = this.getApiKey();
    const { tenderId, document, profile, metadata, onProgress, abortSignal } = input;

    if (abortSignal?.aborted) {
      throw new OpenAICancelledError("Document analysis request was cancelled.");
    }

    // 1. PDF Text Extraction
    if (!document.buffer) {
      throw new Error("Document buffer is missing from analysis input.");
    }

    onProgress?.("extracting");
    const extractedPdf = await extractPdfText(document.buffer);
    if (!extractedPdf.hasText) {
      throw new Error(
        "Unable to extract readable text from this PDF. The document may be a scanned image without an embedded OCR text layer."
      );
    }

    if (abortSignal?.aborted) {
      throw new OpenAICancelledError("Document analysis request was cancelled.");
    }

    // 2. Intelligent Context Chunking & Prioritization
    const chunkedContext = buildTenderAnalysisContext(extractedPdf);
    const tenderTitle = (metadata?.tenderTitle as string) || "Public Procurement Tender";
    const category =
      (metadata?.tenderCategory as string) ||
      (metadata?.category as string) ||
      profile?.industry ||
      "General";

    // 3. Stage 1: OpenAI Structured Extraction
    onProgress?.("analyzing");
    const model = this.getModelName();
    const timeoutMs = this.getTimeoutMs();
    const promptText = buildExtractionUserPrompt(
      tenderTitle,
      category,
      chunkedContext.contextText
    );

    const controller = new AbortController();
    let timedOut = false;
    let cancelledByClient = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onClientAbort = () => {
      cancelledByClient = true;
      controller.abort();
    };
    abortSignal?.addEventListener("abort", onClientAbort, { once: true });

    let rawFacts: ExtractedTenderFacts;
    let totalTokens = 0;

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: "json_object" },
          temperature: 0.1,
          max_tokens: MAX_COMPLETION_TOKENS,
          messages: [
            { role: "system", content: TENDER_ANALYSIS_SYSTEM_PROMPT },
            { role: "user", content: promptText },
          ],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      abortSignal?.removeEventListener("abort", onClientAbort);

      if (!response.ok) {
        console.error(
          `[TenderMatch OpenAI] Upstream request rejected with HTTP ${response.status} for model ${model}`
        );

        if (response.status === 401 || response.status === 403) {
          throw new OpenAIConfigError("AI provider authentication failed.");
        } else if (response.status === 429) {
          throw new OpenAIRateLimitError("AI provider rate limit or quota exceeded.");
        } else {
          throw new OpenAIUpstreamError(
            `AI provider returned upstream status ${response.status}.`
          );
        }
      }

      const completion = (await response.json()) as {
        choices?: Array<{
          finish_reason?: string;
          message?: { content?: string };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const choice = completion.choices?.[0];
      if (choice?.finish_reason === "length") {
        throw new OpenAIUpstreamError("AI completion was truncated before valid JSON completed.");
      }

      const content = choice?.message?.content;
      if (!content) {
        throw new OpenAIUpstreamError("AI provider returned an empty completion response.");
      }

      const usage = completion.usage;
      const promptTokens = usage?.prompt_tokens || 0;
      const completionTokens = usage?.completion_tokens || 0;
      totalTokens = usage?.total_tokens || 0;
      console.log(
        `[TenderMatch OpenAI] Completed extraction via ${model}: ${totalTokens} tokens (prompt: ${promptTokens}, completion: ${completionTokens})`
      );

      try {
        rawFacts = JSON.parse(content) as ExtractedTenderFacts;
      } catch {
        throw new OpenAIUpstreamError("AI provider returned invalid JSON payload.");
      }
    } catch (apiErr: unknown) {
      clearTimeout(timeoutId);
      abortSignal?.removeEventListener("abort", onClientAbort);
      if (apiErr instanceof Error && apiErr.name === "AbortError") {
        if (cancelledByClient || abortSignal?.aborted) {
          throw new OpenAICancelledError("Document analysis request was cancelled.");
        }
        if (timedOut) {
          throw new OpenAITimeoutError("AI document extraction request timed out.");
        }
        throw new OpenAITimeoutError("AI document extraction request timed out.");
      }
      if (
        apiErr instanceof OpenAIConfigError ||
        apiErr instanceof OpenAIRateLimitError ||
        apiErr instanceof OpenAITimeoutError ||
        apiErr instanceof OpenAICancelledError ||
        apiErr instanceof OpenAIUpstreamError
      ) {
        throw apiErr;
      }
      console.error("[TenderMatch OpenAI] Fetch error:", sanitizeLogError(apiErr));
      throw new OpenAIUpstreamError("Unable to complete upstream AI request.");
    }

    // Sanitize untrusted LLM scalar outputs before comparison/persistence
    rawFacts = {
      ...rawFacts,
      tenderTitle: sanitizeUntrustedText(rawFacts.tenderTitle || "", 300),
      issuingAuthority: sanitizeUntrustedText(rawFacts.issuingAuthority || "", 200),
      tenderSummary: sanitizeUntrustedText(rawFacts.tenderSummary || "", 1500),
    };

    // 4. Stage 2: Compare Extracted Facts with Company Profile using shared helpers
    const analyzed = this.evaluateEligibility(
      tenderId,
      document.name,
      rawFacts,
      profile,
      tenderTitle,
      category,
      totalTokens,
      chunkedContext,
      extractedPdf.pages
    );

    // 5. Schema Validation Check
    const validation = validateDocumentAnalysis(analyzed);
    if (!validation.valid || !validation.data) {
      console.error("[OpenAI Provider] Schema validation failed.");
      throw new OpenAIUpstreamError("AI extraction output failed schema validation.");
    }

    return validation.data;
  }

  /**
   * Stage 2 Evaluation: Compares factual extraction against company profile.
   * Performs genuine numerical and geographical comparisons via shared helpers,
   * preserving verified PDF quotes and page references.
   */
  private evaluateEligibility(
    tenderId: string,
    docName: string,
    facts: ExtractedTenderFacts,
    profile: CompanyProfile | null | undefined,
    fallbackTitle: string,
    tenderCategory: string,
    totalTokens?: number,
    chunkedContext?: ChunkedAnalysisContext,
    pdfPages: ExtractedPdfPage[] = []
  ): TenderDocumentAnalysis {
    // 1. Evaluate Financial Requirements
    const financialRequirements: ExtractedRequirement[] = (
      facts.financialRequirements || []
    ).map((item, idx) => {
      const reqText = sanitizeUntrustedText(item.requirement || "", 800);
      const valText = sanitizeUntrustedText(item.extractedValue || "", 300);
      const outcome = evaluateFinancialRequirement(
        {
          requirementText: reqText,
          extractedValue: valText,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      const evidence = verifyEvidenceAgainstPdf(pdfPages, item.page, item.snippet);
      return {
        id: item.id || `fin-${idx + 1}`,
        category: "financial",
        requirement: reqText,
        extractedValue: valText,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: sanitizeUntrustedText(
          item.sourceReference || "Financial Eligibility Clause",
          200
        ),
        sourcePage: evidence.sourcePage,
        sourceSnippet: evidence.sourceSnippet,
        quoteVerified: evidence.quoteVerified,
        isAmbiguous: Boolean(item.isAmbiguous),
        hasConflict: Boolean(item.hasConflict),
      };
    });

    // 2. Evaluate Experience Requirements (tenure + project-specific work order values)
    const experienceRequirements: ExtractedRequirement[] = (
      facts.experienceRequirements || []
    ).map((item, idx) => {
      const reqText = sanitizeUntrustedText(item.requirement || "", 800);
      const valText = sanitizeUntrustedText(item.extractedValue || "", 300);
      const outcome = evaluateExperienceRequirement(
        {
          requirementText: reqText,
          extractedValue: valText,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      const evidence = verifyEvidenceAgainstPdf(pdfPages, item.page, item.snippet);
      return {
        id: item.id || `exp-${idx + 1}`,
        category: "experience",
        requirement: reqText,
        extractedValue: valText,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: sanitizeUntrustedText(
          item.sourceReference || "Experience Eligibility Clause",
          200
        ),
        sourcePage: evidence.sourcePage,
        sourceSnippet: evidence.sourceSnippet,
        quoteVerified: evidence.quoteVerified,
        isAmbiguous: Boolean(item.isAmbiguous),
        hasConflict: Boolean(item.hasConflict),
      };
    });

    // 3. Evaluate Technical Requirements
    const technicalRequirements: ExtractedRequirement[] = (
      facts.technicalRequirements || []
    ).map((item, idx) => {
      const reqText = sanitizeUntrustedText(item.requirement || "", 800);
      const valText = sanitizeUntrustedText(item.extractedValue || "", 300);
      const outcome = evaluateTechnicalRequirement(
        {
          requirementText: reqText,
          extractedValue: valText,
          tenderCategory,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      const evidence = verifyEvidenceAgainstPdf(pdfPages, item.page, item.snippet);
      return {
        id: item.id || `tech-${idx + 1}`,
        category: "technical",
        requirement: reqText,
        extractedValue: valText,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: sanitizeUntrustedText(
          item.sourceReference || "Technical Schedule",
          200
        ),
        sourcePage: evidence.sourcePage,
        sourceSnippet: evidence.sourceSnippet,
        quoteVerified: evidence.quoteVerified,
        isAmbiguous: Boolean(item.isAmbiguous),
        hasConflict: Boolean(item.hasConflict),
      };
    });

    // 4. Evaluate Certification Requirements
    const certificationRequirements: ExtractedRequirement[] = (
      facts.certificationRequirements || []
    ).map((item, idx) => {
      const reqText = sanitizeUntrustedText(item.requirement || "", 800);
      const valText = sanitizeUntrustedText(item.extractedValue || "", 300);
      const outcome = evaluateCertificationRequirement(
        {
          requirementText: reqText,
          extractedValue: valText,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      const evidence = verifyEvidenceAgainstPdf(pdfPages, item.page, item.snippet);
      return {
        id: item.id || `cert-${idx + 1}`,
        category: "certification",
        requirement: reqText,
        extractedValue: valText,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: sanitizeUntrustedText(
          item.sourceReference || "Statutory Certificates",
          200
        ),
        sourcePage: evidence.sourcePage,
        sourceSnippet: evidence.sourceSnippet,
        quoteVerified: evidence.quoteVerified,
        isAmbiguous: Boolean(item.isAmbiguous),
        hasConflict: Boolean(item.hasConflict),
      };
    });

    // 5. Evaluate Legal Requirements
    const legalRegistrationRequirements: ExtractedRequirement[] = (
      facts.legalRequirements || []
    ).map((item, idx) => {
      const reqText = sanitizeUntrustedText(item.requirement || "", 800);
      const valText = sanitizeUntrustedText(item.extractedValue || "", 300);
      const outcome = evaluateLegalRequirement(
        {
          requirementText: reqText,
          extractedValue: valText,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      const evidence = verifyEvidenceAgainstPdf(pdfPages, item.page, item.snippet);
      return {
        id: item.id || `leg-${idx + 1}`,
        category: "legal",
        requirement: reqText,
        extractedValue: valText,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: sanitizeUntrustedText(
          item.sourceReference || "Instructions to Bidders (ITB)",
          200
        ),
        sourcePage: evidence.sourcePage,
        sourceSnippet: evidence.sourceSnippet,
        quoteVerified: evidence.quoteVerified,
        isAmbiguous: Boolean(item.isAmbiguous),
        hasConflict: Boolean(item.hasConflict),
      };
    });

    // 6. Evaluate Geographical & Local-Office Restrictions extracted from the uploaded PDF
    const geographicalRequirements: ExtractedRequirement[] = (
      facts.geographicalRequirements || []
    ).map((item, idx) => {
      const reqText = sanitizeUntrustedText(item.requirement || "", 800);
      const valText = sanitizeUntrustedText(item.extractedValue || "", 300);
      const outcome = evaluateGeographicalRequirement(
        {
          eligibleStates: item.eligibleStates,
          eligibleRegions: item.eligibleRegions,
          districtRestrictions: item.districtRestrictions,
          localOfficeRequired: item.localOfficeRequired,
          registeredOfficeRequirement: item.registeredOfficeRequirement,
          branchOfficeRequirement: item.branchOfficeRequirement,
          localPresenceRequirement: item.localPresenceRequirement,
          exclusions: item.exclusions,
          requirementText: reqText,
          extractedValue: valText,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      const evidence = verifyEvidenceAgainstPdf(pdfPages, item.page, item.snippet);
      return {
        id: item.id || `geo-${idx + 1}`,
        category: "geographical",
        requirement: reqText,
        extractedValue: valText,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: sanitizeUntrustedText(
          item.sourceReference || "Geographical / Office Clause",
          200
        ),
        sourcePage: evidence.sourcePage,
        sourceSnippet: evidence.sourceSnippet,
        quoteVerified: evidence.quoteVerified,
        isAmbiguous: Boolean(item.isAmbiguous),
        hasConflict: Boolean(item.hasConflict),
      };
    });

    // Compute Summary Counts
    const allExtracted = [
      ...financialRequirements,
      ...experienceRequirements,
      ...technicalRequirements,
      ...certificationRequirements,
      ...legalRegistrationRequirements,
      ...geographicalRequirements,
    ];

    const matchedCount = allExtracted.filter((r) => r.status === "matched").length;
    const reviewCount = allExtracted.filter((r) => r.status === "review").length;
    const notMatchedCount = allExtracted.filter((r) => r.status === "not_matched").length;
    const notAvailableCount = allExtracted.filter(
      (r) => r.status === "not_available"
    ).length;

    const turnoverSummaryReq =
      financialRequirements.find((r) => /\bturnover\b/i.test(r.requirement)) ||
      financialRequirements[0];
    const experienceSummaryReq =
      experienceRequirements.find((r) =>
        /\b(?:year|yrs?|tenure)\b/i.test(r.requirement)
      ) || experienceRequirements[0];
    const industryEval = evaluateIndustryMatch(tenderCategory, profile);

    const aggregateGeoStatus: CriterionStatus =
      geographicalRequirements.length === 0
        ? "not_available"
        : geographicalRequirements.some((g) => g.status === "not_matched")
        ? "not_matched"
        : geographicalRequirements.some((g) => g.status === "review")
        ? "review"
        : geographicalRequirements.every((g) => g.status === "matched")
        ? "matched"
        : "not_available";

    const aggregateCertStatus: CriterionStatus =
      certificationRequirements.length === 0
        ? "not_available"
        : certificationRequirements.some((c) => c.status === "not_matched")
        ? "not_matched"
        : certificationRequirements.some((c) => c.status === "review")
        ? "review"
        : certificationRequirements.every((c) => c.status === "matched")
        ? "matched"
        : certificationRequirements.some((c) => c.status === "matched")
        ? "review"
        : "not_available";

    // Build Side-by-Side Comparison strictly from extracted PDF findings
    const sideBySideComparison: ComparisonItem[] = [
      {
        id: "comp-turnover",
        requirementName: "Annual Turnover",
        tenderRequires:
          turnoverSummaryReq?.extractedValue || "Not specified in uploaded PDF",
        yourProfile: profile?.annualTurnover || "Not provided",
        status: turnoverSummaryReq?.status || "not_available",
        sourceReference:
          turnoverSummaryReq?.sourceReference || "Uploaded PDF Financial Criteria",
      },
      {
        id: "comp-experience",
        requirementName: "Experience Tenure",
        tenderRequires:
          experienceSummaryReq?.extractedValue || "Not specified in uploaded PDF",
        yourProfile: profile?.yearsInBusiness || "Not provided",
        status: experienceSummaryReq?.status || "not_available",
        sourceReference:
          experienceSummaryReq?.sourceReference || "Uploaded PDF Experience Criteria",
      },
      {
        id: "comp-domain",
        requirementName: "Industry Scope",
        tenderRequires:
          facts.issuingAuthority
            ? `${tenderCategory} (${facts.issuingAuthority})`
            : tenderCategory || "Not specified",
        yourProfile: profile?.industry || "Not provided",
        status: industryEval.status,
        sourceReference: "Extracted Issuing Authority / Scope",
      },
      {
        id: "comp-certs",
        requirementName: "Statutory Certifications",
        tenderRequires:
          certificationRequirements
            .slice(0, 2)
            .map((c) => c.extractedValue)
            .filter(Boolean)
            .join(", ") || "Not specified in uploaded PDF",
        yourProfile: profile?.certifications?.slice(0, 2).join(", ") || "None declared",
        status: aggregateCertStatus,
        sourceReference:
          certificationRequirements[0]?.sourceReference || "Certifications",
      },
      {
        id: "comp-location",
        requirementName: "Geographical / Local Office",
        tenderRequires:
          geographicalRequirements.length > 0
            ? geographicalRequirements
                .slice(0, 2)
                .map((g) => g.extractedValue || g.requirement)
                .join("; ")
            : "No geographical restriction specified in uploaded PDF",
        yourProfile:
          profile?.operatingStates?.join(", ") ||
          profile?.businessLocation ||
          "Not provided",
        status: aggregateGeoStatus,
        sourceReference:
          geographicalRequirements[0]?.sourceReference ||
          "Uploaded PDF (No geo restriction extracted)",
      },
    ];

    const overallReviewStatus:
      | "Review Required"
      | "Potential Match"
      | "High Review Gaps" =
      notMatchedCount > 0
        ? "High Review Gaps"
        : reviewCount > 2 || notAvailableCount > 2 || matchedCount === 0
        ? "Review Required"
        : "Potential Match";

    return {
      id: `analysis-ai-${tenderId}`,
      tenderId,
      tenderTitle: facts.tenderTitle || fallbackTitle,
      documentName: docName,
      documentSizeFormatted:
        totalTokens && totalTokens > 0
          ? `Analyzed via OpenAI (${totalTokens.toLocaleString()} tokens)`
          : "Analyzed via OpenAI",
      analyzedAt: new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      overallReviewStatus,
      statusSummary:
        "Requirements extracted directly from official tender text using OpenAI. Criteria are numerically evaluated against your active company profile; items marked for review or unavailable require manual verification before bidding.",
      tenderSummary: facts.tenderSummary || "Public procurement tender review.",
      financialRequirements,
      experienceRequirements,
      technicalRequirements,
      certificationRequirements,
      legalRegistrationRequirements,
      geographicalRequirements,
      requiredDocuments: facts.requiredDocuments || [],
      importantDates: facts.importantDates || {
        publishedDate: "Refer to document",
        submissionDeadline: "Refer to document",
        sourceReference: "Critical Dates Sheet",
      },
      feesAndEMD: facts.feesAndEMD || {
        tenderFee: "Refer to NIT",
        emdAmount: "Refer to NIT",
        emdExemptionDetails: "Refer to tender conditions",
        paymentModes: "Online / Bank Guarantee",
        sourceReference: "EMD Clause",
      },
      riskFlags: facts.riskFlags || [],
      sideBySideComparison,
      summaryCounts: {
        totalIdentified: allExtracted.length,
        matchedCount,
        reviewCount,
        notMatchedCount,
        notAvailableCount,
      },
      recommendedNextStep:
        "Review items marked ⚠ or ✕ before bidding. Ensure all mandatory supporting documents are certified by your Chartered Accountant.",
      provenance: {
        providerName: this.name,
        mode: "openai",
        isLiveAI: true,
        isDemoData: false,
      },
      documentCoverage: chunkedContext
        ? (() => {
            const includedSet = new Set(chunkedContext.includedPages);
            const omittedPages: number[] = [];
            for (let p = 1; p <= chunkedContext.totalPages; p++) {
              if (!includedSet.has(p)) {
                omittedPages.push(p);
              }
            }
            return {
              totalPages: chunkedContext.totalPages,
              includedPages: chunkedContext.includedPages,
              omittedPages,
              isTruncated: chunkedContext.isTruncated,
              analyzedChars: chunkedContext.totalChars,
            };
          })()
        : undefined,
    };
  }
}
