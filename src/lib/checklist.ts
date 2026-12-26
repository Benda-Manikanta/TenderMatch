import { useSyncExternalStore } from "react";
import {
  ExtractedRequirement,
  RequiredDocumentItem,
  TenderDocumentAnalysis,
} from "@/types";

const CHECKLIST_STORAGE_PREFIX = "tendermatch_checklist_";
const CHECKLIST_UPDATED_EVENT = "tendermatch_checklist_updated";

export type ChecklistRequirementStatus = "mandatory" | "optional" | "unclear";

export type ChecklistCategory =
  | "Financial"
  | "Experience"
  | "Technical"
  | "Certifications"
  | "Statutory & Legal"
  | "Bid Security & Fees"
  | "Submission Documents";

export interface DynamicChecklistItem {
  id: string;
  title: string;
  description: string;
  category: ChecklistCategory;
  requirementStatus: ChecklistRequirementStatus;
  sourceReference?: string;
  sourceSection:
    | "requiredDocuments"
    | "financial"
    | "experience"
    | "technical"
    | "certification"
    | "legal"
    | "feesAndEMD";
}

export interface GeneratedBidChecklist {
  tenderId: string;
  analysisVersion: string;
  documentName: string;
  items: DynamicChecklistItem[];
  counts: {
    total: number;
    mandatory: number;
    optional: number;
    unclear: number;
  };
}

export interface StoredChecklistRecord {
  version: 1;
  tenderId: string;
  analysisVersion: string;
  documentName: string;
  checkedItemIds: string[];
  updatedAt: string;
}

export interface ChecklistStateSnapshot {
  checkedIds: string[];
  isOutdated: boolean;
  previousDocumentName: string | null;
  previousUpdatedAt: string | null;
  matchingCarryoverIds: string[];
}

function normalizeText(value: string | undefined | null): string {
  return (value || "").trim().toLowerCase();
}

function hasValidSourceReference(ref: string | undefined): string | undefined {
  const trimmed = (ref || "").trim();
  if (!trimmed) return undefined;
  return trimmed;
}

function inferDocumentCategory(
  title: string,
  reason: string
): ChecklistCategory {
  const text = `${title} ${reason}`.toLowerCase();

  if (
    /\b(?:emd|earnest\s+money|bid\s+security|tender\s+fee|processing\s+fee|bank\s+guarantee|fdr)\b/i.test(
      text
    )
  ) {
    return "Bid Security & Fees";
  }

  if (
    /\b(?:turnover|financial\s+statement|balance\s+sheet|p&l|profit|net\s+worth|solvency|udin|working\s+capital|audited)\b/i.test(
      text
    )
  ) {
    return "Financial";
  }

  if (
    /\b(?:completion\s+certificate|work\s+order|purchase\s+order|similar\s+(?:work|project)|track\s+record|experience|testimonial)\b/i.test(
      text
    )
  ) {
    return "Experience";
  }

  if (
    /\b(?:iso|cmmi|stqc|cdsco|nabl|dgca|ibr|arai|mnre|certification|accreditation|empanelment|license|udyam|msme|dpiit|startup)\b/i.test(
      text
    )
  ) {
    return "Certifications";
  }

  if (
    /\b(?:incorporation|memorandum|moa|gst|gstin|pan\b|affidavit|non-blacklisting|non-debarment|power\s+of\s+attorney|poa|board\s+resolution|epfo|esic|legal)\b/i.test(
      text
    )
  ) {
    return "Statutory & Legal";
  }

  if (
    /\b(?:technical|boq|bill\s+of\s+quantities|datasheet|compliance\s+matrix|architecture|sla|engineer|architect|oem|authorization)\b/i.test(
      text
    )
  ) {
    return "Technical";
  }

  return "Submission Documents";
}

function classifyRequiredDocStatus(
  doc: RequiredDocumentItem
): ChecklistRequirementStatus {
  const raw = normalizeText(doc.mandatoryStatus);
  const combined = `${doc.documentName} ${doc.reason}`.toLowerCase();

  if (raw === "mandatory") {
    if (/\b(?:if\s+applicable|optional|recommended)\b/i.test(combined)) {
      return "unclear";
    }
    return "mandatory";
  }

  if (raw === "recommended") {
    return "optional";
  }

  if (raw === "conditional") {
    return "unclear";
  }

  if (/\b(?:optional|recommended|desirable|preferred)\b/i.test(combined)) {
    return "optional";
  }

  return "unclear";
}

