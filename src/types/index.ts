export type IndustryType =
  | "IT & Software"
  | "Construction"
  | "Engineering"
  | "Electrical"
  | "Mechanical"
  | "Manufacturing"
  | "Consulting"
  | "Logistics"
  | "Healthcare"
  | "Security"
  | "Other";

export type TurnoverRange =
  | "Under ₹50 Lakhs"
  | "₹50 Lakhs - ₹1 Crore"
  | "₹1 Crore - ₹5 Crore"
  | "₹5 Crore - ₹15 Crore"
  | "₹15 Crore - ₹50 Crore"
  | "Above ₹50 Crore";

export type ExperienceRange =
  | "Less than 1 year"
  | "1 - 3 years"
  | "3 - 5 years"
  | "5 - 10 years"
  | "More than 10 years";

export type MatchStatus =
  | "Strong Match"
  | "Potential Match"
  | "Needs Review"
  | "Low Match";

export type TenderLifecycleStatus =
  | "Open"
  | "Closing Soon"
  | "Closed"
  | "Expired"
  | "Upcoming";

export type CriterionStatus =
  | "matched"
  | "review"
  | "not_matched"
  | "not_available";

export interface CompanyProfile {
  companyName: string;
  industry: IndustryType;
  businessLocation: string; // e.g. "Pune, Maharashtra"
  annualTurnover: TurnoverRange;
  yearsInBusiness: ExperienceRange;
  employeeCount: string; // e.g. "25 - 50 employees"
  servicesOffered: string; // e.g. "Cloud migration, custom SaaS, DevOps engineering"
  operatingStates: string[]; // e.g. ["Maharashtra", "Karnataka", "Pan-India"]
  certifications: string[]; // e.g. ["MSME / Udyam", "GST Registered", "ISO 9001:2015", "Startup India (DPIIT)"]
  companyDescription: string;
  largestProjectValueCrores?: number; // Optional highest completed project value in INR Crores
  completedSimilarProjectsCount?: number; // Optional count of similar completed projects
  relevantProjectExperience?: string; // Optional narrative description of past executed work orders
  hasGovtOrPsuExperience?: boolean; // Optional declaration of Govt / PSU client work order history
  netWorthCrores?: number; // Optional audited Net Worth in INR Crores
  workingCapitalCrores?: number; // Optional available Working Capital / Solvency in INR Crores
  updatedAt?: string;
}

export interface Tender {
  id: string;
  tenderNumber: string;
  title: string;
  organization: string;
  category: IndustryType;
  location: string;
  estimatedValue: number; // numeric in INR
  estimatedValueFormatted: string; // e.g. "₹4.20 Crore"
  closingDate: string; // ISO format or YYYY-MM-DD
  description: string;
  scopeOfWork: string[];
  /** @deprecated Static seed value only. Always use evaluateEligibility() for runtime scoring. */
  matchPercentage: number;
  /** @deprecated Static seed value only. Always use evaluateEligibility() for runtime status. */
  matchStatus: MatchStatus;
  requiredExperience: string;
  requiredExperienceYears: number;
  requiredTurnover: string;
  requiredTurnoverMinCrores: number;
  requiredCertifications: string[];
  emdAmount: string;
  tenderFee: string;
  submissionPortal: string;
  publishedDate: string;
}

export interface MatchCriterionBreakdown {
  id: string;
  name: string;
  status: CriterionStatus;
  score: number;
  maxScore: number;
  explanation: string;
  profileValue?: string;
  requirementValue?: string;
}

export interface MatchAnalysis {
  score: number; // 0 to 100
  status: MatchStatus;
  summary: string;
  criteria: MatchCriterionBreakdown[];
  whyMatches: string[];
  needsReview: string[];
  notMatched: string[];
  worthReviewing: boolean; // score >= 75
  verificationItems: string[];
  whyWorthReviewing: string[];
  potentialConcerns: string[];
}

export type EligibilityAnalysisResult = MatchAnalysis;

