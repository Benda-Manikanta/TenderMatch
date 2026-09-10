import {
  CompanyProfile,
  CriterionStatus,
  ExtractedRequirement,
  TenderDocumentAnalysis,
  ComparisonItem,
} from "@/types";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { getAnalysisTemplateForTender } from "@/data/mockAnalyses";

// Helper to evaluate a financial requirement against profile
function evaluateFinancialReq(
  req: { id: string; requirement: string; extractedValue: string; sourceReference: string },
  minCrores: number,
  profile: CompanyProfile | null
): ExtractedRequirement {
  if (!profile || !profile.annualTurnover) {
    return {
      ...req,
      category: "financial",
      companyValue: "Not provided in profile",
      status: "not_available",
      explanation: "Turnover not available in company profile. Compare your audited P&L against the tender threshold.",
    };
  }

  // Determine estimated profile turnover
  const turnoverText = profile.annualTurnover;
  let profileEstCrores = 2.0;
  if (turnoverText.includes("Under ₹50 Lakhs")) profileEstCrores = 0.3;
  else if (turnoverText.includes("₹50 Lakhs - ₹1 Crore")) profileEstCrores = 0.8;
  else if (turnoverText.includes("₹1 Crore - ₹5 Crore")) profileEstCrores = 3.0;
  else if (turnoverText.includes("₹5 Crore - ₹15 Crore")) profileEstCrores = 10.0;
  else if (turnoverText.includes("₹15 Crore - ₹50 Crore")) profileEstCrores = 30.0;
  else if (turnoverText.includes("Above ₹50 Crore")) profileEstCrores = 75.0;

  if (profileEstCrores >= minCrores) {
    return {
      ...req,
      category: "financial",
      companyValue: turnoverText,
      status: "matched",
      explanation: `Your declared turnover range (${turnoverText}) appears to comfortably satisfy the extracted requirement. Verify against the tender's mandated 3-year audited financial statements.`,
    };
  } else if (profileEstCrores >= minCrores * 0.7) {
    return {
      ...req,
      category: "financial",
      companyValue: turnoverText,
      status: "review",
      explanation: `Your declared turnover (${turnoverText}) is close to the threshold (${req.extractedValue}). Check whether MSE turnover exemptions, consortium bidding, or joint ventures are allowed.`,
    };
  } else {
    return {
      ...req,
      category: "financial",
      companyValue: turnoverText,
      status: "not_matched",
      explanation: `Declared turnover (${turnoverText}) appears to fall below the extracted requirement (${req.extractedValue}). Check if consortium participation is permitted.`,
    };
  }
}

