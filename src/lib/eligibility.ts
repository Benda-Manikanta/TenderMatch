import { CompanyProfile, CriterionStatus, IndustryType } from "@/types";

export interface NumericRangeBounds {
  min: number;
  max: number | null;
  maxExclusive?: boolean;
}

export interface ComparisonOutcome {
  status: CriterionStatus;
  explanation: string;
  companyValue: string;
  extractedNumericSummary?: string;
}

export interface ParsedMonetaryThreshold {
  amountsCrores: number[];
  isCumulative: boolean;
  cumulativeYears: number | null;
  hasUnsupportedCurrency: boolean;
  hasRelativeThreshold: boolean;
}

export interface ParsedExperienceRequirement {
  tenureYears: number[];
  isWorkOrderRequirement: boolean;
  workOrderValuesCrores: number[];
  requiredProjectCount: number | null;
  requiresGovtOrPsu: boolean;
  hasUnsupportedCurrency: boolean;
}

const TRACKABLE_CERTIFICATION_PATTERNS: Array<{
  key: string;
  label: string;
  patterns: RegExp[];
}> = [
  {
    key: "msme",
    label: "MSME / Udyam",
    patterns: [/\bmsme\b/i, /\budyam\b/i, /\budyog\s+aadhaar\b/i, /\bmse\b/i],
  },
  {
    key: "gst",
    label: "GST Registered",
    patterns: [/\bgst(?:in)?\b/i, /\bgoods\s+and\s+services\s+tax\b/i],
  },
  {
    key: "startup_dpiit",
    label: "Startup India (DPIIT)",
    patterns: [/\bdpiit\b/i, /\bstartup\s+india\b/i, /\brecognized\s+startup\b/i],
  },
  {
    key: "gem",
    label: "GeM Registered Seller",
    patterns: [/\bgem\b/i, /\bgovernment\s+e-?marketplace\b/i],
  },
  {
    key: "nsic",
    label: "NSIC Registration",
    patterns: [/\bnsic\b/i],
  },
  {
    key: "class_1_contractor",
    label: "Class 1 Contractor",
    patterns: [/\bclass[\s-]*(?:1|i)\b/i],
  },
];

const TECHNICAL_STOPWORDS = new Set([
  "about",
  "above",
  "across",
  "after",
  "against",
  "along",
  "among",
  "and",
  "annual",
  "applicable",
  "around",
  "available",
  "based",
  "before",
  "being",
  "below",
  "between",
  "bidder",
  "bidders",
  "bidding",
  "capacity",
  "certificate",
  "certificates",
  "certified",
  "clause",
  "client",
  "clients",
  "company",
  "completed",
  "compliance",
  "condition",
  "conditions",
  "contract",
  "contracts",
  "criteria",
  "current",
  "dedicated",
  "declared",
  "deliverables",
  "delivery",
  "department",
  "deployment",
  "details",
  "document",
  "documents",
  "domain",
  "during",
  "eligibility",
  "engineers",
  "ensure",
  "entity",
  "equivalent",
  "experience",
  "financial",
  "following",
  "general",
  "government",
  "having",
  "include",
  "including",
  "india",
  "indian",
  "industry",
  "least",
  "level",
  "location",
  "locations",
  "maintenance",
  "management",
  "mandatory",
  "minimum",
  "months",
  "nature",
  "number",
  "office",
  "official",
  "operation",
  "operations",
  "order",
  "orders",
  "organization",
  "other",
  "particular",
  "period",
  "personnel",
  "portal",
  "preceding",
  "previous",
  "prior",
  "procurement",
  "project",
  "projects",
  "provide",
  "provided",
  "providing",
  "public",
  "qualified",
  "qualifying",
  "quality",
  "relevant",
  "require",
  "required",
  "requirement",
  "requirements",
  "requires",
  "schedule",
  "scope",
  "section",
  "sector",
  "service",
  "services",
  "shall",
  "should",
  "similar",
  "solution",
  "solutions",
  "specifications",
  "staff",
  "standard",
  "standards",
  "stated",
  "statutory",
  "submission",
  "support",
  "system",
  "systems",
  "technical",
  "tender",
  "tenders",
  "terms",
  "their",
  "there",
  "these",
  "those",
  "three",
  "through",
  "total",
  "under",
  "valid",
  "value",
  "verify",
  "where",
  "which",
  "while",
  "within",
  "without",
  "works",
  "years",
]);

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function unitToCroresMultiplier(unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith("cr")) return 1;
  if (u.startsWith("l")) return 0.01;
  return 1e-7;
}

/**
 * Returns conservative [min, max] bounds in INR Crores for a CompanyProfile turnover range.
 */
export function getTurnoverRangeBounds(
  turnover?: string | null
): NumericRangeBounds | null {
  if (!turnover || !turnover.trim()) return null;
  const t = turnover.trim();

  if (t.includes("Under ₹50 Lakhs")) {
    return { min: 0, max: 0.5, maxExclusive: true };
  }
  if (t.includes("₹50 Lakhs - ₹1 Crore")) {
    return { min: 0.5, max: 1.0 };
  }
  if (t.includes("₹1 Crore - ₹5 Crore")) {
    return { min: 1.0, max: 5.0 };
  }
  if (t.includes("₹5 Crore - ₹15 Crore")) {
    return { min: 5.0, max: 15.0 };
  }
  if (t.includes("₹15 Crore - ₹50 Crore")) {
    return { min: 15.0, max: 50.0 };
  }
  if (t.includes("Above ₹50 Crore")) {
    return { min: 50.0, max: null };
  }

  // Fallback: parse explicit numbers if a non-preset range string is supplied
  const parsed = parseMonetaryAmountsCrores(t);
  if (parsed.amountsCrores.length === 1) {
    return { min: parsed.amountsCrores[0], max: parsed.amountsCrores[0] };
  }
  if (parsed.amountsCrores.length >= 2) {
    const low = Math.min(...parsed.amountsCrores);
    const high = Math.max(...parsed.amountsCrores);
    return { min: low, max: high };
  }

  return null;
}

/**
 * Returns conservative [min, max] bounds in years for a CompanyProfile experience range.
 */
export function getExperienceRangeBounds(
  experience?: string | null
): NumericRangeBounds | null {
  if (!experience || !experience.trim()) return null;
  const exp = experience.trim();

  if (exp.includes("Less than 1 year")) {
    return { min: 0, max: 1.0, maxExclusive: true };
  }
  if (exp.includes("1 - 3 years")) {
    return { min: 1.0, max: 3.0 };
  }
  if (exp.includes("3 - 5 years")) {
    return { min: 3.0, max: 5.0 };
  }
  if (exp.includes("5 - 10 years")) {
    return { min: 5.0, max: 10.0 };
  }
  if (exp.includes("More than 10 years")) {
    return { min: 10.0, max: null };
  }

  const singleYearMatch = exp.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
  if (singleYearMatch) {
    const val = Number.parseFloat(singleYearMatch[1]);
    if (Number.isFinite(val)) {
      return { min: val, max: val };
    }
  }

  return null;
}

/**
 * Parses INR monetary values (in Crores) from tender requirement text.
 * Recognizes Crores, Lakhs/Lacs, and explicit Rupee figures with Indian/international commas.
 */
