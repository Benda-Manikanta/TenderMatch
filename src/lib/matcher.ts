import {
  CompanyProfile,
  MatchAnalysis,
  MatchCriterionBreakdown,
  MatchStatus,
  ProfileCompleteness,
  MissingProfileField,
  Tender,
  TurnoverRange,
  ExperienceRange,
} from "@/types";

// Helper to estimate numeric turnover value in Crores from dropdown range
function getTurnoverEstCrores(turnover: TurnoverRange): number {
  switch (turnover) {
    case "Under ₹50 Lakhs":
      return 0.3;
    case "₹50 Lakhs - ₹1 Crore":
      return 0.8;
    case "₹1 Crore - ₹5 Crore":
      return 3.0;
    case "₹5 Crore - ₹15 Crore":
      return 10.0;
    case "₹15 Crore - ₹50 Crore":
      return 30.0;
    case "Above ₹50 Crore":
      return 75.0;
    default:
      return 2.0;
  }
}

// Helper to estimate business experience in years from range
function getExperienceEstYears(exp: ExperienceRange): number {
  switch (exp) {
    case "Less than 1 year":
      return 0.5;
    case "1 - 3 years":
      return 2.0;
    case "3 - 5 years":
      return 4.0;
    case "5 - 10 years":
      return 7.0;
    case "More than 10 years":
      return 12.0;
    default:
      return 3.0;
  }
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
    const defaultScore = tender.matchPercentage;
    const defaultStatus: MatchStatus =
      defaultScore >= 80
        ? "Strong Match"
        : defaultScore >= 60
        ? "Potential Match"
        : defaultScore >= 50
        ? "Needs Review"
        : "Low Match";

    return {
      score: defaultScore,
      status: defaultStatus,
      summary: `Standard public-sector criteria for ${tender.organization}. Set up your company profile to see transparent criteria matching.`,
      criteria: [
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
      ],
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
        `High-value opportunity: ${tender.estimatedValueFormatted}`,
        `Issuing authority: ${tender.organization}`,
      ],
      potentialConcerns: [
        "Profile not completed yet; scores reflect generic baseline estimates.",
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
  const isDirectIndustryMatch = profile.industry === tender.category;
  const isRelatedIndustry =
    (profile.industry === "IT & Software" && ["Security", "Logistics", "Consulting"].includes(tender.category)) ||
    (profile.industry === "Engineering" && ["Construction", "Mechanical", "Electrical"].includes(tender.category)) ||
    (profile.industry === "Electrical" && ["Engineering", "Mechanical"].includes(tender.category)) ||
    (profile.industry === "Logistics" && ["Consulting", "Security"].includes(tender.category));

  let industryScore = 0;
  let industryStatus: "matched" | "review" | "not_matched" | "not_available" = "not_matched";
  let industryExplanation = "";

  if (isDirectIndustryMatch) {
    industryScore = 25;
    industryStatus = "matched";
    industryExplanation = `Your company operates in ${profile.industry} and this tender specifically requires ${tender.category} services.`;
    whyMatches.push("Industry matches primary tender scope");
    whyWorthReviewing.push(`Direct industry alignment with ${tender.category}`);
  } else if (isRelatedIndustry) {
    industryScore = 14;
    industryStatus = "review";
    industryExplanation = `Your company operates in ${profile.industry}, which is adjacent to tender domain (${tender.category}); verify whether past project credentials qualify for technical bid.`;
    needsReview.push(`Adjacent domain (${profile.industry} vs ${tender.category}); verify credentials`);
    potentialConcerns.push(`Tender requires ${tender.category} credentials; check if ${profile.industry} past contracts are accepted`);
  } else {
    industryScore = 0;
    industryStatus = "not_matched";
    industryExplanation = `Tender requires ${tender.category} capabilities, differing from your declared focus (${profile.industry}).`;
    notMatched.push(`Core industry differs (${profile.industry} vs ${tender.category})`);
    potentialConcerns.push(`Industry mismatch (${tender.category} required)`);
  }

  criteriaBreakdown.push({
    id: "industry",
    name: "Industry & Category",
    status: industryStatus,
    score: industryScore,
    maxScore: 25,
    explanation: industryExplanation,
    profileValue: profile.industry,
    requirementValue: tender.category,
  });

  // CRITERION 2: Annual Turnover Requirement (Max 20 pts)
  const profileTurnover = getTurnoverEstCrores(profile.annualTurnover);
  let turnoverScore = 0;
  let turnoverStatus: "matched" | "review" | "not_matched" | "not_available" = "not_matched";
  let turnoverExplanation = "";

  if (profileTurnover >= tender.requiredTurnoverMinCrores) {
    turnoverScore = 20;
    turnoverStatus = "matched";
    turnoverExplanation = `Tender requires ${tender.requiredTurnover} and your reported turnover range (${profile.annualTurnover}) satisfies the minimum threshold.`;
    whyMatches.push("Turnover requirement appears satisfied");
    whyWorthReviewing.push(`Reported turnover (${profile.annualTurnover}) exceeds stated minimum threshold`);
  } else if (profileTurnover >= tender.requiredTurnoverMinCrores * 0.7) {
    turnoverScore = 10;
    turnoverStatus = "review";
    turnoverExplanation = `Tender requires ${tender.requiredTurnover} and your profile indicates ${profile.annualTurnover}. Verify whether MSME exemption, JV consortium, or 3-year averaging applies.`;
    needsReview.push("Turnover requirement is close to cut-off; verify exemptions or joint ventures");
    potentialConcerns.push("Turnover margin is narrow; verify 3-year audited financial certificates");
  } else {
    turnoverScore = 0;
    turnoverStatus = "not_matched";
    turnoverExplanation = `Tender requires ${tender.requiredTurnover}, which exceeds your declared turnover range of ${profile.annualTurnover}.`;
    notMatched.push(`Reported turnover (${profile.annualTurnover}) is below mandated minimum`);
    potentialConcerns.push("Mandated turnover not met based on declared profile");
  }

  criteriaBreakdown.push({
    id: "turnover",
    name: "Annual Turnover",
    status: turnoverStatus,
    score: turnoverScore,
    maxScore: 20,
    explanation: turnoverExplanation,
    profileValue: profile.annualTurnover,
    requirementValue: tender.requiredTurnover,
  });

  // CRITERION 3: Years of Business / Experience (Max 15 pts)
  const profileYears = getExperienceEstYears(profile.yearsInBusiness);
  let expScore = 0;
  let expStatus: "matched" | "review" | "not_matched" | "not_available" = "not_matched";
  let expExplanation = "";

  if (profileYears >= tender.requiredExperienceYears) {
    expScore = 15;
    expStatus = "matched";
    expExplanation = `Tender mandates ${tender.requiredExperience} and your profile indicates ${profile.yearsInBusiness} in business.`;
    whyMatches.push("Experience requirement appears satisfied");
    whyWorthReviewing.push(`Years in business (${profile.yearsInBusiness}) meets minimum experience`);
  } else if (profileYears >= tender.requiredExperienceYears - 1) {
    expScore = 8;
    expStatus = "review";
    expExplanation = `Tender mandates ${tender.requiredExperience} and your profile indicates ${profile.yearsInBusiness}. Check if DPIIT Startup or MSME relaxations on prior experience apply.`;
    needsReview.push("Experience requirement needs verification; check for Startup / MSME waivers");
    potentialConcerns.push("Required experience is close to stated business tenure");
  } else {
    expScore = 0;
    expStatus = "not_matched";
    expExplanation = `Tender mandates ${tender.requiredExperience}, which exceeds your reported business tenure (${profile.yearsInBusiness}).`;
    notMatched.push(`Years in business (${profile.yearsInBusiness}) below mandated minimum tenure`);
    potentialConcerns.push("Experience requirement appears unmet based on current profile");
  }

  criteriaBreakdown.push({
    id: "experience",
    name: "Experience & Track Record",
    status: expStatus,
    score: expScore,
    maxScore: 15,
    explanation: expExplanation,
    profileValue: profile.yearsInBusiness,
    requirementValue: tender.requiredExperience,
  });

  // CRITERION 4: Location / Jurisdiction (Max 10 pts)
  const operatesPanIndia = profile.operatingStates.some((s) => s.toLowerCase().includes("pan-india"));
  const operatesInLocation =
    operatesPanIndia ||
    profile.operatingStates.some((s) => tender.location.toLowerCase().includes(s.toLowerCase())) ||
    tender.location.toLowerCase().includes("pan-india");

  let locScore = 0;
  let locStatus: "matched" | "review" | "not_matched" | "not_available" = "not_matched";
  let locExplanation = "";

  if (operatesInLocation) {
    locScore = 10;
    locStatus = "matched";
    locExplanation = `Tender location (${tender.location}) is within your declared operating jurisdictions.`;
    whyMatches.push("Location appears compatible with operating states");
    whyWorthReviewing.push(`Execution jurisdiction (${tender.location}) aligns with your operating regions`);
  } else {
    locScore = 4;
    locStatus = "review";
    locExplanation = `Tender deployment is in ${tender.location}; check whether establishing a local registered office or site facility is mandatory.`;
    needsReview.push(`Location is outside primary declared states (${tender.location}); verify site presence terms`);
    potentialConcerns.push(`Tender in ${tender.location}; verify whether local branch office is mandatory`);
  }

  criteriaBreakdown.push({
    id: "location",
    name: "Location / Jurisdiction",
    status: locStatus,
    score: locScore,
    maxScore: 10,
    explanation: locExplanation,
    profileValue: profile.operatingStates.join(", ") || profile.businessLocation,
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
    const servicesText = `${profile.servicesOffered} ${profile.companyDescription}`.toLowerCase();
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
  let certScore = 0;
  let certStatus: "matched" | "review" | "not_matched" | "not_available" = "not_available";
  let certExplanation = "";

  if (!profile.certifications || profile.certifications.length === 0) {
    certScore = 0;
    certStatus = "not_available";
    certExplanation = "No government certifications declared in company profile.";
    notMatched.push("Mandatory certifications not found in profile");
    potentialConcerns.push("Profile has no certifications declared");
  } else {
    const matchedCerts = tender.requiredCertifications.filter((rc) =>
      profile.certifications.some((pc) =>
        pc.toLowerCase().includes(rc.toLowerCase()) || rc.toLowerCase().includes(pc.toLowerCase())
      )
    );

    const hasMSMEorStartup = profile.certifications.some((c) =>
      c.toLowerCase().includes("msme") || c.toLowerCase().includes("startup")
    );

    if (matchedCerts.length === tender.requiredCertifications.length) {
      certScore = 10;
      certStatus = "matched";
      certExplanation = `Your company holds all required certifications (${matchedCerts.join(", ")}).`;
      whyMatches.push("Mandatory certifications appear fully satisfied");
      whyWorthReviewing.push("Holds all mandatory statutory registrations");
    } else if (matchedCerts.length > 0 || hasMSMEorStartup) {
      certScore = 6;
      certStatus = "review";
      const missingCerts = tender.requiredCertifications.filter((rc) => !matchedCerts.includes(rc));
      certExplanation = `Holds ${matchedCerts.length > 0 ? matchedCerts.join(", ") : "statutory registrations"}. Verify specific licenses: ${missingCerts.join(", ")}.`;
      needsReview.push(`Specific certifications need verification (${missingCerts.join(", ")})`);
      potentialConcerns.push(`Tender requires ${missingCerts.join(", ")}; verify if mandatory before bid submission`);
    } else {
      certScore = 0;
      certStatus = "not_matched";
      certExplanation = `Mandated certifications (${tender.requiredCertifications.join(", ")}) were not found in your company profile.`;
      notMatched.push(`Required certifications (${tender.requiredCertifications.join(", ")}) not found in profile`);
      potentialConcerns.push(`Specific certifications (${tender.requiredCertifications.join(", ")}) missing from profile`);
    }
  }

  criteriaBreakdown.push({
    id: "certifications",
    name: "Required Certifications",
    status: certStatus,
    score: certScore,
    maxScore: 10,
    explanation: certExplanation,
    profileValue: profile.certifications.join(", ") || "None declared",
    requirementValue: tender.requiredCertifications.join(", "),
  });

  // CRITERION 7: Team Size / Company Scale (Max 5 pts)
  let sizeScore = 0;
  let sizeStatus: "matched" | "review" | "not_matched" | "not_available" = "matched";
  let sizeExplanation = "";

  const employeeText = profile.employeeCount || "11 - 25 employees";
  if (tender.estimatedValue >= 100000000) {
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
    profileValue: profile.employeeCount || "Not specified",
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

  let matchStatus: MatchStatus = "Potential Match";
  if (totalScore >= 80) matchStatus = "Strong Match";
  else if (totalScore >= 60) matchStatus = "Potential Match";
  else if (totalScore >= 50) matchStatus = "Needs Review";
  else matchStatus = "Low Match";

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
    summary: `Based on your current company profile (${profile.companyName}), this tender shows a Profile Match Score of ${totalScore}/100 (${matchStatus}).`,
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