function classifyExtractedReqStatus(
  req: ExtractedRequirement
): ChecklistRequirementStatus {
  const combined = `${req.requirement} ${req.extractedValue} ${req.explanation}`.toLowerCase();

  if (
    /\b(?:optional|recommended|desirable|preferred)\b/i.test(combined) &&
    !/\bmandatory\b/i.test(combined)
  ) {
    return "optional";
  }

  if (
    /\b(?:conditional|if\s+applicable|may\s+be|at\s+purchaser|discretionary|ambiguous|conflict|not\s+specified|refer\s+to\s+document|unclear)\b/i.test(
      combined
    )
  ) {
    return "unclear";
  }

  if (
    /\b(?:mandatory|must|shall|required|minimum|min\.?|at\s+least|not\s+less\s+than|positive\s+net\s+worth|active\s+gst|non-blacklisting|non-debarment|valid\s+iso|incorporation|uptime|sla)\b/i.test(
      combined
    )
  ) {
    return "mandatory";
  }

  return "unclear";
}

const COVERAGE_PATTERNS: Array<{ id: string; regex: RegExp }> = [
  { id: "iso-9001", regex: /\biso(?:\/iec)?\s*9001\b/i },
  { id: "iso-27001", regex: /\biso(?:\/iec)?\s*27001\b/i },
  { id: "iso-14001", regex: /\biso(?:\/iec)?\s*14001\b/i },
  { id: "iso-45001", regex: /\biso(?:\/iec)?\s*45001\b/i },
  { id: "iso-13485", regex: /\biso(?:\/iec)?\s*13485\b/i },
  { id: "cmmi", regex: /\bcmmi\b/i },
  { id: "incorporation", regex: /\b(?:incorporat(?:ed|ion)|partnership\s+deed|memorandum|companies\s+act)\b/i },
  { id: "turnover", regex: /\b(?:annual\s+)?turnover\b/i },
  { id: "net-worth", regex: /\bnet\s*worth\b/i },
  { id: "experience-work", regex: /\b(?:work\s+completion|completion\s+certificate|similar\s+(?:work|project)|work\s+order|purchase\s+order|operational\s+tenure|continuous\s+commercial\s+operations)\b/i },
  { id: "gst", regex: /\bgst(?:in)?\b/i },
  { id: "pan", regex: /\bpan\s+card\b/i },
  { id: "msme-emd", regex: /\b(?:emd|earnest\s+money|bid\s+security|udyam|msme)\b/i },
  { id: "poa", regex: /\bpower\s+of\s+attorney\b|\bpoa\b/i },
  { id: "affidavit", regex: /\b(?:non-blacklisting|non-debarment|affidavit)\b/i },
];

function extractCoverageKeys(text: string): string[] {
  return COVERAGE_PATTERNS.filter((p) => p.regex.test(text)).map((p) => p.id);
}

function isRequirementAlreadyCovered(
  reqText: string,
  existingTexts: string[],
  existingKeys: Set<string>
): boolean {
  const reqKeys = extractCoverageKeys(reqText);
  if (reqKeys.length > 0 && reqKeys.every((k) => existingKeys.has(k))) {
    return true;
  }

  const normalizedReq = normalizeText(reqText);
  return existingTexts.some(
    (docText) =>
      docText === normalizedReq ||
      (normalizedReq.length >= 12 && docText.includes(normalizedReq))
  );
}

function formatRequirementTitle(
  req: ExtractedRequirement,
  category: ChecklistCategory
): string {
  const extracted = (req.extractedValue || "").trim();
  const full = (req.requirement || "").trim();

  if (extracted && extracted.length >= 6 && extracted.length <= 90) {
    if (category === "Certifications" && !/certif/i.test(extracted)) {
      return `Valid ${extracted} Certificate`;
    }
    return extracted;
  }

  if (full.length <= 95) {
    return full;
  }
  return `${full.slice(0, 92).trim()}...`;
}

function isPlaceholderFeeOrEmd(value: string | undefined): boolean {
  const lower = normalizeText(value);
  if (!lower) return true;
  return (
    /^(?:nil|none|n\/?a|exempted|free|not\s+specified)$/i.test(lower) ||
    lower.startsWith("exempted") ||
    lower.startsWith("free for") ||
    lower.includes("refer to")
  );
}

/**
 * Computes a deterministic version token for an analysis instance so checklist state
 * is bound strictly to that tender + document + saved analysis snapshot.
 */
