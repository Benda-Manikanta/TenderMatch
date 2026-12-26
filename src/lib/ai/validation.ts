import {
  TenderDocumentAnalysis,
  ExtractedRequirement,
  CriterionStatus,
  RequiredDocumentItem,
  RiskFlagItem,
  ComparisonItem,
} from "@/types";
import { AnalysisValidationResult } from "./types";

const VALID_STATUSES: CriterionStatus[] = [
  "matched",
  "review",
  "not_matched",
  "not_available",
];

const VALID_OVERALL_STATUSES = [
  "Review Required",
  "Potential Match",
  "High Review Gaps",
];

function validateExtractedRequirement(
  item: unknown,
  arrayName: string,
  index: number,
  errors: string[]
): item is ExtractedRequirement {
  if (!item || typeof item !== "object") {
    errors.push(`${arrayName}[${index}] must be an object.`);
    return false;
  }

  const req = item as Record<string, unknown>;
  let isValid = true;

  if (typeof req.id !== "string" || !req.id.trim()) {
    errors.push(`${arrayName}[${index}].id is missing or not a string.`);
    isValid = false;
  }
  if (typeof req.requirement !== "string" || !req.requirement.trim()) {
    errors.push(`${arrayName}[${index}].requirement is missing or empty.`);
    isValid = false;
  }
  if (typeof req.extractedValue !== "string") {
    errors.push(`${arrayName}[${index}].extractedValue must be a string.`);
    isValid = false;
  }
  if (!VALID_STATUSES.includes(req.status as CriterionStatus)) {
    errors.push(
      `${arrayName}[${index}].status "${req.status}" is invalid. Allowed: ${VALID_STATUSES.join(
        ", "
      )}.`
    );
    isValid = false;
  }
  if (typeof req.explanation !== "string" || !req.explanation.trim()) {
    errors.push(`${arrayName}[${index}].explanation is missing or empty.`);
    isValid = false;
  }
  if (typeof req.sourceReference !== "string" || !req.sourceReference.trim()) {
    errors.push(`${arrayName}[${index}].sourceReference must specify a source citation.`);
    isValid = false;
  }

  return isValid;
}

/**
 * Validates that an analysis object matches the strict TenderDocumentAnalysis contract.
 * Protects against malformed, incomplete, or corrupted responses from any provider.
 */
