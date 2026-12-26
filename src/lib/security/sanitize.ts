import { CompanyProfile, ExperienceRange, IndustryType, TurnoverRange } from "@/types";

export const MAX_TENDER_ID_LENGTH = 64;
export const MAX_PROFILE_JSON_BYTES = 16 * 1024; // 16 KB
export const MAX_METADATA_JSON_BYTES = 4 * 1024; // 4 KB
export const MAX_MULTIPART_CONTENT_LENGTH_BYTES = 21 * 1024 * 1024; // 20 MB PDF + 1 MB overhead
export const MAX_FILENAME_LENGTH = 255;

const TENDER_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const ALLOWED_INDUSTRIES = new Set<IndustryType>([
  "IT & Software",
  "Construction",
  "Engineering",
  "Electrical",
  "Mechanical",
  "Manufacturing",
  "Consulting",
  "Logistics",
  "Healthcare",
  "Security",
  "Other",
]);

const ALLOWED_TURNOVERS = new Set<TurnoverRange>([
  "Under ₹50 Lakhs",
  "₹50 Lakhs - ₹1 Crore",
  "₹1 Crore - ₹5 Crore",
  "₹5 Crore - ₹15 Crore",
  "₹15 Crore - ₹50 Crore",
  "Above ₹50 Crore",
]);

const ALLOWED_EXPERIENCES = new Set<ExperienceRange>([
  "Less than 1 year",
  "1 - 3 years",
  "3 - 5 years",
  "5 - 10 years",
  "More than 10 years",
]);

/**
 * Redacts common secret/token formats before writing diagnostic logs or messages.
 */
export function redactSecrets(input: string): string {
  return (input || "")
    .replace(/\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_KEY]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}\b/gi, "Bearer [REDACTED]")
    .replace(
      /\b(api[_-]?key|openai[_-]?api[_-]?key|authorization)\s*[:=]\s*["']?[^\s"',}]+/gi,
      "$1=[REDACTED]"
    );
}

/**
 * Produces a concise, single-line sanitized server log string without dumping
 * raw stack objects, request payloads, API keys, or extracted document text.
 */
export function sanitizeLogError(err: unknown): string {
  if (err instanceof Error) {
    const cleanMsg = redactSecrets(err.message).replace(/[\r\n]+/g, " ").slice(0, 300);
    return `${err.name}: ${cleanMsg}`;
  }
  if (typeof err === "string") {
    return redactSecrets(err).replace(/[\r\n]+/g, " ").slice(0, 300);
  }
  return "Unknown error";
}

/**
 * Sanitizes untrusted text before embedding into an AI prompt, stripping control
 * characters and neutralizing delimiter tag escape sequences.
 */
export function sanitizeUntrustedText(input: string, maxLength?: number): string {
  let cleaned = (input || "")
    .replace(/\u0000/g, "")
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/<\/?untrusted_tender_document\b[^>]*>/gi, "[DOCUMENT_TAG_REMOVED]");

  if (typeof maxLength === "number" && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength);
  }
  return cleaned;
}

export function sanitizeFileName(rawName: string | undefined): string {
  const base = (rawName || "tender_document.pdf")
    .replace(/[\x00-\x1f\x7f\\\/]/g, "_")
    .trim();
  if (!base) return "tender_document.pdf";
  return base.slice(0, MAX_FILENAME_LENGTH);
}

export function validateTenderIdInput(
  rawTenderId: FormDataEntryValue | null
): { ok: true; tenderId: string } | { ok: false; code: string; error: string } {
  if (typeof rawTenderId !== "string" || !rawTenderId.trim()) {
    return {
      ok: false,
      code: "MISSING_TENDER_ID",
      error: "Missing required parameter: tenderId",
    };
  }

  const trimmed = rawTenderId.trim();
  if (trimmed.length > MAX_TENDER_ID_LENGTH || !TENDER_ID_PATTERN.test(trimmed)) {
    return {
      ok: false,
      code: "INVALID_TENDER_ID",
      error: "Invalid tenderId format.",
    };
  }

  return { ok: true, tenderId: trimmed };
}