export function parseMonetaryAmountsCrores(text: string): ParsedMonetaryThreshold {
  const source = text || "";
  const lower = source.toLowerCase();

  const hasNonInrCurrency =
    /(?:\$|€|£|\busd\b|\beur\b|\bgbp\b|\bdollars?\b)/i.test(source) &&
    !/(?:₹|\brs\.?\b|\binr\b|\bcrores?\b|\blakhs?\b|\blacs?\b)/i.test(source);

  const hasRelativeThreshold =
    /\b\d+(?:\.\d+)?\s*%\s*(?:of\s+)?(?:the\s+)?(?:(?:estimated|tender|contract|project|bid)\s+)+(?:value|cost|amount)\b/i.test(
      source
    );

  const isCumulative =
    /\b(?:cumulative|aggregate|combined)\b/i.test(lower) &&
    !/\baverage\b/i.test(lower);

  let cumulativeYears: number | null = null;
  if (isCumulative) {
    const yrMatch = lower.match(
      /(?:over|in|across|during)\s+(?:the\s+)?(?:last|preceding|past)?\s*(\d+)\s*(?:financial\s*|fiscal\s*)?years?/i
    );
    if (yrMatch) {
      const yrs = Number.parseInt(yrMatch[1], 10);
      if (Number.isFinite(yrs) && yrs > 0) cumulativeYears = yrs;
    }
  }

  if (hasNonInrCurrency) {
    return {
      amountsCrores: [],
      isCumulative,
      cumulativeYears,
      hasUnsupportedCurrency: true,
      hasRelativeThreshold,
    };
  }

  const amounts: number[] = [];
  const consumedSpans: Array<[number, number]> = [];

  const overlapsConsumed = (start: number, end: number) =>
    consumedSpans.some(([s, e]) => start < e && end > s);

  // 1. Ranges like "₹2.50 - ₹5.00 Crore" or "50 to 100 Lakhs"
  const rangeRegex =
    /(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:-|to|–)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(crores?|cr\.?|lakhs?|lacs?)\b/gi;
  for (const match of source.matchAll(rangeRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const a = parseNumericToken(match[1]);
    const b = parseNumericToken(match[2]);
    const mult = unitToCroresMultiplier(match[3]);
    if (a !== null && b !== null) {
      amounts.push(a * mult, b * mult);
      consumedSpans.push([start, end]);
    }
  }

  // 2. Single values with Crore / Lakh / prefixed L unit
  const unitRegex =
    /(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(crores?|cr\.?|lakhs?|lacs?)\b|(?:₹|rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*l\b/gi;
  for (const match of source.matchAll(unitRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (overlapsConsumed(start, end)) continue;

    const rawNum = match[1] ?? match[3];
    const unit = match[2] ?? "l";
    const num = parseNumericToken(rawNum || "");
    if (num !== null) {
      amounts.push(num * unitToCroresMultiplier(unit));
      consumedSpans.push([start, end]);
    }
  }

  // 3. Explicit INR/Rs/₹ amounts in raw Rupees (require >= 100,000 or >= 5 digits to ignore small fees/stamp paper)
  const rawRupeeRegex =
    /(?:₹|rs\.?|inr)\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d{5,}(?:\.\d+)?)(?:\s*\/-)?/gi;
  for (const match of source.matchAll(rawRupeeRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (overlapsConsumed(start, end)) continue;

    const num = parseNumericToken(match[1]);
    if (num !== null && num >= 10000) {
      amounts.push(num / 10_000_000);
      consumedSpans.push([start, end]);
    }
  }

  return {
    amountsCrores: amounts,
    isCumulative,
    cumulativeYears,
    hasUnsupportedCurrency: false,
    hasRelativeThreshold,
  };
}

/**
 * Compares a numeric range [min, max] against a required minimum threshold (strictest/lenient).
 */
function compareRangeToThreshold(
  range: NumericRangeBounds,
  thresholds: number[]
): "matched" | "review" | "not_matched" {
  const lenient = Math.min(...thresholds);
  const strictest = Math.max(...thresholds);

  if (range.min >= strictest) {
    return "matched";
  }

  if (range.max !== null) {
    const clearlyBelow = range.maxExclusive
      ? range.max <= lenient
      : range.max < lenient;
    if (clearlyBelow) {
      return "not_matched";
    }
  }

  return "review";
}

function formatCrores(val: number): string {
  if (val >= 1) {
    return `₹${Number(val.toFixed(2))} Crore`;
  }
  return `₹${Number((val * 100).toFixed(2))} Lakhs`;
}

/**
 * Classifies whether a financial requirement describes turnover or another metric (net worth, solvency, etc.).
 */
function isTurnoverRequirement(text: string): boolean {
  return /\b(?:turnover|revenue|gross\s+receipts?|annual\s+sales)\b/i.test(text);
}

function isNonTurnoverFinancialMetric(text: string): string | null {
  if (/\bnet\s*worth\b/i.test(text)) return "net worth";
  if (/\bsolvency\b/i.test(text)) return "bank solvency";
  if (/\bworking\s+capital\b|\bliquid(?:ity)?\s+assets?\b/i.test(text)) {
    return "working capital / liquidity";
  }
  if (/\b(?:profit(?:ability)?|pat|ebitda|positive\s+balance|no\s+loss(?:es)?)\b/i.test(text)) {
    return "profitability / balance sheet health";
  }
  if (/\b(?:emd|earnest\s+money|bid\s+security|performance\s+(?:bank\s+)?guarantee|pbg|tender\s+fee)\b/i.test(text)) {
    return "bid security / bank guarantee";
  }
  return null;
}

/**
 * Shared numerical evaluator for turnover requirements (used by matcher, mock analysis, and OpenAI Stage 2).
 */
export function evaluateTurnoverRequirement(
  params: {
    requirementText: string;
    extractedValue?: string;
    fallbackMinCrores?: number;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  },
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const {
    requirementText,
    extractedValue = "",
    fallbackMinCrores,
    isAmbiguous,
    hasConflict,
  } = params;

  const companyValue = profile?.annualTurnover?.trim() || "Not provided in profile";
  const combined = `${extractedValue} ${requirementText}`.trim();

  // Prioritize extractedValue for clean numeric threshold, falling back to full requirement text
  const primaryParse = extractedValue
    ? parseMonetaryAmountsCrores(extractedValue)
    : null;
  const fullParse = parseMonetaryAmountsCrores(requirementText);

  const parsedAmounts =
    primaryParse && primaryParse.amountsCrores.length > 0
      ? primaryParse.amountsCrores
      : fullParse.amountsCrores.length > 0
      ? fullParse.amountsCrores
      : typeof fallbackMinCrores === "number" && fallbackMinCrores > 0
      ? [fallbackMinCrores]
      : [];

  const hasUnsupportedCurrency = Boolean(
    primaryParse?.hasUnsupportedCurrency || fullParse.hasUnsupportedCurrency
  );
  const hasRelativeThreshold = fullParse.hasRelativeThreshold;
  const isCumulative = fullParse.isCumulative;

  if (!profile || !profile.annualTurnover) {
    return {
      status: "not_available",
      companyValue: "Not provided in profile",
      extractedNumericSummary:
        parsedAmounts.length > 0 ? formatCrores(Math.max(...parsedAmounts)) : undefined,
      explanation:
        "Annual turnover is not available in your company profile. Add your audited turnover range to compare against this financial requirement.",
    };
  }

  if (hasConflict) {
    return {
      status: "review",
      companyValue,
      explanation:
        "Conflicting financial thresholds were flagged across tender sections. Verify the controlling turnover figure with the issuing authority or pre-bid clarifications.",
    };
  }

  if (isAmbiguous || hasUnsupportedCurrency || hasRelativeThreshold) {
    return {
      status: "review",
      companyValue,
      explanation: hasUnsupportedCurrency
        ? `Turnover threshold (${extractedValue || requirementText}) is stated in a non-INR currency and requires manual conversion verification against your audited INR turnover (${companyValue}).`
        : `Turnover criterion (${extractedValue || requirementText}) contains conditional or relative terms that cannot be verified automatically against your declared range (${companyValue}).`,
    };
  }

  if (parsedAmounts.length === 0) {
    return {
      status: "review",
      companyValue,
      explanation: `No clear numeric turnover threshold could be parsed from "${extractedValue || requirementText}". Verify audited financial eligibility manually.`,
    };
  }

  const profileBounds = getTurnoverRangeBounds(profile.annualTurnover);
  if (!profileBounds) {
    return {
      status: "not_available",
      companyValue,
      explanation: `Declared turnover format ("${profile.annualTurnover}") could not be evaluated numerically. Update your company profile turnover range.`,
    };
  }

  // Handle cumulative multi-year turnover conservatively: only matched if annual min covers raw cumulative total
  const strictest = Math.max(...parsedAmounts);
  const lenient = Math.min(...parsedAmounts);
  const formattedReq =
    strictest === lenient
      ? formatCrores(strictest)
      : `${formatCrores(lenient)}–${formatCrores(strictest)}`;

  if (isCumulative) {
    if (profileBounds.min >= strictest) {
      return {
        status: "matched",
        companyValue,
        extractedNumericSummary: formattedReq,
        explanation: `Your declared annual turnover (${companyValue}) exceeds the stated cumulative requirement (${formattedReq}) even on a single-year basis. Confirm 3-year audited CA statements.`,
      };
    }
    if (
      profileBounds.max !== null &&
      fullParse.cumulativeYears &&
      profileBounds.max * fullParse.cumulativeYears < lenient
    ) {
      return {
        status: "not_matched",
        companyValue,
        extractedNumericSummary: formattedReq,
        explanation: `Even across ${fullParse.cumulativeYears} years, your declared annual turnover (${companyValue}) falls below the required cumulative threshold (${formattedReq}). Check consortium or MSME relaxations.`,
      };
    }
    return {
      status: "review",
      companyValue,
      extractedNumericSummary: formattedReq,
      explanation: `Tender requires a cumulative turnover (${formattedReq}) while your profile records an annual range (${companyValue}). Verify exact multi-year audited totals with your CA.`,
    };
  }

  // Cross-check if full text has multiple differing amounts (e.g., MSE relaxation vs standard)
  const effectiveThresholds =
    fullParse.amountsCrores.length > 1 &&
    parsedAmounts.length === 1 &&
    /\b(?:mse|msme|startup|relaxation|exempt|consortium|lead)\b/i.test(combined)
      ? fullParse.amountsCrores
      : parsedAmounts;

  const outcome = compareRangeToThreshold(profileBounds, effectiveThresholds);

  if (outcome === "matched") {
    return {
      status: "matched",
      companyValue,
      extractedNumericSummary: formattedReq,
      explanation: `Your declared turnover range (${companyValue}) satisfies the extracted minimum threshold (${formattedReq}). Verify against your CA-certified 3-year audited statements.`,
    };
  }

  if (outcome === "review") {
    return {
      status: "review",
      companyValue,
      extractedNumericSummary: formattedReq,
      explanation: `The required turnover (${formattedReq}) falls within your declared range (${companyValue}) or varies by exemption category. Confirm exact audited figures before bidding.`,
    };
  }

  return {
    status: "not_matched",
    companyValue,
    extractedNumericSummary: formattedReq,
    explanation: `Your declared turnover range (${companyValue}) is below the extracted minimum threshold (${formattedReq}). Check whether MSME/Startup relaxations or consortium bidding are permitted.`,
  };
}

/**
 * Shared evaluator for explicit scalar financial metrics (net worth or working capital).
 * Never substitutes annual turnover for net worth or working capital.
 */
function evaluateScalarFinancialMetric(
  params: {
    metricLabel: string;
    declaredCrores?: number;
    requirementText: string;
    extractedValue?: string;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  }
): ComparisonOutcome {
  const {
    metricLabel,
    declaredCrores,
    requirementText,
    extractedValue = "",
    isAmbiguous,
    hasConflict,
  } = params;

  if (typeof declaredCrores !== "number" || !Number.isFinite(declaredCrores)) {
    return {
      status: "not_available",
      companyValue: "Not captured in profile",
      explanation: `Your company profile does not record ${metricLabel}. Add it to your profile or verify against audited balance sheets and CA certificates.`,
    };
  }

  const companyValue = `${metricLabel}: ${
    declaredCrores < 0
      ? `-₹${Math.abs(Number(declaredCrores.toFixed(2)))} Crore`
      : formatCrores(declaredCrores)
  }`;

  const primaryParse = extractedValue
    ? parseMonetaryAmountsCrores(extractedValue)
    : null;
  const fullParse = parseMonetaryAmountsCrores(requirementText);
  const parsedAmounts =
    primaryParse && primaryParse.amountsCrores.length > 0
      ? primaryParse.amountsCrores
      : fullParse.amountsCrores;

  if (hasConflict || isAmbiguous || primaryParse?.hasUnsupportedCurrency || fullParse.hasUnsupportedCurrency || fullParse.hasRelativeThreshold) {
    return {
      status: "review",
      companyValue,
      explanation: `Your declared ${metricLabel} (${companyValue}) must be verified manually against conditional, conflicting, or non-INR/relative tender requirements.`,
    };
  }

  if (parsedAmounts.length > 0) {
    const lenient = Math.min(...parsedAmounts);
    const strictest = Math.max(...parsedAmounts);
    const reqFormatted =
      lenient === strictest
        ? formatCrores(strictest)
        : `${formatCrores(lenient)}–${formatCrores(strictest)}`;

    if (declaredCrores >= strictest) {
      return {
        status: "matched",
        companyValue,
        extractedNumericSummary: reqFormatted,
        explanation: `Your declared ${metricLabel} (${formatCrores(
          declaredCrores
        )}) meets or exceeds the extracted requirement (${reqFormatted}). Keep UDIN CA certification ready.`,
      };
    }

    if (declaredCrores < lenient) {
      return {
        status: "not_matched",
        companyValue,
        extractedNumericSummary: reqFormatted,
        explanation: `Your declared ${metricLabel} (${companyValue}) is below the extracted threshold (${reqFormatted}).`,
      };
    }

    return {
      status: "review",
      companyValue,
      extractedNumericSummary: reqFormatted,
      explanation: `Your declared ${metricLabel} (${companyValue}) falls between stated tender tiers (${reqFormatted}). Confirm exact audited balance sheet figures.`,
    };
  }

  const combinedLower = `${extractedValue} ${requirementText}`.toLowerCase();
  if (/\bpositive\b/i.test(combinedLower)) {
    if (declaredCrores > 0) {
      return {
        status: "matched",
        companyValue,
        explanation: `Your declared ${metricLabel} (${companyValue}) demonstrates positive financial standing. Keep UDIN CA certification ready.`,
      };
    }
    return {
      status: "not_matched",
      companyValue,
      explanation: `Your declared ${metricLabel} (${companyValue}) does not satisfy a positive ${metricLabel} requirement.`,
    };
  }

  return {
    status: "review",
    companyValue,
    explanation: `Declared ${metricLabel} (${companyValue}) is recorded, but the tender clause does not state an unambiguous numeric threshold. Verify against audited CA certificates.`,
  };
}

/**
 * Shared evaluator for any financial clause (turnover vs net worth vs working capital vs other metrics).
 */
export function evaluateFinancialRequirement(
  params: {
    requirementText: string;
    extractedValue?: string;
    fallbackTurnoverMinCrores?: number;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  },
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const combined = `${params.extractedValue || ""} ${params.requirementText}`;
  const nonTurnoverMetric = isNonTurnoverFinancialMetric(combined);
  const turnoverMentioned = isTurnoverRequirement(combined);

  if (!turnoverMentioned && nonTurnoverMetric) {
    if (nonTurnoverMetric === "net worth") {
      return evaluateScalarFinancialMetric({
        metricLabel: "Net worth",
        declaredCrores: profile?.netWorthCrores,
        requirementText: params.requirementText,
        extractedValue: params.extractedValue,
        isAmbiguous: params.isAmbiguous,
        hasConflict: params.hasConflict,
      });
    }

    if (nonTurnoverMetric === "working capital / liquidity") {
      return evaluateScalarFinancialMetric({
        metricLabel: "Working capital",
        declaredCrores: profile?.workingCapitalCrores,
        requirementText: params.requirementText,
        extractedValue: params.extractedValue,
        isAmbiguous: params.isAmbiguous,
        hasConflict: params.hasConflict,
      });
    }

    const companyValue = profile?.annualTurnover
      ? "Not captured in profile (turnover only)"
      : "Not provided in profile";
    return {
      status: "not_available",
      companyValue,
      explanation: `Your company profile does not record ${nonTurnoverMetric}. Verify this financial criterion against your audited balance sheet and CA certificates.`,
    };
  }

  if (!turnoverMentioned && !params.fallbackTurnoverMinCrores) {
    return {
      status: "not_available",
      companyValue: "Not captured in profile",
      explanation:
        "This financial requirement cannot be matched automatically against your company profile fields. Verify against audited financial documents.",
    };
  }

  return evaluateTurnoverRequirement(
    {
      requirementText: params.requirementText,
      extractedValue: params.extractedValue,
      fallbackMinCrores: params.fallbackTurnoverMinCrores,
      isAmbiguous: params.isAmbiguous,
      hasConflict: params.hasConflict,
    },
    profile
  );
}

/**
 * Parses operational tenure years AND project-specific work-order requirements from text.
 */
export function parseExperienceRequirement(
  requirementText: string,
  extractedValue = ""
): ParsedExperienceRequirement {
  const combined = `${extractedValue} ${requirementText}`.trim();
  const lower = combined.toLowerCase();

  const isWorkOrderRequirement =
    /\b(?:similar\s+(?:(?:completed|executed|govt|government|psu|govt\/psu|central|state|relevant|nature|of)\s+){0,3}(?:work|works|project|projects|contract|contracts|assignment|supply|supplies)|similar\s+nature|work\s+order|purchase\s+order|(?:completed|executed|successfully\s+executed)\s+(?:(?:one|two|three|four|five|\d+|at\s+least|similar|govt|government|psu|govt\/psu)\s+){0,3}(?:work|works|project|projects|contract|contracts|order|orders)|single\s+(?:(?:similar|govt|psu|completed)\s+){0,2}(?:work|project|contract)|(?:one|two|three|four|five|\d+)\s+(?:(?:similar|completed|executed|govt|government|psu|govt\/psu|relevant)\s+){1,3}(?:work|works|project|projects|contract|contracts)|execution\s+of\s+(?:similar|at\s+least)|completion\s+certificate|psu\s+project|govt\/psu\s+project)\b/i.test(
      lower
    );

  // Extract project count if present
  let requiredProjectCount: number | null = null;
  if (isWorkOrderRequirement) {
    const countWordMap: Record<string, number> = {
      one: 1,
      single: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
    };
    const countMatch = lower.match(
      /\b(one|single|two|three|four|five|\d+)\s+(?:(?:similar|completed|executed|successfully|govt|government|psu|govt\/psu|relevant)\s+)*(?:work|works|project|projects|contract|contracts|order|orders)\b/i
    );
    if (countMatch) {
      const raw = countMatch[1].toLowerCase();
      requiredProjectCount = countWordMap[raw] ?? Number.parseInt(raw, 10);
      if (!Number.isFinite(requiredProjectCount)) requiredProjectCount = null;
    }
  }

  const requiresGovtOrPsu = /\b(?:govt|government|psu|public\s+sector|central|state|ministry|municipal)\b/i.test(
    lower
  );

  // Extract monetary values when it's a work-order requirement (or if extractedValue mentions money)
  const moneyFromExtracted = extractedValue
    ? parseMonetaryAmountsCrores(extractedValue)
    : null;
  const moneyFromReq = parseMonetaryAmountsCrores(requirementText);
  const workOrderValuesCrores =
    moneyFromExtracted && moneyFromExtracted.amountsCrores.length > 0
      ? moneyFromExtracted.amountsCrores
      : moneyFromReq.amountsCrores;
  const hasUnsupportedCurrency = Boolean(
    moneyFromExtracted?.hasUnsupportedCurrency || moneyFromReq.hasUnsupportedCurrency
  );

  // Extract operational tenure years while excluding lookback windows ("in past 4 years") and contract/warranty durations
  const tenureYears: number[] = [];

  const tenurePatterns = [
    /(?:minimum|min\.?|at\s+least|not\s+less\s+than|>=|≥)?\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?)\s*)?(?:years?|yrs?)\s+(?:of\s+)?(?:continuous\s+|commercial\s+|relevant\s+|domain\s+|prior\s+|operational\s+|business\s+|industry\s+)?(?:experience|operations|operational\s+tenure|tenure|standing|vintage|existence|track\s+record|in\s+business|in\s+operation)/gi,
    /(?:experience|operational\s+tenure|tenure|standing|vintage|existence|in\s+business)\s*(?:of|:|-|not\s+less\s+than)?\s*(?:minimum|min\.?|at\s+least|>=|≥)?\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?)\s*)?(?:years?|yrs?)/gi,
  ];

  const isExcludedWindowContext = (textBefore: string, textAfter: string): boolean => {
    const pre = textBefore.slice(-35).toLowerCase();
    const post = textAfter.slice(0, 35).toLowerCase();
    if (
      /\b(?:in|over|during|within)\s+(?:the\s+)?(?:last|past|preceding|previous)\s*$/i.test(pre) ||
      /\b(?:last|past|preceding|previous)\s*$/i.test(pre) ||
      /\b(?:warranty|support|maintenance|camc|o&m|lock-?in|contract\s+period|validity)\s+(?:for|of)?\s*$/i.test(
        pre
      )
    ) {
      return true;
    }
    if (/^\s*(?:warranty|support|maintenance|camc|o&m|contract|validity)\b/i.test(post)) {
      return true;
    }
    return false;
  };

  for (const regex of tenurePatterns) {
    for (const match of combined.matchAll(regex)) {
      const idx = match.index ?? 0;
      const before = combined.slice(0, idx);
      const after = combined.slice(idx + match[0].length);
      if (isExcludedWindowContext(before, after)) continue;

      const y1 = Number.parseFloat(match[1]);
      if (Number.isFinite(y1) && y1 > 0 && y1 <= 50) tenureYears.push(y1);
      if (match[2]) {
        const y2 = Number.parseFloat(match[2]);
        if (Number.isFinite(y2) && y2 > 0 && y2 <= 50) tenureYears.push(y2);
      }
    }
  }

  // Months-based tenure (e.g., "36 months experience")
  const monthsRegex =
    /(?:minimum|at\s+least|not\s+less\s+than)?\s*(\d+)\s*months?\s+(?:of\s+)?(?:relevant\s+|operational\s+|commercial\s+)?(?:experience|tenure|operations)/gi;
  for (const match of combined.matchAll(monthsRegex)) {
    const idx = match.index ?? 0;
    if (
      isExcludedWindowContext(
        combined.slice(0, idx),
        combined.slice(idx + match[0].length)
      )
    ) {
      continue;
    }
    const months = Number.parseInt(match[1], 10);
    if (Number.isFinite(months) && months > 0 && months <= 600) {
      tenureYears.push(Number((months / 12).toFixed(2)));
    }
  }

  // Simple fallback if extractedValue is e.g. "3 Years" and not a lookback/work-order item
  if (tenureYears.length === 0 && extractedValue && !isWorkOrderRequirement) {
    const simpleMatch = extractedValue.match(
      /^\s*(?:>=|≥|min\.?|minimum|at\s+least)?\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i
    );
    if (simpleMatch) {
      const val = Number.parseFloat(simpleMatch[1]);
      if (Number.isFinite(val) && val > 0 && val <= 50) {
        tenureYears.push(val);
      }
    }
  }

  return {
    tenureYears,
    isWorkOrderRequirement,
    workOrderValuesCrores,
    requiredProjectCount,
    requiresGovtOrPsu,
    hasUnsupportedCurrency,
  };
}