export function computeAnalysisVersion(
  analysis: TenderDocumentAnalysis | null | undefined,
  savedAt?: string
): string {
  if (!analysis) return "";

  const signature = {
    tenderId: analysis.tenderId,
    id: analysis.id,
    documentName: analysis.documentName,
    analyzedAt: savedAt || analysis.analyzedAt,
    requiredDocs: (analysis.requiredDocuments ?? []).map(
      (d) => `${d.id}:${d.documentName}:${d.mandatoryStatus}`
    ),
    requirements: [
      ...(analysis.financialRequirements ?? []),
      ...(analysis.experienceRequirements ?? []),
      ...(analysis.technicalRequirements ?? []),
      ...(analysis.certificationRequirements ?? []),
      ...(analysis.legalRegistrationRequirements ?? []),
    ].map((r) => `${r.id}:${r.extractedValue}`),
  };

  const json = JSON.stringify(signature);
  // Deterministic 32-bit FNV-1a hash suffix for compact storage keys
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `v1-${analysis.tenderId}-${(hash >>> 0).toString(16)}`;
}

/**
 * Generates a tender-specific bid checklist purely from actual analysis results.
 * Never invents generic submission requirements when none exist in the analysis.
 */
export function generateBidChecklist(
  analysis: TenderDocumentAnalysis | null | undefined,
  options?: { savedAt?: string }
): GeneratedBidChecklist {
  if (!analysis) {
    return {
      tenderId: "",
      analysisVersion: "",
      documentName: "",
      items: [],
      counts: { total: 0, mandatory: 0, optional: 0, unclear: 0 },
    };
  }

  const items: DynamicChecklistItem[] = [];
  const usedIds = new Set<string>();
  const coveredTexts: string[] = [];
  const coveredKeys = new Set<string>();

  const pushUniqueItem = (item: DynamicChecklistItem) => {
    let uniqueId = item.id;
    let suffix = 2;
    while (usedIds.has(uniqueId)) {
      uniqueId = `${item.id}-${suffix++}`;
    }
    usedIds.add(uniqueId);
    items.push({ ...item, id: uniqueId });

    const text = `${item.title} ${item.description}`.toLowerCase();
    coveredTexts.push(text);
    for (const k of extractCoverageKeys(text)) {
      coveredKeys.add(k);
    }
  };

  // 1. Primary source: explicitly extracted requiredDocuments
  for (const doc of analysis.requiredDocuments ?? []) {
    if (!doc || !doc.documentName?.trim()) continue;
    pushUniqueItem({
      id: `reqdoc:${doc.id || doc.documentName.toLowerCase()}`,
      title: doc.documentName.trim(),
      description:
        doc.reason?.trim() ||
        "Document identified in the tender's submission requirements.",
      category: inferDocumentCategory(doc.documentName, doc.reason || ""),
      requirementStatus: classifyRequiredDocStatus(doc),
      sourceReference: hasValidSourceReference(doc.sourceReference),
      sourceSection: "requiredDocuments",
    });
  }

  // 2. Supplement with uncovered submission/qualification items from the 5 extracted requirement arrays
  const categoryGroups: Array<{
    reqs: ExtractedRequirement[];
    category: ChecklistCategory;
    section: DynamicChecklistItem["sourceSection"];
  }> = [
    {
      reqs: analysis.financialRequirements ?? [],
      category: "Financial",
      section: "financial",
    },
    {
      reqs: analysis.experienceRequirements ?? [],
      category: "Experience",
      section: "experience",
    },
    {
      reqs: analysis.technicalRequirements ?? [],
      category: "Technical",
      section: "technical",
    },
    {
      reqs: analysis.certificationRequirements ?? [],
      category: "Certifications",
      section: "certification",
    },
    {
      reqs: analysis.legalRegistrationRequirements ?? [],
      category: "Statutory & Legal",
      section: "legal",
    },
  ];

  for (const group of categoryGroups) {
    for (const req of group.reqs) {
      if (!req || (!req.requirement?.trim() && !req.extractedValue?.trim())) {
        continue;
      }

      const combined = `${req.extractedValue || ""} ${req.requirement || ""}`;
      if (isRequirementAlreadyCovered(combined, coveredTexts, coveredKeys)) {
        continue;
      }

      pushUniqueItem({
        id: `${group.section}:${req.id || req.extractedValue}`,
        title: formatRequirementTitle(req, group.category),
        description: req.requirement.trim(),
        category: group.category,
        requirementStatus: classifyExtractedReqStatus(req),
        sourceReference: hasValidSourceReference(req.sourceReference),
        sourceSection: group.section,
      });
    }
  }

  // 3. Include concrete EMD / Tender Fee items from feesAndEMD only if not already covered and non-placeholder
  const fees = analysis.feesAndEMD;
  if (fees) {
    if (!isPlaceholderFeeOrEmd(fees.emdAmount) && !coveredKeys.has("msme-emd")) {
      const hasExemption =
        Boolean(fees.emdExemptionDetails) &&
        /\b(?:exempt|waiver|mse|msme|startup)\b/i.test(fees.emdExemptionDetails);

      pushUniqueItem({
        id: "fees:emd",
        title: `Bid Security / EMD Payment (${fees.emdAmount.trim()})`,
        description: fees.emdExemptionDetails?.trim()
          ? `${fees.emdExemptionDetails.trim()}${
              fees.paymentModes ? ` Accepted modes: ${fees.paymentModes}.` : ""
            }`
          : `Earnest Money Deposit of ${fees.emdAmount.trim()} required with submission.`,
        category: "Bid Security & Fees",
        requirementStatus: hasExemption ? "unclear" : "mandatory",
        sourceReference: hasValidSourceReference(fees.sourceReference),
        sourceSection: "feesAndEMD",
      });
    }

    if (
      !isPlaceholderFeeOrEmd(fees.tenderFee) &&
      !/standard portal processing fee/i.test(fees.tenderFee) &&
      !coveredTexts.some((t) => /\btender\s+(?:document\s+)?fee\b/i.test(t))
    ) {
      pushUniqueItem({
        id: "fees:tender-fee",
        title: `Tender Document Fee (${fees.tenderFee.trim()})`,
        description: fees.paymentModes?.trim()
          ? `Payment modes: ${fees.paymentModes.trim()}`
          : "Applicable tender fee payment receipt.",
        category: "Bid Security & Fees",
        requirementStatus: "mandatory",
        sourceReference: hasValidSourceReference(fees.sourceReference),
        sourceSection: "feesAndEMD",
      });
    }
  }

  const mandatory = items.filter((i) => i.requirementStatus === "mandatory").length;
  const optional = items.filter((i) => i.requirementStatus === "optional").length;
  const unclear = items.filter((i) => i.requirementStatus === "unclear").length;

  return {
    tenderId: analysis.tenderId,
    analysisVersion: computeAnalysisVersion(analysis, options?.savedAt),
    documentName: analysis.documentName,
    items,
    counts: {
      total: items.length,
      mandatory,
      optional,
      unclear,
    },
  };
}

