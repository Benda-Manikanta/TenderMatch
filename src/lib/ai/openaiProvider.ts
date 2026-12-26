import {
  TenderDocumentAnalysis,
  ExtractedRequirement,
  ComparisonItem,
  CriterionStatus,
  CompanyProfile,
} from "@/types";
import { DocumentAnalysisInput, DocumentAnalysisProvider } from "./types";
import { extractPdfText } from "@/lib/document/pdfExtractor";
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
  evaluateIndustryMatch,
  evaluateLegalRequirement,
  evaluateLocationMatch,
  evaluateTechnicalRequirement,
} from "@/lib/eligibility";

/**
 * Real AI Document Analysis Provider using OpenAI.
 * Executes server-side only. Never touches client code.
 *
 * Stage 1: Extracts factual criteria and citations from PDF text via GPT-4o-mini.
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
      throw new Error(
        "Live AI analysis is not configured for this environment (AI_API_KEY missing). Please configure AI_API_KEY in your server environment or set DOCUMENT_ANALYSIS_PROVIDER=mock for prototype mode."
      );
    }
    return key.trim();
  }

  async analyzeDocument(input: DocumentAnalysisInput): Promise<TenderDocumentAnalysis> {
    const apiKey = this.getApiKey();
    const { tenderId, document, profile, metadata, onProgress } = input;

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

    // 2. Intelligent Context Chunking & Prioritization
    const chunkedContext = buildTenderAnalysisContext(extractedPdf);
    const tenderTitle = (metadata?.tenderTitle as string) || "Public Procurement Tender";
    const category =
      (metadata?.tenderCategory as string) ||
      (metadata?.category as string) ||
      profile?.industry ||
      "General";
    const tenderLocation = (metadata?.tenderLocation as string) || "";

    // 3. Stage 1: OpenAI Structured Extraction
    onProgress?.("analyzing");
    const model = process.env.AI_MODEL || "gpt-4o-mini";
    const promptText = buildExtractionUserPrompt(
      tenderTitle,
      category,
      chunkedContext.contextText
    );

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45000); // 45s timeout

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
          messages: [
            { role: "system", content: TENDER_ANALYSIS_SYSTEM_PROMPT },
            { role: "user", content: promptText },
          ],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorDetails = "";
        try {
          const errJson = await response.json();
          errorDetails = errJson.error?.message || response.statusText;
        } catch {
          errorDetails = response.statusText;
        }

        if (response.status === 401) {
          throw new Error(
            "AI Provider authentication failed. Please verify the server-side AI_API_KEY configuration."
          );
        } else if (response.status === 429) {
          throw new Error(
            "AI Provider rate limit or quota exceeded. Please try again later."
          );
        } else {
          throw new Error(`AI Provider returned error ${response.status}: ${errorDetails}`);
        }
      }

      const completion = await response.json();
      const content = completion.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("AI provider returned an empty completion response.");
      }

      // Record token usage and estimated cost
      const usage = completion.usage;
      const promptTokens = usage?.prompt_tokens || 0;
      const completionTokens = usage?.completion_tokens || 0;
      totalTokens = usage?.total_tokens || 0;
      const approxCostUSD = (promptTokens * 0.15 + completionTokens * 0.6) / 1000000;
      console.log(
        `[TenderMatch OpenAI] Token Usage: ${totalTokens} total tokens (prompt: ${promptTokens}, completion: ${completionTokens}), estimated cost: $${approxCostUSD.toFixed(5)}`
      );

      rawFacts = JSON.parse(content) as ExtractedTenderFacts;
    } catch (apiErr: unknown) {
      clearTimeout(timeoutId);
      if (apiErr instanceof Error && apiErr.name === "AbortError") {
        throw new Error("AI document extraction request timed out after 45 seconds.");
      }
      throw apiErr;
    }

    // 4. Stage 2: Compare Extracted Facts with Company Profile using shared helpers
    const analyzed = this.evaluateEligibility(
      tenderId,
      document.name,
      rawFacts,
      profile,
      tenderTitle,
      category,
      tenderLocation,
      totalTokens,
      chunkedContext
    );

    // 5. Schema Validation Check
    const validation = validateDocumentAnalysis(analyzed);
    if (!validation.valid || !validation.data) {
      console.error("[OpenAI Provider] Schema validation failed:", validation.errors);
      throw new Error(
        `AI extraction output failed schema validation: ${validation.errors?.join("; ")}`
      );
    }

    return validation.data;
  }

  /**
   * Stage 2 Evaluation: Compares factual extraction against company profile.
   * Performs genuine numerical comparisons via shared helpers and produces
   * conservative REVIEW / NOT_AVAILABLE statuses when evidence is insufficient.
   */
  private evaluateEligibility(
    tenderId: string,
    docName: string,
    facts: ExtractedTenderFacts,
    profile: CompanyProfile | null | undefined,
    fallbackTitle: string,
    tenderCategory: string,
    tenderLocation: string,
    totalTokens?: number,
    chunkedContext?: ChunkedAnalysisContext
  ): TenderDocumentAnalysis {
    // 1. Evaluate Financial Requirements
    const financialRequirements: ExtractedRequirement[] = (
      facts.financialRequirements || []
    ).map((item, idx) => {
      const outcome = evaluateFinancialRequirement(
        {
          requirementText: item.requirement,
          extractedValue: item.extractedValue,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      return {
        id: item.id || `fin-${idx + 1}`,
        category: "financial",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: item.sourceReference || "Financial Eligibility Clause",
      };
    });

    // 2. Evaluate Experience Requirements (tenure + project-specific work order values)
    const experienceRequirements: ExtractedRequirement[] = (
      facts.experienceRequirements || []
    ).map((item, idx) => {
      const outcome = evaluateExperienceRequirement(
        {
          requirementText: item.requirement,
          extractedValue: item.extractedValue,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      return {
        id: item.id || `exp-${idx + 1}`,
        category: "experience",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: item.sourceReference || "Experience Eligibility Clause",
      };
    });

    // 3. Evaluate Technical Requirements
    const technicalRequirements: ExtractedRequirement[] = (
      facts.technicalRequirements || []
    ).map((item, idx) => {
      const outcome = evaluateTechnicalRequirement(
        {
          requirementText: item.requirement,
          extractedValue: item.extractedValue,
          tenderCategory,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      return {
        id: item.id || `tech-${idx + 1}`,
        category: "technical",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: item.sourceReference || "Technical Schedule",
      };
    });

    // 4. Evaluate Certification Requirements
    const certificationRequirements: ExtractedRequirement[] = (
      facts.certificationRequirements || []
    ).map((item, idx) => {
      const outcome = evaluateCertificationRequirement(
        {
          requirementText: item.requirement,
          extractedValue: item.extractedValue,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      return {
        id: item.id || `cert-${idx + 1}`,
        category: "certification",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: item.sourceReference || "Statutory Certificates",
      };
    });

    // 5. Evaluate Legal Requirements
    const legalRegistrationRequirements: ExtractedRequirement[] = (
      facts.legalRequirements || []
    ).map((item, idx) => {
      const outcome = evaluateLegalRequirement(
        {
          requirementText: item.requirement,
          extractedValue: item.extractedValue,
          isAmbiguous: item.isAmbiguous,
          hasConflict: item.hasConflict,
        },
        profile
      );
      return {
        id: item.id || `leg-${idx + 1}`,
        category: "legal",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: outcome.companyValue,
        status: outcome.status,
        explanation: outcome.explanation,
        sourceReference: item.sourceReference || "Instructions to Bidders (ITB)",
      };
    });

    // Compute Summary Counts
    const allExtracted = [
      ...financialRequirements,
      ...experienceRequirements,
      ...technicalRequirements,
      ...certificationRequirements,
      ...legalRegistrationRequirements,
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
    const locationEval = evaluateLocationMatch(tenderLocation, profile);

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

    // Build Side-by-Side Comparison
    const sideBySideComparison: ComparisonItem[] = [
      {
        id: "comp-turnover",
        requirementName: "Annual Turnover",
        tenderRequires:
          turnoverSummaryReq?.extractedValue || "Refer to document",
        yourProfile: profile?.annualTurnover || "Not provided",
        status: turnoverSummaryReq?.status || "not_available",
        sourceReference:
          turnoverSummaryReq?.sourceReference || "Financial Criteria",
      },
      {
        id: "comp-experience",
        requirementName: "Experience Tenure",
        tenderRequires:
          experienceSummaryReq?.extractedValue || "Refer to document",
        yourProfile: profile?.yearsInBusiness || "Not provided",
        status: experienceSummaryReq?.status || "not_available",
        sourceReference:
          experienceSummaryReq?.sourceReference || "Experience Criteria",
      },
      {
        id: "comp-domain",
        requirementName: "Industry Scope",
        tenderRequires:
          tenderCategory && tenderCategory !== "General"
            ? `${tenderCategory}${facts.issuingAuthority ? ` (${facts.issuingAuthority})` : ""}`
            : facts.issuingAuthority || "Public Sector Procurement",
        yourProfile: profile?.industry || "Not provided",
        status: industryEval.status,
        sourceReference: "Tender Overview",
      },
      {
        id: "comp-certs",
        requirementName: "Statutory Certifications",
        tenderRequires:
          certificationRequirements
            .slice(0, 2)
            .map((c) => c.extractedValue)
            .filter(Boolean)
            .join(", ") || "Refer to document",
        yourProfile: profile?.certifications?.slice(0, 2).join(", ") || "None declared",
        status: aggregateCertStatus,
        sourceReference:
          certificationRequirements[0]?.sourceReference || "Certifications",
      },
      {
        id: "comp-location",
        requirementName: "Operating Location",
        tenderRequires: tenderLocation || "Refer to tender document",
        yourProfile:
          profile?.operatingStates?.join(", ") ||
          profile?.businessLocation ||
          "Not provided",
        status: locationEval.status,
        sourceReference: "Schedule of Requirements",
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