/**
 * Shared numerical evaluator for tenure + project-specific work order requirements.
 */
export function evaluateExperienceRequirement(
  params: {
    requirementText: string;
    extractedValue?: string;
    fallbackExperienceYears?: number;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  },
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const {
    requirementText,
    extractedValue = "",
    fallbackExperienceYears,
    isAmbiguous,
    hasConflict,
  } = params;

  const parsed = parseExperienceRequirement(requirementText, extractedValue);
  const expText = profile?.yearsInBusiness?.trim() || "";
  const hasProjectData = typeof profile?.largestProjectValueCrores === "number";

  if (hasConflict) {
    return {
      status: "review",
      companyValue: expText || "Not provided in profile",
      explanation:
        "Conflicting experience criteria were detected across sections of the tender document. Confirm exact qualification rules via pre-bid clarification.",
    };
  }

  if (isAmbiguous) {
    return {
      status: "review",
      companyValue: expText || "Not provided in profile",
      explanation:
        "Experience criterion contains discretionary or conditional language. Verify eligibility details during pre-bid review.",
    };
  }

  // 1. Evaluate project-specific work order requirement if present (plus any co-occurring tenure requirement)
  if (parsed.isWorkOrderRequirement) {
    let tenureOutcome: ComparisonOutcome | null = null;
    if (parsed.tenureYears.length > 0 && profile && expText) {
      const expBounds = getExperienceRangeBounds(expText);
      if (expBounds) {
        const res = compareRangeToThreshold(expBounds, parsed.tenureYears);
        const maxReqYrs = Math.max(...parsed.tenureYears);
        if (res === "not_matched") {
          tenureOutcome = {
            status: "not_matched",
            companyValue: expText,
            extractedNumericSummary: `${maxReqYrs} years`,
            explanation: `Declared business tenure (${expText}) is below the ${maxReqYrs}-year requirement included in this clause.`,
          };
        } else if (res === "review") {
          tenureOutcome = {
            status: "review",
            companyValue: expText,
            extractedNumericSummary: `${maxReqYrs} years`,
            explanation: `Tenure threshold (${maxReqYrs} years) falls within your declared range (${expText}).`,
          };
        }
      }
    }

    if (parsed.hasUnsupportedCurrency) {
      return {
        status: tenureOutcome?.status === "not_matched" ? "not_matched" : "review",
        companyValue: hasProjectData
          ? `Largest project: ₹${profile?.largestProjectValueCrores} Cr`
          : "Past work-order values not in profile",
        explanation:
          tenureOutcome?.status === "not_matched"
            ? `${tenureOutcome.explanation} Additionally, project work-order threshold is in a non-INR currency.`
            : "Project work-order threshold is in a non-INR currency. Manually verify historical work orders against currency-adjusted limits.",
      };
    }

    if (parsed.workOrderValuesCrores.length > 0) {
      const minWorkVal = Math.min(...parsed.workOrderValuesCrores);
      const maxWorkVal = Math.max(...parsed.workOrderValuesCrores);
      const formattedWorkVal =
        minWorkVal === maxWorkVal
          ? formatCrores(maxWorkVal)
          : `${formatCrores(minWorkVal)}–${formatCrores(maxWorkVal)}`;

      if (!hasProjectData) {
        if (tenureOutcome?.status === "not_matched") {
          return {
            status: "not_matched",
            companyValue: `${expText} tenure (work-order values not stored)`,
            extractedNumericSummary: formattedWorkVal,
            explanation: `${tenureOutcome.explanation} Past work-order values (${formattedWorkVal}) are also not stored in your profile.`,
          };
        }

        const turnoverBounds = getTurnoverRangeBounds(profile?.annualTurnover);
        const turnoverWarning =
          turnoverBounds !== null &&
          turnoverBounds.max !== null &&
          turnoverBounds.max < minWorkVal
            ? ` Note: the single work-order value (${formattedWorkVal}) exceeds your declared annual turnover upper bound (${profile?.annualTurnover}).`
            : "";

        return {
          status: "not_available",
          companyValue: expText
            ? `${expText} tenure (work-order values not stored)`
            : "Past work-order values not in profile",
          extractedNumericSummary: formattedWorkVal,
          explanation: `Tender requires completed work order(s) of ${formattedWorkVal}${
            parsed.requiresGovtOrPsu ? " for Govt/PSU clients" : ""
          }. Your company profile does not store past project values—verify work completion certificates manually.${turnoverWarning}`,
        };
      }

      const projectVal = profile!.largestProjectValueCrores!;
      const projectCount = profile?.completedSimilarProjectsCount;

      if (projectVal < minWorkVal) {
        return {
          status: "not_matched",
          companyValue: `Largest completed project: ${formatCrores(projectVal)}`,
          extractedNumericSummary: formattedWorkVal,
          explanation: `Declared largest completed project (${formatCrores(
            projectVal
          )}) is below the extracted work-order threshold (${formattedWorkVal}).`,
        };
      }

      if (
        parsed.requiredProjectCount !== null &&
        typeof projectCount === "number" &&
        projectCount < parsed.requiredProjectCount
      ) {
        return {
          status: "not_matched",
          companyValue: `${projectCount} completed projects (largest ${formatCrores(projectVal)})`,
          extractedNumericSummary: `${parsed.requiredProjectCount}x ${formattedWorkVal}`,
          explanation: `Tender requires ${parsed.requiredProjectCount} completed project(s) while profile records ${projectCount}.`,
        };
      }

      if (tenureOutcome?.status === "not_matched") {
        return {
          status: "not_matched",
          companyValue: `${expText}; largest project ${formatCrores(projectVal)}`,
          extractedNumericSummary: formattedWorkVal,
          explanation: `${tenureOutcome.explanation} Declared project value (${formatCrores(
            projectVal
          )}) meets the ${formattedWorkVal} work-order threshold.`,
        };
      }

      const govtPsuAligned =
        !parsed.requiresGovtOrPsu || profile?.hasGovtOrPsuExperience === true;

      if (parsed.requiresGovtOrPsu && profile?.hasGovtOrPsuExperience === false) {
        return {
          status: "not_matched",
          companyValue: `Largest project: ${formatCrores(projectVal)} (No Govt/PSU history declared)`,
          extractedNumericSummary: formattedWorkVal,
          explanation: `Tender requires prior Central/State Govt or PSU work orders, whereas your profile indicates no Govt/PSU client project history.`,
        };
      }

      // If project value >= strictest, count is verified, tenure not ambiguous, and Govt/PSU requirement is satisfied
      if (
        projectVal >= maxWorkVal &&
        tenureOutcome?.status !== "review" &&
        govtPsuAligned &&
        (parsed.requiredProjectCount === null ||
          parsed.requiredProjectCount <= 1 ||
          (typeof projectCount === "number" &&
            projectCount >= parsed.requiredProjectCount))
      ) {
        return {
          status: "matched",
          companyValue: `${
            parsed.requiresGovtOrPsu ? "Govt/PSU track record; " : ""
          }Largest project: ${formatCrores(projectVal)}${
            typeof projectCount === "number" ? ` (${projectCount} projects)` : ""
          }`,
          extractedNumericSummary: formattedWorkVal,
          explanation: `Declared project value (${formatCrores(
            projectVal
          )})${
            parsed.requiresGovtOrPsu ? " and Govt/PSU client history" : ""
          } meet the required threshold (${formattedWorkVal}). Keep signed client completion certificates ready.`,
        };
      }

      return {
        status: "review",
        companyValue: `Largest project: ${formatCrores(projectVal)}`,
        extractedNumericSummary: formattedWorkVal,
        explanation: `Declared project value (${formatCrores(
          projectVal
        )}) meets or overlaps threshold (${formattedWorkVal}), but ${
          parsed.requiresGovtOrPsu
            ? "Govt/PSU client alignment and "
            : ""
        }similar-scope completion certificates${
          tenureOutcome ? ` and ${tenureOutcome.extractedNumericSummary} tenure` : ""
        } require manual verification.`,
      };
    }

    if (tenureOutcome?.status === "not_matched") {
      return {
        status: "not_matched",
        companyValue: expText,
        extractedNumericSummary: tenureOutcome.extractedNumericSummary,
        explanation: `${tenureOutcome.explanation} Specific similar-project completion certificates are also required.`,
      };
    }

    // Qualitative similar-work requirement (no rupee threshold)
    const expNotes = profile?.relevantProjectExperience?.trim();
    return {
      status: expText ? "review" : "not_available",
      companyValue: expText
        ? `${expText} tenure${expNotes ? ` (${expNotes.slice(0, 60)})` : " (completion certificates unverified)"}`
        : "Not provided in profile",
      explanation:
        "Tender requires specific past project completion certificates of similar nature. Business tenure alone is not sufficient evidence—verify signed work completion certificates.",
    };
  }

  // 2. Evaluate operational years / business tenure requirement
  const requiredYearsList =
    parsed.tenureYears.length > 0
      ? parsed.tenureYears
      : typeof fallbackExperienceYears === "number" && fallbackExperienceYears > 0
      ? [fallbackExperienceYears]
      : [];

  if (!profile || !expText) {
    return {
      status: "not_available",
      companyValue: "Not provided in profile",
      extractedNumericSummary:
        requiredYearsList.length > 0
          ? `${Math.max(...requiredYearsList)} years`
          : undefined,
      explanation:
        "Years in business is not provided in your company profile. Add your operational tenure to evaluate this requirement.",
    };
  }

  if (requiredYearsList.length === 0) {
    return {
      status: "review",
      companyValue: expText,
      explanation: `No unambiguous minimum years threshold could be parsed from "${extractedValue || requirementText}". Manually verify experience criteria against your track record (${expText}).`,
    };
  }

  const expBounds = getExperienceRangeBounds(expText);
  if (!expBounds) {
    return {
      status: "not_available",
      companyValue: expText,
      explanation: `Declared experience range ("${expText}") could not be parsed numerically. Update your company profile.`,
    };
  }

  const strictestYears = Math.max(...requiredYearsList);
  const lenientYears = Math.min(...requiredYearsList);
  const reqLabel =
    strictestYears === lenientYears
      ? `${strictestYears} year${strictestYears === 1 ? "" : "s"}`
      : `${lenientYears}–${strictestYears} years`;

  const outcome = compareRangeToThreshold(expBounds, requiredYearsList);

  if (outcome === "matched") {
    return {
      status: "matched",
      companyValue: expText,
      extractedNumericSummary: reqLabel,
      explanation: `Your declared operational tenure (${expText}) meets the extracted minimum experience (${reqLabel}). Keep incorporation and client track-record documents ready.`,
    };
  }

  if (outcome === "review") {
    return {
      status: "review",
      companyValue: expText,
      extractedNumericSummary: reqLabel,
      explanation: `The required experience (${reqLabel}) falls within your declared range (${expText}). Confirm exact incorporation date and check if MSME/DPIIT Startup relaxations apply.`,
    };
  }

  return {
    status: "not_matched",
    companyValue: expText,
    extractedNumericSummary: reqLabel,
    explanation: `Your declared business tenure (${expText}) is below the required minimum (${reqLabel}). Check whether DPIIT Startup or MSE experience waivers apply.`,
  };
}