export function validateDocumentAnalysis(data: unknown): AnalysisValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== "object") {
    return {
      valid: false,
      errors: ["Analysis payload must be a non-null JSON object."],
    };
  }

  const obj = data as Record<string, unknown>;

  // Basic identifying fields
  if (typeof obj.id !== "string" || !obj.id.trim()) {
    errors.push("Missing or invalid field: id");
  }
  if (typeof obj.tenderId !== "string" || !obj.tenderId.trim()) {
    errors.push("Missing or invalid field: tenderId");
  }
  if (typeof obj.tenderTitle !== "string" || !obj.tenderTitle.trim()) {
    errors.push("Missing or invalid field: tenderTitle");
  }
  if (typeof obj.documentName !== "string" || !obj.documentName.trim()) {
    errors.push("Missing or invalid field: documentName");
  }
  if (typeof obj.documentSizeFormatted !== "string") {
    errors.push("Missing or invalid field: documentSizeFormatted");
  }
  if (typeof obj.analyzedAt !== "string") {
    errors.push("Missing or invalid field: analyzedAt");
  }

  // Review Status
  if (!VALID_OVERALL_STATUSES.includes(obj.overallReviewStatus as string)) {
    errors.push(
      `Invalid overallReviewStatus "${obj.overallReviewStatus}". Allowed: ${VALID_OVERALL_STATUSES.join(
        ", "
      )}`
    );
  }
  if (typeof obj.statusSummary !== "string") {
    errors.push("Missing or invalid field: statusSummary");
  }
  if (typeof obj.tenderSummary !== "string") {
    errors.push("Missing or invalid field: tenderSummary");
  }

  // Requirement Arrays
  const requirementCategories = [
    "financialRequirements",
    "experienceRequirements",
    "technicalRequirements",
    "certificationRequirements",
    "legalRegistrationRequirements",
  ] as const;

  for (const cat of requirementCategories) {
    if (!Array.isArray(obj[cat])) {
      errors.push(`Requirement category "${cat}" must be an array.`);
    } else {
      (obj[cat] as unknown[]).forEach((item, idx) => {
        validateExtractedRequirement(item, cat, idx, errors);
      });
    }
  }

  if (obj.geographicalRequirements !== undefined) {
    if (!Array.isArray(obj.geographicalRequirements)) {
      errors.push('Requirement category "geographicalRequirements" must be an array when provided.');
    } else {
      (obj.geographicalRequirements as unknown[]).forEach((item, idx) => {
        validateExtractedRequirement(item, "geographicalRequirements", idx, errors);
      });
    }
  }

  // Required Documents
  if (!Array.isArray(obj.requiredDocuments)) {
    errors.push("requiredDocuments must be an array.");
  } else {
    obj.requiredDocuments.forEach((doc: unknown, idx: number) => {
      const d = doc as Partial<RequiredDocumentItem>;
      if (!d || typeof d !== "object" || !d.id || !d.documentName || !d.mandatoryStatus) {
        errors.push(`requiredDocuments[${idx}] is missing required attributes.`);
      }
    });
  }

  // Important Dates
  if (!obj.importantDates || typeof obj.importantDates !== "object") {
    errors.push("importantDates must be an object.");
  } else {
    const dates = obj.importantDates as Record<string, unknown>;
    if (typeof dates.publishedDate !== "string" || typeof dates.submissionDeadline !== "string") {
      errors.push("importantDates must include publishedDate and submissionDeadline.");
    }
  }

  // Fees and EMD
  if (!obj.feesAndEMD || typeof obj.feesAndEMD !== "object") {
    errors.push("feesAndEMD must be an object.");
  } else {
    const fees = obj.feesAndEMD as Record<string, unknown>;
    if (typeof fees.tenderFee !== "string" || typeof fees.emdAmount !== "string") {
      errors.push("feesAndEMD must include tenderFee and emdAmount.");
    }
  }

  // Risk Flags
  if (!Array.isArray(obj.riskFlags)) {
    errors.push("riskFlags must be an array.");
  } else {
    obj.riskFlags.forEach((flag: unknown, idx: number) => {
      const f = flag as Partial<RiskFlagItem>;
      if (!f || typeof f !== "object" || !f.id || !f.title || !f.severity) {
        errors.push(`riskFlags[${idx}] is missing required attributes.`);
      }
    });
  }

  // Side-by-Side Comparison
  if (!Array.isArray(obj.sideBySideComparison)) {
    errors.push("sideBySideComparison must be an array.");
  } else {
    obj.sideBySideComparison.forEach((comp: unknown, idx: number) => {
      const c = comp as Partial<ComparisonItem>;
      if (
        !c ||
        typeof c !== "object" ||
        !c.id ||
        !c.requirementName ||
        !c.tenderRequires ||
        !VALID_STATUSES.includes(c.status as CriterionStatus)
      ) {
        errors.push(`sideBySideComparison[${idx}] is missing required attributes or has invalid status.`);
      }
    });
  }

  // Summary Counts
  if (!obj.summaryCounts || typeof obj.summaryCounts !== "object") {
    errors.push("summaryCounts must be an object.");
  } else {
    const counts = obj.summaryCounts as Record<string, unknown>;
    const countKeys = [
      "totalIdentified",
      "matchedCount",
      "reviewCount",
      "notMatchedCount",
      "notAvailableCount",
    ];
    for (const k of countKeys) {
      if (typeof counts[k] !== "number" || counts[k] < 0) {
        errors.push(`summaryCounts.${k} must be a non-negative number.`);
      }
    }
  }

  if (typeof obj.recommendedNextStep !== "string") {
    errors.push("Missing or invalid field: recommendedNextStep");
  }

  if (obj.provenance !== undefined) {
    if (!obj.provenance || typeof obj.provenance !== "object") {
      errors.push("provenance must be an object when provided.");
    } else {
      const prov = obj.provenance as Record<string, unknown>;
      if (
        typeof prov.providerName !== "string" ||
        !["mock", "openai", "custom"].includes(String(prov.mode)) ||
        typeof prov.isLiveAI !== "boolean" ||
        typeof prov.isDemoData !== "boolean"
      ) {
        errors.push("provenance contains invalid fields.");
      }
    }
  }

  if (obj.documentCoverage !== undefined) {
    if (!obj.documentCoverage || typeof obj.documentCoverage !== "object") {
      errors.push("documentCoverage must be an object when provided.");
    } else {
      const cov = obj.documentCoverage as Record<string, unknown>;
      if (
        typeof cov.totalPages !== "number" ||
        !Array.isArray(cov.includedPages) ||
        !Array.isArray(cov.omittedPages) ||
        typeof cov.isTruncated !== "boolean"
      ) {
        errors.push("documentCoverage contains invalid fields.");
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: data as TenderDocumentAnalysis,
  };
}