// Helper to evaluate experience requirement against profile
function evaluateExperienceReq(
  req: { id: string; requirement: string; extractedValue: string; sourceReference: string },
  minYears: number,
  profile: CompanyProfile | null
): ExtractedRequirement {
  if (!profile || !profile.yearsInBusiness) {
    return {
      ...req,
      category: "experience",
      companyValue: "Not provided in profile",
      status: "not_available",
      explanation: "Years in business not declared in company profile. Project completion certificates must be verified.",
    };
  }

  const expText = profile.yearsInBusiness;
  let expYears = 3;
  if (expText.includes("Less than 1 year")) expYears = 0.5;
  else if (expText.includes("1 - 3 years")) expYears = 2;
  else if (expText.includes("3 - 5 years")) expYears = 4;
  else if (expText.includes("5 - 10 years")) expYears = 7;
  else if (expText.includes("More than 10 years")) expYears = 12;

  if (req.extractedValue.includes("Similar")) {
    // Project-specific experience requirement
    return {
      ...req,
      category: "experience",
      companyValue: `${expText} tenure`,
      status: "review",
      explanation: `Your company has operated for ${expText}. However, the document requires specific project-level completion certificates from government/PSU clients.`,
    };
  }

  if (expYears >= minYears) {
    return {
      ...req,
      category: "experience",
      companyValue: expText,
      status: "matched",
      explanation: `Your reported business tenure (${expText}) appears to meet the extracted requirement. Prepare client completion certificates.`,
    };
  } else if (expYears >= minYears - 1) {
    return {
      ...req,
      category: "experience",
      companyValue: expText,
      status: "review",
      explanation: `Your reported tenure (${expText}) is close to the threshold (${minYears} years). Check whether DPIIT Startup or MSME past track record exemptions apply.`,
    };
  } else {
    return {
      ...req,
      category: "experience",
      companyValue: expText,
      status: "not_matched",
      explanation: `Declared business tenure (${expText}) does not appear to meet the stated minimum experience of ${minYears} years.`,
    };
  }
}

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

  const docName = fileName && fileName.trim() ? fileName : `${tender.tenderNumber.replace(/[\/\s]/g, "-")}-RFP.pdf`;

  // 1. Process Financial Requirements
  const financialRequirements: ExtractedRequirement[] = template.financialRequirements.map((r) =>
    evaluateFinancialReq(r, tender.requiredTurnoverMinCrores, profile)
  );

  // 2. Process Experience Requirements
  const experienceRequirements: ExtractedRequirement[] = template.experienceRequirements.map((r) =>
    evaluateExperienceReq(r, tender.requiredExperienceYears, profile)
  );

  // 3. Process Technical Requirements
  const technicalRequirements: ExtractedRequirement[] = template.technicalRequirements.map((r) => {
    if (!profile) {
      return {
        ...r,
        category: "technical",
        companyValue: "Profile pending",
        status: "not_available" as CriterionStatus,
        explanation: "Technical capabilities not verified against profile.",
      };
    }
    const hasServiceMatch =
      profile.servicesOffered &&
      profile.servicesOffered.toLowerCase().includes(tender.category.toLowerCase().split(" ")[0]);
    return {
      ...r,
      category: "technical",
      companyValue: profile.servicesOffered ? profile.servicesOffered.slice(0, 50) + "..." : "Not specified",
      status: (hasServiceMatch ? "matched" : "review") as CriterionStatus,
      explanation: hasServiceMatch
        ? "Your listed technical services appear aligned with scope deliverables. Confirm specific technical team certifications."
        : "Requires verification of technical team CVs, certifications, and delivery capacity.",
    };
  });

  // 4. Process Certification Requirements
  const certificationRequirements: ExtractedRequirement[] = template.certificationRequirements.map((r) => {
    if (!profile || !profile.certifications || profile.certifications.length === 0) {
      return {
        ...r,
        category: "certification",
        companyValue: "None declared",
        status: "not_available" as CriterionStatus,
        explanation: "No government certifications declared in company profile.",
      };
    }

    const held = profile.certifications.some((c) =>
      c.toLowerCase().includes(r.extractedValue.toLowerCase()) ||
      r.extractedValue.toLowerCase().includes(c.toLowerCase())
    );

    return {
      ...r,
      category: "certification",
      companyValue: held ? `Holds ${r.extractedValue}` : "Not listed in profile",
      status: (held ? "matched" : "review") as CriterionStatus,
      explanation: held
        ? `Your profile lists ${r.extractedValue}. Ensure the license/certificate is valid as on tender submission date.`
        : `Extracted requirement for ${r.extractedValue} was not found in your profile. Verify whether it is mandatory or if MSME equivalent is accepted.`,
    };
  });

  // 5. Process Legal Requirements
  const legalRegistrationRequirements: ExtractedRequirement[] = template.legalRegistrationRequirements.map((r) => {
    if (!profile) {
      return {
        ...r,
        category: "legal",
        companyValue: "Not verified",
        status: "review" as CriterionStatus,
        explanation: "Standard statutory condition; verify incorporation and GST filing status.",
      };
    }

    const hasGST = profile.certifications?.some((c) => c.toLowerCase().includes("gst")) ?? false;
    const isIncorporation = r.id.includes("leg-001") || r.requirement.includes("incorporated");

    let status: CriterionStatus = "matched";
    let explanation = "Standard statutory document format required for bidding.";

    if (r.requirement.includes("GST") && !hasGST) {
      status = "review";
      explanation = "GST registration required. Ensure latest filing returns (GSTR-3B) are ready.";
    } else if (isIncorporation) {
      status = "matched";
      explanation = `Company (${profile.companyName}) registered in India. Prepare incorporation certificate.`;
    }

    return {
      ...r,
      category: "legal",
      companyValue: profile.companyName,
      status,
      explanation,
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
  const notAvailableCount = allExtracted.filter((r) => r.status === "not_available").length;

  // Build Side-by-Side Comparison
  const sideBySideComparison: ComparisonItem[] = [
    {
      id: "comp-turnover",
      requirementName: "Annual Turnover",
      tenderRequires: tender.requiredTurnover,
      yourProfile: profile?.annualTurnover || "Not configured",
      status: financialRequirements[0]?.status || "review",
      sourceReference: financialRequirements[0]?.sourceReference || "Section 3 — Clause 3.1",
    },
    {
      id: "comp-experience",
      requirementName: "Experience Tenure",
      tenderRequires: tender.requiredExperience,
      yourProfile: profile?.yearsInBusiness || "Not configured",
      status: experienceRequirements[0]?.status || "review",
      sourceReference: experienceRequirements[0]?.sourceReference || "Section 4 — Clause 4.1",
    },
    {
      id: "comp-domain",
      requirementName: "Industry / Category",
      tenderRequires: tender.category,
      yourProfile: profile?.industry || "Not configured",
      status: profile?.industry === tender.category ? "matched" : "review",
      sourceReference: "Tender Overview, Clause 1.1",
    },
    {
      id: "comp-certs",
      requirementName: "Mandatory Certifications",
      tenderRequires: tender.requiredCertifications.slice(0, 2).join(", "),
      yourProfile: profile?.certifications?.slice(0, 2).join(", ") || "None declared",
      status: certificationRequirements[0]?.status || "review",
      sourceReference: certificationRequirements[0]?.sourceReference || "Section 3 — Statutory Certifications",
    },
    {
      id: "comp-location",
      requirementName: "Operating Region",
      tenderRequires: tender.location,
      yourProfile: profile?.operatingStates?.join(", ") || profile?.businessLocation || "Open",
      status:
        (profile?.operatingStates || []).some((s) => s.toLowerCase().includes("pan-india")) ||
        (profile?.operatingStates || []).some((s) => tender.location.toLowerCase().includes(s.toLowerCase()))
          ? "matched"
          : "review",
      sourceReference: "Schedule of Delivery / Location Scope",
    },
  ];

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
    overallReviewStatus: notMatchedCount > 0 ? "High Review Gaps" : reviewCount > 2 ? "Review Required" : "Potential Match",
    statusSummary:
      "Your profile appears to match several stated requirements, but some requirements require document-level verification against official Gazette notices and issuing authority bidding documents.",
    tenderSummary: template.tenderSummary,
    financialRequirements,
    experienceRequirements,
    technicalRequirements,
    certificationRequirements,
    legalRegistrationRequirements,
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