interface ParsedCertificationSpec {
  isoNumbers: Array<{ number: string; year: string | null }>;
  cmmiLevel: number | null;
  trackableKeys: string[];
  hasSpecialDomainQualifier: boolean;
}

function parseCertificationTokens(text: string): ParsedCertificationSpec {
  const source = text || "";
  const isoNumbers: Array<{ number: string; year: string | null }> = [];

  const isoRegex = /\biso(?:\/iec)?\s*(\d{4,5})(?::(\d{4}))?\b/gi;
  for (const m of source.matchAll(isoRegex)) {
    isoNumbers.push({
      number: m[1],
      year: m[2] ?? null,
    });
  }

  let cmmiLevel: number | null = null;
  const cmmiMatch = source.match(/\bcmmi\s*(?:level\s*)?(\d)(\+)?\b/i);
  if (cmmiMatch) {
    cmmiLevel = Number.parseInt(cmmiMatch[1], 10);
  }

  const trackableKeys: string[] = [];
  for (const entry of TRACKABLE_CERTIFICATION_PATTERNS) {
    if (entry.patterns.some((p) => p.test(source))) {
      trackableKeys.push(entry.key);
    }
  }

  const hasSpecialDomainQualifier =
    /\b(?:electrical|civil|cpwd|pwd|telecom|telecommunication|composite|ht|lt)\b/i.test(
      source
    );

  return {
    isoNumbers,
    cmmiLevel,
    trackableKeys,
    hasSpecialDomainQualifier,
  };
}