// ---------------------------------------------------------------------------
// Versioned Checklist Persistence (localStorage + React useSyncExternalStore)
// ---------------------------------------------------------------------------

export function getChecklistStorageKey(tenderId: string): string {
  return `${CHECKLIST_STORAGE_PREFIX}${tenderId}`;
}

function readRawChecklistPayload(tenderId: string): string | null {
  if (typeof window === "undefined" || !tenderId) return null;
  try {
    return localStorage.getItem(getChecklistStorageKey(tenderId));
  } catch {
    return null;
  }
}

export function evaluateChecklistState(
  raw: string | null,
  tenderId: string,
  currentAnalysisVersion: string,
  validItemIds: string[]
): ChecklistStateSnapshot {
  if (!raw || !tenderId || !currentAnalysisVersion) {
    return {
      checkedIds: [],
      isOutdated: false,
      previousDocumentName: null,
      previousUpdatedAt: null,
      matchingCarryoverIds: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      checkedIds: [],
      isOutdated: false,
      previousDocumentName: null,
      previousUpdatedAt: null,
      matchingCarryoverIds: [],
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      checkedIds: [],
      isOutdated: false,
      previousDocumentName: null,
      previousUpdatedAt: null,
      matchingCarryoverIds: [],
    };
  }

  const rec = parsed as Partial<StoredChecklistRecord>;
  if (
    rec.version !== 1 ||
    rec.tenderId !== tenderId ||
    typeof rec.analysisVersion !== "string" ||
    !Array.isArray(rec.checkedItemIds)
  ) {
    return {
      checkedIds: [],
      isOutdated: false,
      previousDocumentName: null,
      previousUpdatedAt: null,
      matchingCarryoverIds: [],
    };
  }

  const validSet = new Set(validItemIds);
  const matchingIds = Array.from(
    new Set(
      rec.checkedItemIds.filter(
        (id): id is string => typeof id === "string" && validSet.has(id)
      )
    )
  );

  // If the underlying tender analysis was replaced, detect outdated checklist safely
  // and do NOT silently mark new/unverified items as completed.
  if (rec.analysisVersion !== currentAnalysisVersion) {
    return {
      checkedIds: [],
      isOutdated: true,
      previousDocumentName:
        typeof rec.documentName === "string" ? rec.documentName : null,
      previousUpdatedAt:
        typeof rec.updatedAt === "string" ? rec.updatedAt : null,
      matchingCarryoverIds: matchingIds,
    };
  }

  return {
    checkedIds: matchingIds,
    isOutdated: false,
    previousDocumentName: null,
    previousUpdatedAt: null,
    matchingCarryoverIds: [],
  };
}