function sanitizeStringField(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val
    .replace(/[\x00-\x1f\x7f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeStringArray(
  val: unknown,
  maxItems: number,
  maxItemLen: number
): string[] {
  if (!Array.isArray(val)) return [];
  const result: string[] = [];
  for (const entry of val) {
    if (result.length >= maxItems) break;
    if (typeof entry !== "string") continue;
    const cleaned = sanitizeStringField(entry, maxItemLen);
    if (cleaned) {
      result.push(cleaned);
    }
  }
  return result;
}

/**
 * Validates and sanitizes an optional companyProfile JSON payload.
 * Preserves guest mode (null) while stripping unexpected/oversized fields.
 */
export function validateAndSanitizeCompanyProfile(
  rawProfile: FormDataEntryValue | null
):
  | { ok: true; profile: CompanyProfile | null }
  | { ok: false; status: number; code: string; error: string } {
  if (rawProfile === null) {
    return { ok: true, profile: null };
  }

  if (typeof rawProfile !== "string") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_COMPANY_PROFILE",
      error: "Invalid companyProfile field format.",
    };
  }

  if (Buffer.byteLength(rawProfile, "utf8") > MAX_PROFILE_JSON_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "PROFILE_TOO_LARGE",
      error: "Company profile payload exceeds the maximum allowed size.",
    };
  }

  const trimmed = rawProfile.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return { ok: true, profile: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      status: 400,
      code: "INVALID_COMPANY_PROFILE",
      error: "Invalid JSON format for companyProfile.",
    };
  }

  if (parsed === null) {
    return { ok: true, profile: null };
  }

  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_COMPANY_PROFILE",
      error: "Invalid companyProfile payload: expected a JSON object.",
    };
  }

  const raw = parsed as Record<string, unknown>;

  const rawIndustry = sanitizeStringField(raw.industry, 60);
  const industry: IndustryType = ALLOWED_INDUSTRIES.has(rawIndustry as IndustryType)
    ? (rawIndustry as IndustryType)
    : ("" as IndustryType);

  const rawTurnover = sanitizeStringField(raw.annualTurnover, 80);
  const annualTurnover: TurnoverRange = ALLOWED_TURNOVERS.has(
    rawTurnover as TurnoverRange
  )
    ? (rawTurnover as TurnoverRange)
    : ("" as TurnoverRange);

  const rawExperience = sanitizeStringField(raw.yearsInBusiness, 80);
  const yearsInBusiness: ExperienceRange = ALLOWED_EXPERIENCES.has(
    rawExperience as ExperienceRange
  )
    ? (rawExperience as ExperienceRange)
    : ("" as ExperienceRange);

  const sanitized: CompanyProfile = {
    companyName: sanitizeStringField(raw.companyName, 200),
    industry,
    businessLocation: sanitizeStringField(raw.businessLocation, 200),
    annualTurnover,
    yearsInBusiness,
    employeeCount: sanitizeStringField(raw.employeeCount, 60),
    servicesOffered: sanitizeStringField(raw.servicesOffered, 1000),
    operatingStates: sanitizeStringArray(raw.operatingStates, 40, 60),
    certifications: sanitizeStringArray(raw.certifications, 30, 100),
    companyDescription: sanitizeStringField(raw.companyDescription, 2000),
  };

  if (
    typeof raw.largestProjectValueCrores === "number" &&
    Number.isFinite(raw.largestProjectValueCrores) &&
    raw.largestProjectValueCrores >= 0 &&
    raw.largestProjectValueCrores <= 1_000_000
  ) {
    sanitized.largestProjectValueCrores = raw.largestProjectValueCrores;
  }

  if (
    typeof raw.completedSimilarProjectsCount === "number" &&
    Number.isFinite(raw.completedSimilarProjectsCount) &&
    raw.completedSimilarProjectsCount >= 0 &&
    raw.completedSimilarProjectsCount <= 10_000
  ) {
    sanitized.completedSimilarProjectsCount = Math.floor(
      raw.completedSimilarProjectsCount
    );
  }

  const relevantProjectExperience = sanitizeStringField(
    raw.relevantProjectExperience,
    1000
  );
  if (relevantProjectExperience) {
    sanitized.relevantProjectExperience = relevantProjectExperience;
  }

  if (typeof raw.hasGovtOrPsuExperience === "boolean") {
    sanitized.hasGovtOrPsuExperience = raw.hasGovtOrPsuExperience;
  }

  if (
    typeof raw.netWorthCrores === "number" &&
    Number.isFinite(raw.netWorthCrores) &&
    raw.netWorthCrores >= -1_000_000 &&
    raw.netWorthCrores <= 1_000_000
  ) {
    sanitized.netWorthCrores = raw.netWorthCrores;
  }

  if (
    typeof raw.workingCapitalCrores === "number" &&
    Number.isFinite(raw.workingCapitalCrores) &&
    raw.workingCapitalCrores >= 0 &&
    raw.workingCapitalCrores <= 1_000_000
  ) {
    sanitized.workingCapitalCrores = raw.workingCapitalCrores;
  }

  return { ok: true, profile: sanitized };
}

/**
 * Validates optional client metadata and extracts only allowlisted scalar fields,
 * preventing client overrides of authoritative tender metadata.
 */
export function validateClientMetadata(
  rawMetadata: FormDataEntryValue | null
):
  | { ok: true; metadata: { uploadedAt?: string } }
  | { ok: false; status: number; code: string; error: string } {
  if (rawMetadata === null) {
    return { ok: true, metadata: {} };
  }

  if (typeof rawMetadata !== "string") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_METADATA",
      error: "Invalid metadata field format.",
    };
  }

  if (Buffer.byteLength(rawMetadata, "utf8") > MAX_METADATA_JSON_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "METADATA_TOO_LARGE",
      error: "Metadata payload exceeds maximum allowed size.",
    };
  }

  const trimmed = rawMetadata.trim();
  if (!trimmed) {
    return { ok: true, metadata: {} };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: true, metadata: {} };
    }
    const obj = parsed as Record<string, unknown>;
    const uploadedAt =
      typeof obj.uploadedAt === "string"
        ? sanitizeStringField(obj.uploadedAt, 64)
        : undefined;
    return {
      ok: true,
      metadata: uploadedAt ? { uploadedAt } : {},
    };
  } catch {
    return { ok: true, metadata: {} };
  }
}
