import {
  CompanyProfile,
  FilterOptions,
  MatchAnalysis,
  MatchCriterionBreakdown,
  MatchStatus,
  ProfileCompleteness,
  MissingProfileField,
  Tender,
} from "@/types";
import {
  evaluateCertificationSet,
  evaluateExperienceRequirement,
  evaluateIndustryMatch,
  evaluateLocationMatch,
  evaluateTurnoverRequirement,
} from "@/lib/eligibility";
import {
  getTenderLifecycleInfo,
  matchesLifecycleFilter,
} from "@/lib/tenderLifecycle";

/**
 * Canonical classification mapping from 0-100 score to MatchStatus.
 * - Strong Match: 80-100
 * - Potential Match: 60-79
 * - Needs Review: 50-59
 * - Low Match: Below 50
 */
export function classifyMatchScore(score: number): MatchStatus {
  if (score >= 80) return "Strong Match";
  if (score >= 60) return "Potential Match";
  if (score >= 50) return "Needs Review";
  return "Low Match";
}

export interface EvaluatedTender {
  tender: Tender;
  analysis: MatchAnalysis;
  score: number;
  status: MatchStatus;
}

export function evaluateAllTenders(
  tenders: Tender[],
  profile: CompanyProfile | null
): EvaluatedTender[] {
  return tenders.map((tender) => {
    const analysis = evaluateEligibility(tender, profile);
    return {
      tender,
      analysis,
      score: analysis.score,
      status: analysis.status,
    };
  });
}

export function matchesScoreRange(score: number, scoreRange: string): boolean {
  switch (scoreRange) {
    case "80_100":
      return score >= 80 && score <= 100;
    case "60_79":
      return score >= 60 && score <= 79;
    case "50_59":
      return score >= 50 && score <= 59;
    case "below_50":
      return score < 50;
    case "all":
    case "":
    default:
      return true;
  }
}

export function getAvailableTenderCategories(tenders: Tender[]): string[] {
  return Array.from(new Set(tenders.map((t) => t.category).filter(Boolean))).sort();
}

const KNOWN_INDIAN_REGIONS = [
  "Pan-India",
  "New Delhi",
  "Delhi NCR",
  "Maharashtra",
  "Karnataka",
  "Gujarat",
  "Haryana",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Rajasthan",
  "Madhya Pradesh",
];

/**
 * Derives filterable location options dynamically from the active tender list so
 * every tender can be located without relying on incomplete hardcoded lists.
 */
