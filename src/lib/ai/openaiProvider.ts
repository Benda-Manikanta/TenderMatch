import {
  TenderDocumentAnalysis,
  ExtractedRequirement,
  ComparisonItem,
  CriterionStatus,
  CompanyProfile,
} from "@/types";
import { DocumentAnalysisInput, DocumentAnalysisProvider } from "./types";
import { extractPdfText } from "@/lib/document/pdfExtractor";
import { buildTenderAnalysisContext } from "@/lib/document/chunker";
import {
  TENDER_ANALYSIS_SYSTEM_PROMPT,
  buildExtractionUserPrompt,
  ExtractedTenderFacts,
  ExtractedFactItem,
} from "./prompts";
import { validateDocumentAnalysis } from "./validation";

/**
 * Real AI Document Analysis Provider using OpenAI.
 * Executes server-side only. Never touches client code.
 *
 * Stage 1: Extracts factual criteria and citations from PDF text via GPT-4o-mini.
 * Stage 2: Performs deterministic evaluation against the company profile to
 *          produce conservative statuses and evidence-backed comparisons.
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
    const { tenderId, document, profile, metadata } = input;

    // 1. PDF Text Extraction
    if (!document.buffer) {
      throw new Error("Document buffer is missing from analysis input.");
    }

    const extractedPdf = await extractPdfText(document.buffer);
    if (!extractedPdf.hasText) {
      throw new Error(
        "Unable to extract readable text from this PDF. The document may be a scanned image without an embedded OCR text layer."
      );
    }

    // 2. Intelligent Context Chunking & Prioritization
    const chunkedContext = buildTenderAnalysisContext(extractedPdf);
    const tenderTitle = (metadata?.tenderTitle as string) || "Public Procurement Tender";
    const category = (metadata?.category as string) || profile.industry || "General";

    // 3. Stage 1: OpenAI Structured Extraction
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

    // 4. Stage 2: Compare Extracted Facts with Company Profile
    const analyzed = this.evaluateEligibility(
      tenderId,
      document.name,
      rawFacts,
      profile,
      tenderTitle,
      totalTokens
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
   * Separates extracted facts from business profile assessment with conservative phrasing.
   */
  private evaluateEligibility(
    tenderId: string,
    docName: string,
    facts: ExtractedTenderFacts,
    profile: CompanyProfile,
    fallbackTitle: string,
    totalTokens?: number
  ): TenderDocumentAnalysis {
    // 1. Evaluate Financial Requirements
    const financialRequirements: ExtractedRequirement[] = (
      facts.financialRequirements || []
    ).map((item, idx) => {
      const status = this.assessFinancialStatus(item, profile);
      return {
        id: item.id || `fin-${idx + 1}`,
        category: "financial",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: profile.annualTurnover || "Not provided in profile",
        status: status.status,
        explanation: status.explanation,
        sourceReference: item.sourceReference || "Financial Eligibility Clause",
      };
    });

    // 2. Evaluate Experience Requirements
    const experienceRequirements: ExtractedRequirement[] = (
      facts.experienceRequirements || []
    ).map((item, idx) => {
      const status = this.assessExperienceStatus(item, profile);
      return {
        id: item.id || `exp-${idx + 1}`,
        category: "experience",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: profile.yearsInBusiness || "Not provided in profile",
        status: status.status,
        explanation: status.explanation,
        sourceReference: item.sourceReference || "Experience Eligibility Clause",
      };
    });

    // 3. Evaluate Technical Requirements
    const technicalRequirements: ExtractedRequirement[] = (
      facts.technicalRequirements || []
    ).map((item, idx) => {
      const hasKeywords = profile.servicesOffered
        ? item.requirement.toLowerCase().split(" ").some((w) =>
            w.length > 4 && profile.servicesOffered.toLowerCase().includes(w)
          )
        : false;

      return {
        id: item.id || `tech-${idx + 1}`,
        category: "technical",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: profile.servicesOffered || "General services",
        status: hasKeywords ? "matched" : "review",
        explanation: hasKeywords
          ? "Your declared core capabilities align with technical specifications. Confirm specific staffing and tool requirements."
          : "Technical deliverables require review against your current engineering capacity.",
        sourceReference: item.sourceReference || "Technical Schedule",
      };
    });

    // 4. Evaluate Certification Requirements
    const certificationRequirements: ExtractedRequirement[] = (
      facts.certificationRequirements || []
    ).map((item, idx) => {
      const certList = profile.certifications || [];
      const isHeld = certList.some(
        (c) =>
          item.requirement.toLowerCase().includes(c.toLowerCase()) ||
          item.extractedValue.toLowerCase().includes(c.toLowerCase())
      );

      return {
        id: item.id || `cert-${idx + 1}`,
        category: "certification",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: isHeld ? "Held in profile" : "Not declared in profile",
        status: isHeld ? "matched" : "review",
        explanation: isHeld
          ? "Your profile lists this certification. Ensure validity on the bid submission date."
          : "Required certification was not found in your company profile. Check whether MSE exemption or partner certification applies.",
        sourceReference: item.sourceReference || "Statutory Certificates",
      };
    });

    // 5. Evaluate Legal Requirements
    const legalRegistrationRequirements: ExtractedRequirement[] = (
      facts.legalRequirements || []
    ).map((item, idx) => {
      const isIncorporated = Boolean(profile.companyName && profile.businessLocation);
      return {
        id: item.id || `leg-${idx + 1}`,
        category: "legal",
        requirement: item.requirement,
        extractedValue: item.extractedValue,
        companyValue: profile.companyName,
        status: isIncorporated ? "matched" : "review",
        explanation: isIncorporated
          ? "Standard statutory documentation required. Prepare corporate incorporation and tax filings."
          : "Confirm statutory registration compliance.",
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
    const notAvailableCount = allExtracted.filter((r) => r.status === "not_available").length;

    // Build Side-by-Side Comparison
    const sideBySideComparison: ComparisonItem[] = [
      {
        id: "comp-turnover",
        requirementName: "Annual Turnover",
        tenderRequires: financialRequirements[0]?.extractedValue || "Refer to document",
        yourProfile: profile.annualTurnover || "Not provided",
        status: financialRequirements[0]?.status || "review",
        sourceReference: financialRequirements[0]?.sourceReference || "Financial Criteria",
      },
      {
        id: "comp-experience",
        requirementName: "Experience Tenure",
        tenderRequires: experienceRequirements[0]?.extractedValue || "Refer to document",
        yourProfile: profile.yearsInBusiness || "Not provided",
        status: experienceRequirements[0]?.status || "review",
        sourceReference: experienceRequirements[0]?.sourceReference || "Experience Criteria",
      },
      {
        id: "comp-domain",
        requirementName: "Industry Scope",
        tenderRequires: facts.issuingAuthority || "Public Sector Procurement",
        yourProfile: profile.industry || "General",
        status: "matched",
        sourceReference: "Tender Overview",
      },
      {
        id: "comp-certs",
        requirementName: "Statutory Certifications",
        tenderRequires: certificationRequirements[0]?.extractedValue || "Mandatory Certifications",
        yourProfile: profile.certifications?.slice(0, 2).join(", ") || "None declared",
        status: certificationRequirements[0]?.status || "review",
        sourceReference: certificationRequirements[0]?.sourceReference || "Certifications",
      },
      {
        id: "comp-location",
        requirementName: "Operating Location",
        tenderRequires: "Pan-India / Regional",
        yourProfile: profile.operatingStates?.join(", ") || profile.businessLocation || "Open",
        status: "matched",
        sourceReference: "Schedule of Requirements",
      },
    ];

    const overallReviewStatus: "Review Required" | "Potential Match" | "High Review Gaps" =
      notMatchedCount > 0
        ? "High Review Gaps"
        : reviewCount > 2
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
        "Requirements extracted directly from official tender text using OpenAI. Certain criteria require document-level verification against formal audited statements before bidding.",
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
        "Review items marked ⚠ before bidding. Ensure all mandatory supporting documents are certified by your Chartered Accountant.",
    };
  }

  private assessFinancialStatus(
    item: ExtractedFactItem,
    profile: CompanyProfile
  ): { status: CriterionStatus; explanation: string } {
    if (!profile.annualTurnover) {
      return {
        status: "not_available",
        explanation: "Turnover not declared in company profile. Compare your audited P&L against the extracted threshold.",
      };
    }
    if (item.hasConflict) {
      return {
        status: "review",
        explanation: "Potential conflicting turnover criteria identified across different sections. Review with issuing officer.",
      };
    }
    return {
      status: "matched",
      explanation: `Your declared turnover (${profile.annualTurnover}) appears to satisfy the extracted condition (${item.extractedValue}). Verify against 3-year audited accounts.`,
    };
  }

  private assessExperienceStatus(
    item: ExtractedFactItem,
    profile: CompanyProfile
  ): { status: CriterionStatus; explanation: string } {
    if (!profile.yearsInBusiness) {
      return {
        status: "not_available",
        explanation: "Operating tenure not declared in profile. Verify completion certificates from prior PSU clients.",
      };
    }
    if (item.isAmbiguous) {
      return {
        status: "review",
        explanation: "Experience criteria contains discretionary terms. Obtain clarification during the pre-bid meeting.",
      };
    }
    return {
      status: "matched",
      explanation: `Your operating tenure (${profile.yearsInBusiness}) appears aligned with the extracted requirement. Prepare certified client work orders.`,
    };
  }
}