function matchSingleCertificationClause(
  clauseText: string,
  declaredCerts: string[]
): { result: "matched" | "review" | "not_matched" | "not_available"; matchedNames: string[] } {
  const reqSpec = parseCertificationTokens(clauseText);
  const declaredSpecs = declaredCerts.map((cert) => ({
    raw: cert,
    spec: parseCertificationTokens(cert),
  }));

  const matchedNames: string[] = [];

  // 1. Check ISO standards
  if (reqSpec.isoNumbers.length > 0) {
    let anyIsoMatched = false;
    let needsYearReview = false;

    for (const reqIso of reqSpec.isoNumbers) {
      for (const held of declaredSpecs) {
        const heldIso = held.spec.isoNumbers.find((i) => i.number === reqIso.number);
        if (heldIso) {
          anyIsoMatched = true;
          matchedNames.push(held.raw);
          if (reqIso.year && heldIso.year && reqIso.year !== heldIso.year) {
            needsYearReview = true;
          } else if (reqIso.year && !heldIso.year) {
            needsYearReview = true;
          }
        }
      }
    }

    if (anyIsoMatched) {
      return {
        result: needsYearReview ? "review" : "matched",
        matchedNames,
      };
    }

    // ISO 9001 and ISO 27001 are selectable checkboxes in CompanyProfileForm
    const isTrackableIso = reqSpec.isoNumbers.some(
      (i) => i.number === "9001" || i.number === "27001"
    );
    return {
      result: isTrackableIso ? "not_matched" : "not_available",
      matchedNames: [],
    };
  }

  // 2. Check CMMI Level
  if (reqSpec.cmmiLevel !== null) {
    const heldCmmi = declaredSpecs.find((h) => h.spec.cmmiLevel !== null);
    if (heldCmmi && heldCmmi.spec.cmmiLevel !== null) {
      if (heldCmmi.spec.cmmiLevel >= reqSpec.cmmiLevel) {
        return { result: "matched", matchedNames: [heldCmmi.raw] };
      }
      return { result: "not_matched", matchedNames: [] };
    }
    return { result: "not_matched", matchedNames: [] };
  }

  // 3. Check known trackable standard registrations (MSME, GST, Startup India, GeM, NSIC, Class 1)
  if (reqSpec.trackableKeys.length > 0) {
    for (const key of reqSpec.trackableKeys) {
      const held = declaredSpecs.find((h) => h.spec.trackableKeys.includes(key));
      if (held) {
        matchedNames.push(held.raw);
      }
    }

    if (matchedNames.length > 0) {
      // Generic "Class 1 Contractor" cannot confirm specialized CPWD/Electrical enlistment without review
      if (
        reqSpec.trackableKeys.includes("class_1_contractor") &&
        reqSpec.hasSpecialDomainQualifier &&
        !declaredSpecs.some(
          (h) =>
            h.spec.trackableKeys.includes("class_1_contractor") &&
            h.spec.hasSpecialDomainQualifier
        )
      ) {
        return { result: "review", matchedNames };
      }
      return { result: "matched", matchedNames };
    }

    return { result: "not_matched", matchedNames: [] };
  }

  // 4. Recognized specialized accreditation codes & normalized custom matches
  const specializedTags = [
    "stqc",
    "cdsco",
    "dgca",
    "ibr",
    "mnre",
    "arai",
    "nabl",
    "epfo",
    "esic",
    "griha",
    "ce ",
    "bis",
  ];
  const normalizedClause = clauseText.toLowerCase().trim();
  for (const tag of specializedTags) {
    if (normalizedClause.includes(tag)) {
      const heldTag = declaredCerts.find((c) => c.toLowerCase().includes(tag));
      if (heldTag) {
        return { result: "matched", matchedNames: [heldTag] };
      }
    }
  }

  const directHit = declaredCerts.find(
    (c) =>
      normalizedClause.includes(c.toLowerCase()) ||
      c.toLowerCase().includes(normalizedClause)
  );
  if (directHit) {
    return { result: "matched", matchedNames: [directHit] };
  }

  // Specialized/niche statutory licenses (CDSCO, STQC, DGCA, IBR, MNRE, ARAI, NABL, etc.) aren't checked as not_matched if omitted
  return { result: "not_available", matchedNames: [] };
}