export function loadChecklistState(params: {
  tenderId: string;
  analysisVersion: string;
  validItemIds: string[];
}): ChecklistStateSnapshot {
  const raw = readRawChecklistPayload(params.tenderId);
  return evaluateChecklistState(
    raw,
    params.tenderId,
    params.analysisVersion,
    params.validItemIds
  );
}

export function saveChecklistState(params: {
  tenderId: string;
  analysisVersion: string;
  documentName: string;
  checkedItemIds: string[];
  now?: number;
}): StoredChecklistRecord {
  const {
    tenderId,
    analysisVersion,
    documentName,
    checkedItemIds,
    now = Date.now(),
  } = params;

  const record: StoredChecklistRecord = {
    version: 1,
    tenderId,
    analysisVersion,
    documentName,
    checkedItemIds: Array.from(new Set(checkedItemIds)),
    updatedAt: new Date(now).toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(
        getChecklistStorageKey(tenderId),
        JSON.stringify(record)
      );
      invalidateChecklistSnapshotCache();
      window.dispatchEvent(new Event(CHECKLIST_UPDATED_EVENT));
    } catch (err) {
      console.warn("Could not save bid checklist state:", err);
    }
  }

  return record;
}

export function toggleChecklistItem(params: {
  tenderId: string;
  analysisVersion: string;
  documentName: string;
  validItemIds: string[];
  itemId: string;
}): string[] {
  const { tenderId, analysisVersion, documentName, validItemIds, itemId } = params;
  if (!validItemIds.includes(itemId)) {
    return [];
  }

  const current = loadChecklistState({
    tenderId,
    analysisVersion,
    validItemIds,
  });

  const nextChecked = current.checkedIds.includes(itemId)
    ? current.checkedIds.filter((id) => id !== itemId)
    : [...current.checkedIds, itemId];

  saveChecklistState({
    tenderId,
    analysisVersion,
    documentName,
    checkedItemIds: nextChecked,
  });

  return nextChecked;
}

export function clearChecklistState(tenderId: string): void {
  if (typeof window === "undefined" || !tenderId) return;
  try {
    localStorage.removeItem(getChecklistStorageKey(tenderId));
  } catch {
    // Ignore storage removal errors
  }
  invalidateChecklistSnapshotCache();
  window.dispatchEvent(new Event(CHECKLIST_UPDATED_EVENT));
}

const EMPTY_CHECKLIST_SNAPSHOT: ChecklistStateSnapshot = {
  checkedIds: [],
  isOutdated: false,
  previousDocumentName: null,
  previousUpdatedAt: null,
  matchingCarryoverIds: [],
};

let cachedChecklistKey = "";
let cachedChecklistValue: ChecklistStateSnapshot = EMPTY_CHECKLIST_SNAPSHOT;

function invalidateChecklistSnapshotCache(): void {
  cachedChecklistKey = "";
}

const subscribeChecklist = (onStoreChange: () => void) => {
  window.addEventListener(CHECKLIST_UPDATED_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(CHECKLIST_UPDATED_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const getServerChecklistSnapshot = (): ChecklistStateSnapshot =>
  EMPTY_CHECKLIST_SNAPSHOT;

export function useBidChecklistState(
  tenderId: string,
  analysisVersion: string,
  validItemIds: string[]
): ChecklistStateSnapshot {
  const idsKey = validItemIds.join("|");

  return useSyncExternalStore(
    subscribeChecklist,
    () => {
      if (!tenderId || !analysisVersion) {
        return EMPTY_CHECKLIST_SNAPSHOT;
      }
      const raw = readRawChecklistPayload(tenderId);
      const cacheKey = `${tenderId}::${analysisVersion}::${idsKey}::${raw || ""}`;
      if (cacheKey === cachedChecklistKey) {
        return cachedChecklistValue;
      }
      const evaluated = evaluateChecklistState(
        raw,
        tenderId,
        analysisVersion,
        validItemIds
      );
      cachedChecklistKey = cacheKey;
      cachedChecklistValue = evaluated;
      return cachedChecklistValue;
    },
    getServerChecklistSnapshot
  );
}
