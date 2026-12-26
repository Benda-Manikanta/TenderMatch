import {
  CompanyProfile,
  ExtractedRequirement,
  TenderDocumentAnalysis,
  ComparisonItem,
} from "@/types";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { getAnalysisTemplateForTender } from "@/data/mockAnalyses";
import {
  evaluateCertificationRequirement,
  evaluateCertificationSet,
  evaluateExperienceRequirement,
  evaluateFinancialRequirement,
  evaluateIndustryMatch,
  evaluateLegalRequirement,
  evaluateLocationMatch,
  evaluateTechnicalRequirement,
} from "@/lib/eligibility";

export function analyzeTenderDocument(
  tenderId: string,
  fileName?: string,
  profile: CompanyProfile | null = null
): TenderDocumentAnalysis {
  const tender = MOCK_TENDERS.find((t) => t.id === tenderId) || MOCK_TENDERS[0];
  const template = getAnalysisTemplateForTender(
    tender.id,
    tender.title,
    tender.category,
    tender.location,
    tender.requiredTurnover,
    tender.requiredExperience,
    tender.requiredCertifications,
    tender.emdAmount,
    tender.closingDate
  );

  const docName =
    fileName && fileName.trim()
      ? fileName
      : `${tender.tenderNumber.replace(/[\/\s]/g, "-")}-RFP.pdf`;

  // 1. Process Financial Requirements (numerical turnover comparison vs non-turnover metrics)
  const financialRequirements: ExtractedRequirement[] =
    template.financialRequirements.map((r, idx) => {
      const res = evaluateFinancialRequirement(
        {
          requirementText: r.requirement,
          extractedValue: r.extractedValue,
          fallbackTurnoverMinCrores:
            idx === 0 && /\bturnover\b/i.test(r.requirement)
              ? tender.requiredTurnoverMinCrores
              : undefined,
        },
        profile
      );
      return {
        ...r,
        category: "financial",
        companyValue: res.companyValue,
        status: res.status,
        explanation: res.explanation,
      };
    });

  // 2. Process Experience Requirements (tenure years + project-specific work-order thresholds)
  const experienceRequirements: ExtractedRequirement[] =
    template.experienceRequirements.map((r, idx) => {
      const res = evaluateExperienceRequirement(
        {
          requirementText: r.requirement,
          extractedValue: r.extractedValue,
          fallbackExperienceYears:
            idx === 0 ? tender.requiredExperienceYears : undefined,
        },
        profile
      );
      return {
        ...r,
        category: "experience",
        companyValue: res.companyValue,
        status: res.status,
        explanation: res.explanation,
      };
    });

  // 3. Process Technical Requirements
  const technicalRequirements: ExtractedRequirement[] =
    template.technicalRequirements.map((r) => {
      const res = evaluateTechnicalRequirement(
        {
          requirementText: r.requirement,
          extractedValue: r.extractedValue,
          tenderCategory: tender.category,
        },
        profile
      );
      return {
        ...r,
        category: "technical",
        companyValue: res.companyValue,
        status: res.status,
        explanation: res.explanation,
      };
    });

  // 4. Process Certification Requirements
  const certificationRequirements: ExtractedRequirement[] =
    template.certificationRequirements.map((r) => {
      const res = evaluateCertificationRequirement(
        {
          requirementText: r.requirement,
          extractedValue: r.extractedValue,
        },
        profile
      );
      return {
        ...r,
        category: "certification",
        companyValue: res.companyValue,
        status: res.status,
        explanation: res.explanation,
      };
    });

  // 5. Process Legal Requirements
  const legalRegistrationRequirements: ExtractedRequirement[] =
    template.legalRegistrationRequirements.map((r) => {
      const res = evaluateLegalRequirement(
        {
          requirementText: r.requirement,
          extractedValue: r.extractedValue,
        },
        profile
      );
      return {
        ...r,
        category: "legal",
        companyValue: res.companyValue,
        status: res.status,
        explanation: res.explanation,
      };
    });

  // All extracted requirements combined
  const allExtracted: ExtractedRequirement[] = [
    ...financialRequirements,
    ...experienceRequirements,
    ...technicalRequirements,
    ...certificationRequirements,
    ...legalRegistrationRequirements,
  ];

  // Calculate summary counts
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
  const industryEval = evaluateIndustryMatch(tender.category, profile);
    const locationEval = evaluateLocationMatch(tender.location, profile);
  const certSetEval = evaluateCertificationSet(
    tender.requiredCertifications,
    profile
  );

  // Geographical Demo Metadata Item (clearly labeled as Demo Catalog Scope, never PDF extraction)
  const geographicalRequirements: ExtractedRequirement[] = [
    {
      id: `geo-${tender.id}-demo`,
      category: "geographical",
      requirement: `Demo catalog deployment jurisdiction: ${tender.location}`,
      extractedValue: tender.location,
      companyValue:
        profile?.operatingStates?.join(", ") ||
        profile?.businessLocation ||
        "Not configured",
      status: locationEval.status,
      explanation: `${locationEval.explanation} (Derived from demo catalog metadata rather than PDF text extraction.)`,
      sourceReference: "Demo Catalog Metadata (Mock Mode)",
    },
  ];

  // Side-by-Side Comparison
  const sideBySideComparison: ComparisonItem[] = [
    {
      id: "comp-turnover",
      requirementName: "Annual Turnover",
      tenderRequires: tender.requiredTurnover,
      yourProfile: profile?.annualTurnover || "Not configured",
      status: turnoverSummaryReq?.status || "not_available",
      sourceReference:
        turnoverSummaryReq?.sourceReference || "Section 3 — Clause 3.1",
    },
    {
      id: "comp-experience",
      requirementName: "Experience Tenure",
      tenderRequires: tender.requiredExperience,
      yourProfile: profile?.yearsInBusiness || "Not configured",
      status: experienceSummaryReq?.status || "not_available",
      sourceReference:
        experienceSummaryReq?.sourceReference || "Section 4 — Clause 4.1",
    },
    {
      id: "comp-domain",
      requirementName: "Industry / Category",
      tenderRequires: tender.category,
      yourProfile: profile?.industry || "Not configured",
      status: industryEval.status,
      sourceReference: "Tender Overview, Clause 1.1",
    },
    {
      id: "comp-certs",
      requirementName: "Mandatory Certifications",
      tenderRequires: tender.requiredCertifications.slice(0, 2).join(", "),
      yourProfile: profile?.certifications?.slice(0, 2).join(", ") || "None declared",
      status: certSetEval.status,
      sourceReference:
        certificationRequirements[0]?.sourceReference ||
        "Section 3 — Statutory Certifications",
    },
    {
      id: "comp-location",
      requirementName: "Operating Region",
      tenderRequires: tender.location,
      yourProfile:
        profile?.operatingStates?.join(", ") ||
        profile?.businessLocation ||
        "Not configured",
      status: locationEval.status,
      sourceReference: "Schedule of Delivery / Location Scope",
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
    id: `analysis-${tender.id}`,
    tenderId: tender.id,
    tenderTitle: tender.title,
    documentName: docName,
    documentSizeFormatted: "2.4 MB PDF",
    analyzedAt: new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    overallReviewStatus,
    statusSummary:
      "Your profile appears to match several stated requirements, but some requirements require document-level verification against official Gazette notices and issuing authority bidding documents.",
    tenderSummary: template.tenderSummary,
    financialRequirements,
    experienceRequirements,
    technicalRequirements,
    certificationRequirements,
    legalRegistrationRequirements,
    geographicalRequirements,
    requiredDocuments: template.requiredDocuments,
    importantDates: template.importantDates,
    feesAndEMD: template.feesAndEMD,
    riskFlags: template.riskFlags,
    sideBySideComparison,
    summaryCounts: {
      totalIdentified: allExtracted.length,
      matchedCount,
      reviewCount,
      notMatchedCount,
      notAvailableCount,
    },
    recommendedNextStep:
      "Review the requirements marked ⚠ before deciding whether to bid. Ensure all mandatory supporting documents are audited by your CA.",
  };
}