/**
 * Shared evaluator for a single certification requirement (supports "A or B" alternatives and "A & B" lists).
 */
export function evaluateCertificationRequirement(
  params: {
    requirementText: string;
    extractedValue?: string;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  },
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const { requirementText, extractedValue = "", isAmbiguous, hasConflict } = params;
  const declared = profile?.certifications ?? [];

  if (!profile || declared.length === 0) {
    return {
      status: "not_available",
      companyValue: "None declared",
      explanation:
        "No government registrations or certifications are declared in your company profile.",
    };
  }

  if (hasConflict || isAmbiguous) {
    return {
      status: "review",
      companyValue: declared.join(", "),
      explanation:
        "Certification criteria contain conditional or conflicting language. Confirm exact required accreditations in the tender clauses.",
    };
  }

  const targetText = extractedValue.trim() || requirementText.trim();
  const isConditionalOrOptional =
    /\b(?:preferred|desirable|optional|recommended|if\s+applicable|equivalent|may\s+be)\b/i.test(
      `${requirementText} ${extractedValue}`
    );

  // Handle "X or Y" alternatives cleanly (satisfy if any alternative matches)
  const orSegments = targetText
    .split(/\s+\bor\b\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (orSegments.length > 1) {
    const outcomes = orSegments.map((seg) =>
      matchSingleCertificationClause(seg, declared)
    );
    const matchedAlt = outcomes.find((o) => o.result === "matched");
    if (matchedAlt) {
      return {
        status: "matched",
        companyValue: `Holds ${matchedAlt.matchedNames.join(", ")}`,
        explanation: `Your profile includes ${matchedAlt.matchedNames.join(
          ", "
        )}, which satisfies one of the accepted options (${targetText}). Ensure the certificate is valid on the bid deadline.`,
      };
    }
    const reviewAlt = outcomes.find((o) => o.result === "review");
    if (reviewAlt) {
      return {
        status: "review",
        companyValue: declared.join(", "),
        explanation: `Partial certification alignment (${reviewAlt.matchedNames.join(
          ", "
        )}). Verify exact issuing authority / class requirements for ${targetText}.`,
      };
    }
    const allUnmet = outcomes.every((o) => o.result === "not_matched");
    return {
      status: allUnmet && !isConditionalOrOptional ? "not_matched" : allUnmet ? "review" : "not_available",
      companyValue: "Not declared in profile",
      explanation: allUnmet
        ? `None of the required certifications (${targetText}) are selected in your company profile.`
        : `Specialized certification (${targetText}) is not captured in your standard profile checkboxes; confirm whether you hold it before bidding.`,
    };
  }

  // Handle "A & B" / "A and B" combined requirements
  const andSegments = targetText
    .split(/\s+(?:&|\band\b)\s+/i)
    .map((s) => s.trim())
    .filter((s) => parseCertificationTokens(s).isoNumbers.length > 0 || parseCertificationTokens(s).trackableKeys.length > 0 || parseCertificationTokens(s).cmmiLevel !== null);

  const segmentsToCheck = andSegments.length > 1 ? andSegments : [targetText];
  const segmentOutcomes = segmentsToCheck.map((seg) =>
    matchSingleCertificationClause(seg, declared)
  );

  const allMatched = segmentOutcomes.every((o) => o.result === "matched");
  const anyMatchedOrReview = segmentOutcomes.some(
    (o) => o.result === "matched" || o.result === "review"
  );
  const anyNotMatched = segmentOutcomes.some((o) => o.result === "not_matched");

  if (allMatched) {
    const names = Array.from(
      new Set(segmentOutcomes.flatMap((o) => o.matchedNames))
    );
    return {
      status: "matched",
      companyValue: `Holds ${names.join(", ")}`,
      explanation: `Your profile lists ${names.join(
        ", "
      )}. Ensure the certificate remains valid as on the tender submission date.`,
    };
  }

  if (anyMatchedOrReview) {
    const names = Array.from(
      new Set(segmentOutcomes.flatMap((o) => o.matchedNames))
    );
    return {
      status: "review",
      companyValue: names.length > 0 ? `Holds ${names.join(", ")}` : declared.join(", "),
      explanation: `Partial match for ${targetText}. Verify missing or specialized accreditation terms before submission.`,
    };
  }

  if (anyNotMatched) {
    if (isConditionalOrOptional) {
      return {
        status: "review",
        companyValue: "Not declared in profile",
        explanation: `Certification (${targetText}) is not selected in your profile, though the tender mentions optional/equivalent conditions. Verify whether it is strictly mandatory.`,
      };
    }
    const hasMsmeOrStartup = declared.some((c) =>
      /\b(?:msme|udyam|startup|dpiit)\b/i.test(c)
    );
    return {
      status: "not_matched",
      companyValue: "Not declared in profile",
      explanation: hasMsmeOrStartup
        ? `Required certification (${targetText}) is not selected in your profile. Unless an explicit MSME/Startup waiver applies in the RFP, missing this mandatory credential risks disqualification.`
        : `Required certification (${targetText}) was not found among your declared certifications (${declared.join(", ")}).`,
    };
  }

  return {
    status: "not_available",
    companyValue: "Not captured in standard profile",
    explanation: `Specialized license/certification (${targetText}) is not captured in standard company profile checkboxes; verify independently whether your firm holds this credential.`,
  };
}

/**
 * Shared aggregate certification evaluator for Tender card/detail scoring (Criterion 6).
 */
export function evaluateCertificationSet(
  requiredCertifications: string[],
  profile: CompanyProfile | null | undefined
): {
  status: CriterionStatus;
  matched: string[];
  review: string[];
  missing: string[];
  unavailable: string[];
  explanation: string;
} {
  const declared = profile?.certifications ?? [];
  if (!profile || declared.length === 0) {
    return {
      status: "not_available",
      matched: [],
      review: [],
      missing: requiredCertifications,
      unavailable: requiredCertifications,
      explanation: "No government certifications declared in company profile.",
    };
  }

  if (requiredCertifications.length === 0) {
    return {
      status: "matched",
      matched: [],
      review: [],
      missing: [],
      unavailable: [],
      explanation: "No specific mandatory certifications listed for this tender.",
    };
  }

  const matched: string[] = [];
  const review: string[] = [];
  const missing: string[] = [];
  const unavailable: string[] = [];

  for (const cert of requiredCertifications) {
    const res = evaluateCertificationRequirement(
      { requirementText: cert, extractedValue: cert },
      profile
    );
    if (res.status === "matched") matched.push(cert);
    else if (res.status === "review") review.push(cert);
    else if (res.status === "not_matched") missing.push(cert);
    else unavailable.push(cert);
  }

  if (matched.length === requiredCertifications.length) {
    return {
      status: "matched",
      matched,
      review,
      missing,
      unavailable,
      explanation: `Your company holds all required certifications (${matched.join(", ")}).`,
    };
  }

  const hasMsmeOrStartup = declared.some((c) =>
    /\b(?:msme|udyam|startup|dpiit)\b/i.test(c)
  );
  const gaps = [...review, ...missing, ...unavailable];

  if (matched.length > 0 || review.length > 0 || hasMsmeOrStartup) {
    return {
      status: "review",
      matched,
      review,
      missing,
      unavailable,
      explanation: `Holds ${
        matched.length > 0 ? matched.join(", ") : "statutory registrations"
      }. Verify specific licenses: ${gaps.join(", ")}.`,
    };
  }

  if (missing.length === 0 && unavailable.length > 0) {
    return {
      status: "review",
      matched,
      review,
      missing,
      unavailable,
      explanation: `Specialized licenses (${unavailable.join(
        ", "
      )}) are not captured in your standard profile checkboxes; confirm eligibility manually.`,
    };
  }

  return {
    status: "not_matched",
    matched,
    review,
    missing,
    unavailable,
    explanation: `Mandated certifications (${gaps.join(
      ", "
    )}) were not found in your company profile.`,
  };
}

/**
 * Shared industry relevance comparison.
 */
export function evaluateIndustryMatch(
  tenderCategory: string,
  profile: CompanyProfile | null | undefined
): { status: CriterionStatus; relation: "direct" | "related" | "mismatch" | "unknown"; explanation: string } {
  if (!profile || !profile.industry) {
    return {
      status: "not_available",
      relation: "unknown",
      explanation: "Industry not configured in company profile.",
    };
  }

  const normalizedTenderCat = tenderCategory.trim();
  const isDirect =
    profile.industry.toLowerCase() === normalizedTenderCat.toLowerCase();

  if (isDirect) {
    return {
      status: "matched",
      relation: "direct",
      explanation: `Your company operates in ${profile.industry} and this tender aligns with ${normalizedTenderCat} services.`,
    };
  }

  const relatedMap: Partial<Record<IndustryType, string[]>> = {
    "IT & Software": ["Security", "Logistics", "Consulting"],
    Engineering: ["Construction", "Mechanical", "Electrical"],
    Electrical: ["Engineering", "Mechanical"],
    Logistics: ["Consulting", "Security"],
  };

  const relatedList = relatedMap[profile.industry] ?? [];
  const isRelated = relatedList.some(
    (r) => r.toLowerCase() === normalizedTenderCat.toLowerCase()
  );

  if (isRelated) {
    return {
      status: "review",
      relation: "related",
      explanation: `Your company operates in ${profile.industry}, which is adjacent to ${normalizedTenderCat}; verify whether past project credentials qualify for technical evaluation.`,
    };
  }

  if (!normalizedTenderCat || normalizedTenderCat === "General") {
    return {
      status: "review",
      relation: "unknown",
      explanation: `Tender sector is unspecified; verify alignment with your declared domain (${profile.industry}).`,
    };
  }

  return {
    status: "not_matched",
    relation: "mismatch",
    explanation: `Tender requires ${normalizedTenderCat} capabilities, differing from your declared focus (${profile.industry}).`,
  };
}

/**
 * Shared operating location comparison.
 */
export function evaluateLocationMatch(
  tenderLocation: string,
  profile: CompanyProfile | null | undefined
): { status: CriterionStatus; explanation: string } {
  if (
    !profile ||
    ((!profile.operatingStates || profile.operatingStates.length === 0) &&
      !profile.businessLocation)
  ) {
    return {
      status: "not_available",
      explanation: "Operating locations are not declared in company profile.",
    };
  }

  const locLower = (tenderLocation || "").toLowerCase();
  if (!locLower || locLower.includes("unknown") || locLower === "regional") {
    return {
      status: "review",
      explanation:
        "Tender execution location is unspecified or regional; confirm site presence terms in the RFP.",
    };
  }

  const states = profile.operatingStates ?? [];
  const operatesPanIndia = states.some((s) =>
    s.toLowerCase().includes("pan-india")
  );
  const operatesInLocation =
    operatesPanIndia ||
    locLower.includes("pan-india") ||
    states.some((s) => locLower.includes(s.toLowerCase())) ||
    (profile.businessLocation &&
      profile.businessLocation
        .toLowerCase()
        .split(",")
        .some((part) => {
          const trimmed = part.trim();
          return trimmed.length > 2 && locLower.includes(trimmed);
        }));

  if (operatesInLocation) {
    return {
      status: "matched",
      explanation: `Tender location (${tenderLocation}) aligns with your declared operating jurisdictions.`,
    };
  }

  return {
    status: "review",
    explanation: `Tender deployment is in ${tenderLocation}; check whether establishing a local registered office or site presence is mandatory.`,
  };
}

/**
 * Shared conservative technical requirement evaluator.
 * Never marks technical SLAs, staffing headcount, or equipment clauses matched without evidence.
 */
export function evaluateTechnicalRequirement(
  params: {
    requirementText: string;
    extractedValue?: string;
    tenderCategory?: string;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  },
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const {
    requirementText,
    extractedValue = "",
    tenderCategory = "",
    isAmbiguous,
    hasConflict,
  } = params;

  if (!profile || !profile.servicesOffered || !profile.servicesOffered.trim()) {
    return {
      status: "not_available",
      companyValue: "Services not provided in profile",
      explanation:
        "Technical capabilities and services are not configured in your company profile.",
    };
  }

  const companyValue =
    profile.servicesOffered.length > 60
      ? `${profile.servicesOffered.slice(0, 57)}...`
      : profile.servicesOffered;

  if (hasConflict || isAmbiguous) {
    return {
      status: "review",
      companyValue,
      explanation:
        "Technical requirement contains ambiguous or conflicting specifications. Clarify scope details in the pre-bid meeting.",
    };
  }

  const combinedReq = `${extractedValue} ${requirementText}`.toLowerCase();
  const profileCapText = `${profile.servicesOffered} ${profile.companyDescription || ""} ${profile.industry || ""}`.toLowerCase();

  // Specific staffing counts, SLAs, hardware quantities, or third-party OEM authorizations require manual verification
  const requiresSpecificProof =
    /\b(?:\d+x?\s*(?:certified|engineers?|architects?|administrators?|personnel|staff|cameras?|units?|mw|kw|sq\.?\s*km)|uptime|sla|oem|authorization|maf|throughput|bandwidth|latency|lab|nabl|calibration)\b/i.test(
      combinedReq
    );

  const meaningfulReqTokens = combinedReq
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !TECHNICAL_STOPWORDS.has(t));

  const matchedTokens = Array.from(
    new Set(meaningfulReqTokens.filter((t) => profileCapText.includes(t)))
  );

  const categoryMatches =
    Boolean(tenderCategory) &&
    profile.industry?.toLowerCase() === tenderCategory.toLowerCase();

  if (requiresSpecificProof) {
    return {
      status: "review",
      companyValue,
      explanation:
        matchedTokens.length > 0 || categoryMatches
          ? `Domain capabilities (${matchedTokens.slice(0, 3).join(", ") || profile.industry}) appear relevant, but specific technical staffing, SLA, or hardware/OEM proof must be verified against the tender schedule.`
          : "Requires verification of specific technical personnel CVs, equipment specs, SLAs, or OEM authorizations.",
    };
  }

  if (matchedTokens.length >= 2 || (categoryMatches && matchedTokens.length >= 1)) {
    return {
      status: "review",
      companyValue,
      explanation: `Your declared services align on (${matchedTokens
        .slice(0, 3)
        .join(", ")}); review the detailed Bill of Quantities (BoQ) and technical compliance sheet before bidding.`,
    };
  }

  return {
    status: "review",
    companyValue,
    explanation:
      "Technical deliverables require manual comparison against your engineering capacity and the tender's Bill of Quantities (BoQ).",
  };
}