export interface MissingProfileField {
  label: string;
  key: keyof CompanyProfile;
}

export interface ProfileCompleteness {
  percentage: number;
  missingFields: MissingProfileField[];
  isComplete: boolean;
}

export type ScoreRangeFilter = "all" | "80_100" | "60_79" | "50_59" | "below_50";

export interface FilterOptions {
  searchQuery: string;
  category: string;
  location: string;
  matchStatus: string;
  lifecycleStatus?: string;
  scoreRange: ScoreRangeFilter | string;
  worthReviewingOnly: boolean;
  sortBy: "best_match" | "closing_soon" | "highest_value" | "lowest_value";
}

// -------------------------------------------------------------
// STEP 3: DOCUMENT ANALYSIS TYPES
// -------------------------------------------------------------

export type ExtractedRequirementCategory =
  | "financial"
  | "experience"
  | "technical"
  | "certification"
  | "legal"
  | "geographical";

export interface ExtractedRequirement {
  id: string;
  category: ExtractedRequirementCategory;
  requirement: string;
  extractedValue: string;
  companyValue?: string;
  status: CriterionStatus;
  explanation: string;
  sourceReference: string;
  sourcePage?: number;
  sourceSnippet?: string;
  quoteVerified?: boolean;
  isAmbiguous?: boolean;
  hasConflict?: boolean;
}

export interface RequiredDocumentItem {
  id: string;
  documentName: string;
  mandatoryStatus: "Mandatory" | "Conditional" | "Recommended";
  reason: string;
  sourceReference: string;
}

export interface TenderDates {
  publishedDate: string;
  preBidMeetingDate?: string;
  clarificationDeadline?: string;
  submissionDeadline: string;
  technicalOpeningDate?: string;
  financialOpeningDate?: string;
  sourceReference: string;
}

export interface TenderFeesAndEMD {
  tenderFee: string;
  emdAmount: string;
  emdExemptionDetails: string;
  paymentModes: string;
  sourceReference: string;
}

export interface RiskFlagItem {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  sourceReference: string;
}

export interface ComparisonItem {
  id: string;
  requirementName: string;
  tenderRequires: string;
  yourProfile: string;
  status: CriterionStatus;
  sourceReference: string;
}

export interface DocumentAnalysisSummaryCounts {
  totalIdentified: number;
  matchedCount: number;
  reviewCount: number;
  notMatchedCount: number;
  notAvailableCount: number;
}

export interface DocumentAnalysisProvenance {
  providerName: string;
  mode: "mock" | "openai" | "custom";
  isLiveAI: boolean;
  isDemoData: boolean;
}

export interface DocumentCoverageInfo {
  totalPages: number;
  includedPages: number[];
  omittedPages: number[];
  isTruncated: boolean;
  analyzedChars?: number;
}

export interface TenderDocumentAnalysis {
  id: string;
  tenderId: string;
  tenderTitle: string;
  documentName: string;
  documentSizeFormatted: string;
  analyzedAt: string;
  overallReviewStatus: "Review Required" | "Potential Match" | "High Review Gaps";
  statusSummary: string;
  tenderSummary: string;
  financialRequirements: ExtractedRequirement[];
  experienceRequirements: ExtractedRequirement[];
  technicalRequirements: ExtractedRequirement[];
  certificationRequirements: ExtractedRequirement[];
  legalRegistrationRequirements: ExtractedRequirement[];
  geographicalRequirements?: ExtractedRequirement[];
  requiredDocuments: RequiredDocumentItem[];
  importantDates: TenderDates;
  feesAndEMD: TenderFeesAndEMD;
  riskFlags: RiskFlagItem[];
  sideBySideComparison: ComparisonItem[];
  summaryCounts: DocumentAnalysisSummaryCounts;
  recommendedNextStep: string;
  provenance?: DocumentAnalysisProvenance;
  documentCoverage?: DocumentCoverageInfo;
}