export function getAvailableTenderLocations(tenders: Tender[]): string[] {
  const options = new Set<string>();

  for (const tender of tenders) {
    const loc = (tender.location || "").trim();
    if (!loc) continue;

    const lower = loc.toLowerCase();
    let matchedKnown = false;
    for (const region of KNOWN_INDIAN_REGIONS) {
      if (lower.includes(region.toLowerCase())) {
        options.add(region);
        matchedKnown = true;
      }
    }

    if (!matchedKnown) {
      options.add(loc);
    }
  }

  return Array.from(options).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortTenders(
  items: EvaluatedTender[],
  filters: Partial<FilterOptions> & { referenceDate?: Date | string }
): EvaluatedTender[] {
  const {
    searchQuery = "",
    category = "",
    location = "",
    matchStatus = "",
    lifecycleStatus = "all",
    scoreRange = "all",
    worthReviewingOnly = false,
    sortBy = "best_match",
    referenceDate,
  } = filters;

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filterLoc = location.toLowerCase();

  return items
    .filter(({ tender, analysis, score, status }) => {
      if (trimmedQuery) {
        const matchTitle = tender.title.toLowerCase().includes(trimmedQuery);
        const matchOrg = tender.organization.toLowerCase().includes(trimmedQuery);
        const matchDesc = tender.description.toLowerCase().includes(trimmedQuery);
        const matchRef = tender.tenderNumber.toLowerCase().includes(trimmedQuery);
        if (!matchTitle && !matchOrg && !matchDesc && !matchRef) return false;
      }

      if (category && tender.category !== category) {
        return false;
      }

      if (filterLoc) {
        const tenderLoc = tender.location.toLowerCase();
        if (!tenderLoc.includes(filterLoc) && !filterLoc.includes(tenderLoc)) {
          return false;
        }
      }

      if (matchStatus && status !== matchStatus) {
        return false;
      }

      if (lifecycleStatus && lifecycleStatus !== "all") {
        const info = getTenderLifecycleInfo(tender, referenceDate);
        if (!matchesLifecycleFilter(info, lifecycleStatus)) {
          return false;
        }
      }

      if (!matchesScoreRange(score, scoreRange)) {
        return false;
      }

      if (worthReviewingOnly && !analysis.worthReviewing) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (sortBy === "best_match") {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        return (
          new Date(a.tender.closingDate).getTime() -
          new Date(b.tender.closingDate).getTime()
        );
      }
      if (sortBy === "closing_soon") {
        const infoA = getTenderLifecycleInfo(a.tender, referenceDate);
        const infoB = getTenderLifecycleInfo(b.tender, referenceDate);
        if (infoA.isPastDeadline !== infoB.isPastDeadline) {
          return infoA.isPastDeadline ? 1 : -1;
        }
        const timeA = new Date(a.tender.closingDate).getTime();
        const timeB = new Date(b.tender.closingDate).getTime();
        if (infoA.isPastDeadline && infoB.isPastDeadline) {
          return timeB - timeA;
        }
        return timeA - timeB;
      }
      if (sortBy === "highest_value") {
        return b.tender.estimatedValue - a.tender.estimatedValue;
      }
      if (sortBy === "lowest_value") {
        return a.tender.estimatedValue - b.tender.estimatedValue;
      }
      return 0;
    });
}

// Check Profile Completeness
export function calculateProfileCompleteness(
  profile: CompanyProfile | null
): ProfileCompleteness {
  if (!profile) {
    return {
      percentage: 0,
      missingFields: [
        { label: "Company Name", key: "companyName" },
        { label: "Primary Industry", key: "industry" },
        { label: "Headquarters Location", key: "businessLocation" },
        { label: "Annual Turnover", key: "annualTurnover" },
        { label: "Years in Business", key: "yearsInBusiness" },
        { label: "Team Size", key: "employeeCount" },
        { label: "Services / Products", key: "servicesOffered" },
        { label: "Operating States", key: "operatingStates" },
        { label: "Certifications", key: "certifications" },
        { label: "Company Description", key: "companyDescription" },
      ],
      isComplete: false,
    };
  }

  const missing: MissingProfileField[] = [];
  let totalScore = 0;

  if (profile.companyName && profile.companyName.trim()) totalScore += 10;
  else missing.push({ label: "Company Name", key: "companyName" });

  if (profile.industry) totalScore += 10;
  else missing.push({ label: "Primary Industry", key: "industry" });

  if (profile.businessLocation && profile.businessLocation.trim()) totalScore += 10;
  else missing.push({ label: "Headquarters Location", key: "businessLocation" });

  if (profile.annualTurnover) totalScore += 10;
  else missing.push({ label: "Annual Turnover", key: "annualTurnover" });

  if (profile.yearsInBusiness) totalScore += 10;
  else missing.push({ label: "Years in Business", key: "yearsInBusiness" });

  if (profile.employeeCount) totalScore += 10;
  else missing.push({ label: "Team Size", key: "employeeCount" });

  if (profile.servicesOffered && profile.servicesOffered.trim().length > 5) totalScore += 15;
  else missing.push({ label: "Services / Products Offered", key: "servicesOffered" });

  if (profile.operatingStates && profile.operatingStates.length > 0) totalScore += 10;
  else missing.push({ label: "Operating States / Regions", key: "operatingStates" });

  if (profile.certifications && profile.certifications.length > 0) totalScore += 10;
  else missing.push({ label: "Government Certifications", key: "certifications" });

  if (profile.companyDescription && profile.companyDescription.trim().length > 10) totalScore += 5;
  else missing.push({ label: "Company Description", key: "companyDescription" });

  return {
    percentage: Math.min(100, totalScore),
    missingFields: missing,
    isComplete: missing.length === 0,
  };
}

export function evaluateEligibility(
  tender: Tender,
  profile: CompanyProfile | null
): MatchAnalysis {
  // 1. BASELINE FALLBACK IF NO PROFILE CONFIGURED
  if (!profile) {
    const baselineCriteria: MatchCriterionBreakdown[] = [
      {
        id: "industry",
        name: "Industry & Category",
        status: "not_available",
        score: 12,
        maxScore: 25,
        explanation: "Industry not configured in company profile.",
        requirementValue: `Tender Category: ${tender.category}`,
      },
      {
        id: "turnover",
        name: "Annual Turnover",
        status: "not_available",
        score: 10,
        maxScore: 20,
        explanation: "Turnover information not available in company profile.",
        requirementValue: tender.requiredTurnover,
      },
      {
        id: "experience",
        name: "Experience & Track Record",
        status: "not_available",
        score: 8,
        maxScore: 15,
        explanation: "Experience information not available in profile.",
        requirementValue: tender.requiredExperience,
      },
      {
        id: "location",
        name: "Location / Jurisdiction",
        status: "review",
        score: 5,
        maxScore: 10,
        explanation: "Location requires verification against tender jurisdiction.",
        requirementValue: tender.location,
      },
      {
        id: "services",
        name: "Services & Scope Match",
        status: "not_available",
        score: 7,
        maxScore: 15,
        explanation: "No services or products listed in company profile.",
        requirementValue: tender.scopeOfWork.slice(0, 2).join("; "),
      },
      {
        id: "certifications",
        name: "Required Certifications",
        status: "not_available",
        score: 5,
        maxScore: 10,
        explanation: "No government certifications declared in company profile.",
        requirementValue: tender.requiredCertifications.join(", "),
      },
      {
        id: "employees",
        name: "Team Size & Capacity",
        status: "not_available",
        score: 3,
        maxScore: 5,
        explanation: "Team size not declared in profile.",
        requirementValue: "Operational capacity verification",
      },
    ];

    const defaultScore = baselineCriteria.reduce((sum, c) => sum + c.score, 0);
    const defaultStatus = classifyMatchScore(defaultScore);

    return {
      score: defaultScore,
      status: defaultStatus,
      summary: `No company profile configured yet; showing ${defaultScore}/100 (${defaultStatus}) baseline pending profile setup for ${tender.organization}.`,
      criteria: baselineCriteria,
      whyMatches: [
        "Open to all incorporated Indian commercial entities",
        tender.emdAmount.includes("Exempted")
          ? "MSME / Startup EMD exemption provisions available"
          : "Standard statutory bidding conditions apply",
      ],
      needsReview: [
        "Complete your company profile to calculate exact criteria scores",
        "Review clause-by-clause tender terms before submission",
      ],
      notMatched: ["Company profile details missing"],
      worthReviewing: defaultScore >= 75,
      verificationItems: [
        `Verify minimum turnover requirement: ${tender.requiredTurnover}`,
        `Verify required prior project experience: ${tender.requiredExperience}`,
        `Verify mandatory certifications: ${tender.requiredCertifications.join(", ")}`,
        `Verify EMD requirement: ${tender.emdAmount}`,
        `Verify submission deadline: ${tender.closingDate}`,
        `Verify required submission portal: ${tender.submissionPortal}`,
      ],
      whyWorthReviewing: [
        `Opportunity value: ${tender.estimatedValueFormatted}`,
        `Issuing authority: ${tender.organization}`,
      ],
      potentialConcerns: [
        "Profile not completed yet; scores reflect neutral baseline pending profile setup.",
      ],
    };
  }

  // -------------------------------------------------------------
  // 100-POINT TRANSPARENT SCORING ENGINE
  // -------------------------------------------------------------

  const criteriaBreakdown: MatchCriterionBreakdown[] = [];
  const whyMatches: string[] = [];
  const needsReview: string[] = [];
  const notMatched: string[] = [];
  const whyWorthReviewing: string[] = [];
  const potentialConcerns: string[] = [];

  // CRITERION 1: Industry / Category Relevance (Max 25 pts)
  const industryMatch = evaluateIndustryMatch(tender.category, profile);
  const isDirectIndustryMatch = industryMatch.relation === "direct";
  let industryScore = 0;

  if (industryMatch.status === "matched") {
    industryScore = 25;
    whyMatches.push("Industry matches primary tender scope");
    whyWorthReviewing.push(`Direct industry alignment with ${tender.category}`);
  } else if (industryMatch.status === "review") {
    industryScore = 14;
    needsReview.push(`Adjacent domain (${profile.industry} vs ${tender.category}); verify credentials`);
    potentialConcerns.push(`Tender requires ${tender.category} credentials; check if ${profile.industry} past contracts are accepted`);
  } else if (industryMatch.status === "not_available") {
    industryScore = 0;
    needsReview.push("Primary industry not specified in company profile");
    potentialConcerns.push("Primary industry missing from company profile");
  } else {
    industryScore = 0;
    notMatched.push(`Core industry differs (${profile.industry} vs ${tender.category})`);
    potentialConcerns.push(`Industry mismatch (${tender.category} required)`);
  }

  criteriaBreakdown.push({
    id: "industry",
    name: "Industry & Category",
    status: industryMatch.status,
    score: industryScore,
    maxScore: 25,
    explanation: industryMatch.explanation,
    profileValue: profile.industry || "Not specified",
    requirementValue: tender.category,
  });

  // CRITERION 2: Annual Turnover Requirement (Max 20 pts)
  const turnoverOutcome = evaluateTurnoverRequirement(
    {
      requirementText: tender.requiredTurnover,
      fallbackMinCrores: tender.requiredTurnoverMinCrores,
    },
    profile
  );
  let turnoverScore = 0;

  if (turnoverOutcome.status === "matched") {
    turnoverScore = 20;
    whyMatches.push("Turnover requirement appears satisfied");
    whyWorthReviewing.push(`Reported turnover (${profile.annualTurnover}) exceeds stated minimum threshold`);
  } else if (turnoverOutcome.status === "review") {
    turnoverScore = 10;
    needsReview.push("Turnover requirement overlaps your declared range or exemptions; verify audited CA figures");
    potentialConcerns.push("Turnover margin requires verification against 3-year audited financial certificates");
  } else if (turnoverOutcome.status === "not_available") {
    turnoverScore = 0;
    needsReview.push("Annual turnover not provided in company profile");
    potentialConcerns.push("Annual turnover missing from company profile");
  } else {
    turnoverScore = 0;
    notMatched.push(`Reported turnover (${profile.annualTurnover || "Not specified"}) is below mandated minimum`);
    potentialConcerns.push("Mandated turnover not met based on declared profile");
  }

  criteriaBreakdown.push({
    id: "turnover",
    name: "Annual Turnover",
    status: turnoverOutcome.status,
    score: turnoverScore,
    maxScore: 20,
    explanation: turnoverOutcome.explanation,
    profileValue: turnoverOutcome.companyValue,
    requirementValue: tender.requiredTurnover,
  });

  // CRITERION 3: Years of Business / Experience (Max 15 pts)
  const expOutcome = evaluateExperienceRequirement(
    {
      requirementText: tender.requiredExperience,
      fallbackExperienceYears: tender.requiredExperienceYears,
    },
    profile
  );
  let expScore = 0;

  if (expOutcome.status === "matched") {
    expScore = 15;
    whyMatches.push("Experience requirement appears satisfied");
    whyWorthReviewing.push(`Years in business (${profile.yearsInBusiness}) meets minimum experience`);
  } else if (expOutcome.status === "review") {
    expScore = 8;
    needsReview.push("Experience requirement needs verification; check incorporation date or Startup / MSME waivers");
    potentialConcerns.push("Required experience overlaps stated business tenure or needs project-level proof");
  } else if (expOutcome.status === "not_available") {
    expScore = 0;
    needsReview.push("Years in business not provided in company profile");
    potentialConcerns.push("Business experience missing from company profile");
  } else {
    expScore = 0;
    notMatched.push(`Years in business (${profile.yearsInBusiness || "Not specified"}) below mandated minimum tenure`);
    potentialConcerns.push("Experience requirement appears unmet based on current profile");
  }

  criteriaBreakdown.push({
    id: "experience",
    name: "Experience & Track Record",
    status: expOutcome.status,
    score: expScore,
    maxScore: 15,
    explanation: expOutcome.explanation,
    profileValue: expOutcome.companyValue,
    requirementValue: tender.requiredExperience,
  });

  // CRITERION 4: Location / Jurisdiction (Max 10 pts)
  const locMatch = evaluateLocationMatch(tender.location, profile);
  let locScore = 0;

  if (locMatch.status === "matched") {
    locScore = 10;
    whyMatches.push("Location appears compatible with operating states");
    whyWorthReviewing.push(`Execution jurisdiction (${tender.location}) aligns with your operating regions`);
  } else if (locMatch.status === "review") {
    locScore = 4;
    needsReview.push(`Location is outside primary declared states (${tender.location}); verify site presence terms`);
    potentialConcerns.push(`Tender in ${tender.location}; verify whether local branch office is mandatory`);
  } else {
    locScore = 0;
    needsReview.push("Operating location missing in company profile; verify tender jurisdiction");
  }

  criteriaBreakdown.push({
    id: "location",
    name: "Location / Jurisdiction",
    status: locMatch.status,
    score: locScore,
    maxScore: 10,
    explanation: locMatch.explanation,
    profileValue: (profile.operatingStates ?? []).join(", ") || profile.businessLocation || "Not specified",
    requirementValue: tender.location,
  });

  // CRITERION 5: Services & Products Relevance (Max 15 pts)
  let servicesScore = 0;
  let servicesStatus: "matched" | "review" | "not_matched" | "not_available" = "not_available";
  let servicesExplanation = "";

  if (!profile.servicesOffered || profile.servicesOffered.trim().length === 0) {
    servicesScore = 0;
    servicesStatus = "not_available";
    servicesExplanation = "No services or products listed in company profile.";
    needsReview.push("Add services/products to company profile to calculate exact scope match");
  } else {
    const servicesText = `${profile.servicesOffered} ${profile.companyDescription || ""}`.toLowerCase();
    const tenderText = `${tender.title} ${tender.description} ${tender.scopeOfWork.join(" ")}`.toLowerCase();

    // Check key vocabulary overlap
    const keywords = [
      "cloud", "software", "web", "app", "devops", "security", "cctv", "camera", "network",
      "solar", "civil", "construction", "hvac", "electrical", "maintenance", "refinery",
      "piping", "medical", "diagnostic", "hardware", "biometric", "gps", "fleet", "machining",
      "fasteners", "consulting", "logistics", "surveillance", "gis", "mapping"
    ];

    const matchingKeywords = keywords.filter(
      (kw) => servicesText.includes(kw) && tenderText.includes(kw)
    );

    if (matchingKeywords.length >= 2 || (isDirectIndustryMatch && matchingKeywords.length >= 1)) {
      servicesScore = 15;
      servicesStatus = "matched";
      servicesExplanation = `Your listed capabilities (${matchingKeywords.slice(0, 3).join(", ")}) align directly with key tender deliverables.`;
      whyMatches.push("Services appear directly relevant to scope of work");
      whyWorthReviewing.push("Listed company capabilities match primary tender scope deliverables");
    } else if (matchingKeywords.length === 1 || isDirectIndustryMatch) {
      servicesScore = 10;
      servicesStatus = "review";
      servicesExplanation = `Partial capability match on ${matchingKeywords.join(", ") || profile.industry}; review detailed Bill of Quantities (BoQ).`;
      needsReview.push("Services partially overlap with tender scope; verify specific technical deliverables");
    } else {
      servicesScore = 3;
      servicesStatus = "review";
      servicesExplanation = "Declared services do not explicitly contain keywords found in this tender's scope of work; inspect BoQ specifications.";
      needsReview.push("Listed services do not explicitly match required scope keywords");
    }
  }

  criteriaBreakdown.push({
    id: "services",
    name: "Services & Capabilities",
    status: servicesStatus,
    score: servicesScore,
    maxScore: 15,
    explanation: servicesExplanation,
    profileValue: profile.servicesOffered ? profile.servicesOffered.slice(0, 70) + "..." : "Not specified",
    requirementValue: tender.scopeOfWork[0] || tender.category,
  });

  // CRITERION 6: Required Certifications (Max 10 pts)
  const certEvaluation = evaluateCertificationSet(tender.requiredCertifications, profile);
  let certScore = 0;

  if (certEvaluation.status === "matched") {
    certScore = 10;
    whyMatches.push("Mandatory certifications appear fully satisfied");
    whyWorthReviewing.push("Holds all mandatory statutory registrations");
  } else if (certEvaluation.status === "review") {
    certScore = 6;
    const gaps = [
      ...certEvaluation.review,
      ...certEvaluation.missing,
      ...certEvaluation.unavailable,
    ];
    needsReview.push(`Specific certifications need verification (${gaps.join(", ")})`);
    potentialConcerns.push(`Tender requires ${gaps.join(", ")}; verify if mandatory before bid submission`);
  } else if (certEvaluation.status === "not_available") {
    certScore = 0;
    notMatched.push("Mandatory certifications not found in profile");
    potentialConcerns.push("Profile has no certifications declared");
  } else {
    certScore = 0;
    notMatched.push(`Required certifications (${tender.requiredCertifications.join(", ")}) not found in profile`);
    potentialConcerns.push(`Specific certifications (${tender.requiredCertifications.join(", ")}) missing from profile`);
  }

  criteriaBreakdown.push({
    id: "certifications",
    name: "Required Certifications",
    status: certEvaluation.status,
    score: certScore,
    maxScore: 10,
    explanation: certEvaluation.explanation,
    profileValue: (profile.certifications ?? []).join(", ") || "None declared",
    requirementValue: tender.requiredCertifications.join(", "),
  });

  // CRITERION 7: Team Size / Company Scale (Max 5 pts)
  let sizeScore = 0;
  let sizeStatus: "matched" | "review" | "not_matched" | "not_available" = "matched";
  let sizeExplanation = "";

  const employeeText = profile.employeeCount?.trim() || "";
  if (!employeeText) {
    sizeScore = 0;
    sizeStatus = "not_available";
    sizeExplanation = "Team size not declared in company profile.";
    needsReview.push("Team size not declared in company profile");
  } else if (tender.estimatedValue >= 100000000) {
    // High-value tender (> ₹10 Cr)
    if (employeeText.includes("500+") || employeeText.includes("201 - 500") || employeeText.includes("51 - 200")) {
      sizeScore = 5;
      sizeStatus = "matched";
      sizeExplanation = `Declared team size (${employeeText}) provides ample manpower for execution.`;
    } else if (employeeText.includes("25 - 50")) {
      sizeScore = 4;
      sizeStatus = "matched";
      sizeExplanation = `Declared team size (${employeeText}) meets reasonable capacity expectations.`;
    } else {
      sizeScore = 2;
      sizeStatus = "review";
      sizeExplanation = `Tender value is ${tender.estimatedValueFormatted}; verify whether subcontracting or additional staffing will be required.`;
      needsReview.push("Team size may require expansion or subcontracting for project scale");
    }
  } else {
    // Standard / SME tender
    sizeScore = 5;
    sizeStatus = "matched";
    sizeExplanation = `Declared team size (${employeeText}) indicates sufficient operational capacity for project scale.`;
  }

  criteriaBreakdown.push({
    id: "employees",
    name: "Team Size & Scale",
    status: sizeStatus,
    score: sizeScore,
    maxScore: 5,
    explanation: sizeExplanation,
    profileValue: employeeText || "Not specified",
    requirementValue: tender.estimatedValue >= 100000000 ? "Minimum 25+ headcount recommended" : "Standard team scale",
  });

  // Calculate composite score (sum of 7 criteria)
  const totalScore = Math.min(
    100,
    Math.max(
      0,
      industryScore + turnoverScore + expScore + locScore + servicesScore + certScore + sizeScore
    )
  );

  const matchStatus = classifyMatchScore(totalScore);

  const verificationItems: string[] = [
    `Verify minimum turnover requirement: ${tender.requiredTurnover}`,
    `Verify required prior project experience: ${tender.requiredExperience}`,
    `Verify mandatory certifications: ${tender.requiredCertifications.join(", ")}`,
    `Verify EMD requirement & exemption validity: ${tender.emdAmount}`,
    `Verify submission deadline & DSC encryption: ${tender.closingDate}`,
    `Verify required submission portal: ${tender.submissionPortal}`,
  ];

  return {
    score: totalScore,
    status: matchStatus,
    summary: `Based on your current company profile (${profile.companyName || "Active Business"}), this tender shows a Profile Match Score of ${totalScore}/100 (${matchStatus}).`,
    criteria: criteriaBreakdown,
    whyMatches,
    needsReview,
    notMatched,
    worthReviewing: totalScore >= 75,
    verificationItems,
    whyWorthReviewing,
    potentialConcerns,
  };
}