/**
 * Shared conservative legal & statutory registration evaluator.
 */
export function evaluateLegalRequirement(
  params: {
    requirementText: string;
    extractedValue?: string;
    isAmbiguous?: boolean;
    hasConflict?: boolean;
  },
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const { requirementText, extractedValue = "", isAmbiguous, hasConflict } = params;
  const combined = `${extractedValue} ${requirementText}`.toLowerCase();

  if (!profile || !profile.companyName?.trim()) {
    return {
      status: "not_available",
      companyValue: "Company details not configured",
      explanation:
        "Company identity is missing from your profile. Verify statutory incorporation and registration compliance.",
    };
  }

  const companyValue = profile.companyName;

  if (hasConflict || isAmbiguous) {
    return {
      status: "review",
      companyValue,
      explanation:
        "Legal requirement contains conditional terms. Confirm exact documentary format in Instructions to Bidders (ITB).",
    };
  }

  if (/\bgst(?:in)?\b|\bgoods\s+and\s+services\s+tax\b/i.test(combined)) {
    const hasGst = (profile.certifications ?? []).some((c) =>
      /\bgst\b/i.test(c)
    );
    if (hasGst) {
      return {
        status: "matched",
        companyValue: `${companyValue} (GST Registered in profile)`,
        explanation:
          "Your profile declares GST registration. Keep your GSTIN certificate and latest GSTR-3B filing ready.",
      };
    }
    return {
      status: (profile.certifications ?? []).length > 0 ? "not_matched" : "not_available",
      companyValue: `${companyValue} (GST not marked in profile)`,
      explanation:
        "Active GST registration is required. Confirm GSTIN status and latest return filings before bidding.",
    };
  }

  if (/\b(?:incorporated|incorporation|companies\s+act|partnership|llp|registered\s+entity|indian\s+(?:company|entity))\b/i.test(combined)) {
    if (profile.businessLocation?.trim()) {
      return {
        status: "matched",
        companyValue: `${companyValue} (${profile.businessLocation})`,
        explanation: `Registered business identity (${companyValue}) recorded in profile. Prepare Certificate of Incorporation / Partnership Deed.`,
      };
    }
    return {
      status: "review",
      companyValue,
      explanation:
        "Verify corporate incorporation status in India and prepare Certificate of Incorporation.",
    };
  }

  // Affidavits (non-blacklisting), PAN, EPFO, ESIC, PoA, stamp paper require manual preparation/verification
  return {
    status: "review",
    companyValue,
    explanation:
      "Statutory document or undertaking required at bid submission (e.g., notarized affidavit, PAN, EPFO/ESIC, or Power of Attorney); prepare and verify per tender annexures.",
  };
}

export interface GeographicalCriterionInput {
  eligibleStates?: string[];
  eligibleRegions?: string[];
  districtRestrictions?: string[];
  localOfficeRequired?: boolean | null;
  registeredOfficeRequirement?: string;
  branchOfficeRequirement?: string;
  localPresenceRequirement?: string;
  exclusions?: string[];
  requirementText: string;
  extractedValue?: string;
  isAmbiguous?: boolean;
  hasConflict?: boolean;
}

/**
 * Shared conservative evaluator for geographical, regional, district, and local-office restrictions.
 * Never assumes eligibility solely from state co-location or tender authority address.
 */
export function evaluateGeographicalRequirement(
  geo: GeographicalCriterionInput,
  profile: CompanyProfile | null | undefined
): ComparisonOutcome {
  const states = (profile?.operatingStates ?? []).map((s) => s.trim()).filter(Boolean);
  const businessLoc = (profile?.businessLocation || "").trim();

  if (!profile || (states.length === 0 && !businessLoc)) {
    return {
      status: "not_available",
      companyValue: "Operating locations not provided in profile",
      explanation:
        "Operating states and headquarters location are missing from your company profile. Add location details to check regional and office restrictions.",
    };
  }

  const companyValue = [
    businessLoc ? `HQ: ${businessLoc}` : "",
    states.length > 0 ? `Operating: ${states.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  if (geo.hasConflict || geo.isAmbiguous) {
    return {
      status: "review",
      companyValue,
      explanation:
        "Geographical or local-office conditions appear ambiguous or conflicting across clauses. Verify exact jurisdictional eligibility before bidding.",
    };
  }

  const normalize = (val: string) => val.trim().toLowerCase();
  const hqLower = businessLoc.toLowerCase();
  const hqParts = hqLower
    .split(/[,\-/]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3);

  const locationMatchesProfileHq = (target: string): boolean => {
    const t = normalize(target);
    if (!t) return false;
    return hqLower.includes(t) || hqParts.some((part) => t.includes(part));
  };

  const locationCoveredByOperatingStates = (target: string): boolean => {
    const t = normalize(target);
    if (!t) return false;
    if (states.some((s) => normalize(s).includes("pan-india"))) {
      return true;
    }
    return (
      states.some((s) => t.includes(normalize(s)) || normalize(s).includes(t)) ||
      locationMatchesProfileHq(target)
    );
  };

  // 1. Explicit geographical exclusions
  const exclusions = (geo.exclusions ?? []).map((e) => e.trim()).filter(Boolean);
  if (exclusions.length > 0) {
    const hqExcluded = exclusions.some((ex) => locationMatchesProfileHq(ex));
    const nonPanIndiaStates = states.filter((s) => !normalize(s).includes("pan-india"));
    const allOperatingExcluded =
      nonPanIndiaStates.length > 0 &&
      nonPanIndiaStates.every((s) =>
        exclusions.some((ex) => normalize(ex).includes(normalize(s)) || normalize(s).includes(normalize(ex)))
      );

    if (hqExcluded || allOperatingExcluded) {
      return {
        status: "not_matched",
        companyValue,
        explanation: `Your declared business location (${companyValue}) overlaps an explicit geographical exclusion (${exclusions.join(
          ", "
        )}).`,
      };
    }
  }

  const eligibleStates = (geo.eligibleStates ?? []).map((s) => s.trim()).filter(Boolean);
  const eligibleRegions = (geo.eligibleRegions ?? []).map((r) => r.trim()).filter(Boolean);
  const districts = (geo.districtRestrictions ?? []).map((d) => d.trim()).filter(Boolean);

  const hasOfficeClause =
    geo.localOfficeRequired === true ||
    Boolean(geo.registeredOfficeRequirement?.trim()) ||
    Boolean(geo.branchOfficeRequirement?.trim()) ||
    Boolean(geo.localPresenceRequirement?.trim());

  // 2. Local / Registered / Branch office or District restrictions
  if (hasOfficeClause || districts.length > 0) {
    const regReq = (geo.registeredOfficeRequirement || "").trim();
    const officeTargets = [...eligibleStates, ...eligibleRegions, ...districts];
    const hqOutsideRequiredState =
      Boolean(regReq) &&
      eligibleStates.length > 0 &&
      Boolean(businessLoc) &&
      !eligibleStates.some((st) => locationMatchesProfileHq(st)) &&
      !/\bpan-india\b/i.test(eligibleStates.join(" "));

    if (
      hqOutsideRequiredState &&
      !/\b(?:branch|subsequent|within\s+\d+|post[- ]award|or\s+operating)\b/i.test(
        `${regReq} ${geo.requirementText}`
      )
    ) {
      return {
        status: "not_matched",
        companyValue,
        explanation: `Clause restricts registered office eligibility to ${eligibleStates.join(
          ", "
        )}, whereas your declared headquarters is ${businessLoc}.`,
      };
    }

    if (officeTargets.length > 0 && officeTargets.some((t) => locationMatchesProfileHq(t))) {
      return {
        status: "review",
        companyValue,
        explanation: `Your headquarters (${businessLoc}) appears within the stated region, but district/local/registered office mandates require documentary address verification (state co-location alone is insufficient).`,
      };
    }

    return {
      status: "review",
      companyValue,
      explanation: `Tender specifies local office, branch, or district presence (${
        regReq ||
        geo.branchOfficeRequirement ||
        geo.localPresenceRequirement ||
        districts.join(", ") ||
        geo.requirementText
      }). Verify documentary office compliance or post-award setup terms before bidding.`,
    };
  }

  // 3. Pure state or regional scope restrictions (without local office requirement)
  const regionTargets = [...eligibleStates, ...eligibleRegions];
  if (regionTargets.length === 0) {
    return {
      status: "review",
      companyValue,
      explanation:
        "Geographical clause was extracted without explicit state or district boundaries. Verify jurisdictional eligibility directly against the RFP.",
    };
  }

  const allPanIndia = regionTargets.every((r) => /\bpan-india|all\s+india|national\b/i.test(r));
  if (allPanIndia) {
    const reuse = evaluateLocationMatch("Pan-India", profile);
    return {
      status: reuse.status,
      companyValue,
      explanation: `Pan-India eligibility aligns with your declared operating regions (${states.join(", ") || businessLoc}).`,
    };
  }

  // When tender restricts bidders strictly to specific states, general "Pan-India" flag alone needs confirmation
  // unless an explicit state matches operatingStates or headquarters.
  const explicitStateMatch = regionTargets.some((target) => {
    const tNorm = normalize(target);
    return (
      states.some(
        (s) =>
          !normalize(s).includes("pan-india") &&
          (tNorm.includes(normalize(s)) || normalize(s).includes(tNorm))
      ) || locationMatchesProfileHq(target)
    );
  });

  if (explicitStateMatch) {
    return {
      status: "matched",
      companyValue,
      explanation: `Tender's eligible geography (${regionTargets.join(
        ", "
      )}) overlaps your explicitly declared operating jurisdictions (${companyValue}).`,
    };
  }

  if (states.some((s) => normalize(s).includes("pan-india")) || regionTargets.some(locationCoveredByOperatingStates)) {
    return {
      status: "review",
      companyValue,
      explanation: `Tender scope specifies ${regionTargets.join(
        ", "
      )}. Although your profile selects Pan-India, verify whether outside-state registration or local operations are permitted.`,
    };
  }

  return {
    status: "not_matched",
    companyValue,
    explanation: `Eligible geography (${regionTargets.join(
      ", "
    )}) does not match your declared operating locations (${companyValue}).`,
  };
}
