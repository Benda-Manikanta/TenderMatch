import { useSyncExternalStore } from "react";
import { CompanyProfile, TenderDocumentAnalysis } from "@/types";
import { ProviderInfo } from "@/lib/ai/types";
import { validateDocumentAnalysis } from "@/lib/ai/validation";

const STORAGE_KEY_PREFIX = "tendermatch_analysis_";
const LEGACY_SESSION_KEY_PREFIX = "tender_analysis_";
const ANALYSIS_UPDATED_EVENT = "tendermatch_analysis_updated";

export const DEFAULT_ANALYSIS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface StoredAnalysisRecord {
  version: 1;
  tenderId: string;
  documentName: string;
  savedAt: string;
  expiresAt: string;
  profileFingerprint: string;
  profileSummaryLabel: string;
  providerInfo?: ProviderInfo;
  analysis: TenderDocumentAnalysis;
}

export type AnalysisLoadResult =
  | {
      status: "loading";
    }
  | {
      status: "missing";
    }
  | {
      status: "invalid";
      reason: string;
    }
  | {
      status: "expired";
      expiredAt: string;
      documentName: string;
    }
  | {
      status: "document_mismatch";
      requestedDocumentName: string;
      storedDocumentName: string;
      record: StoredAnalysisRecord;
      isMockAnalysis: boolean;
      isProfileOutdated: boolean;
    }
  | {
      status: "found";
      record: StoredAnalysisRecord;
      isMockAnalysis: boolean;
      isProfileOutdated: boolean;
    };

export function getAnalysisStorageKey(tenderId: string): string {
  return `${STORAGE_KEY_PREFIX}${tenderId}`;
}

export function getLegacySessionStorageKey(tenderId: string): string {
  return `${LEGACY_SESSION_KEY_PREFIX}${tenderId}`;
}

/**
 * Computes a deterministic fingerprint of eligibility-relevant profile fields
 * so profile edits can be detected reliably without false positives from updatedAt.
 */
export function computeProfileFingerprint(
  profile: CompanyProfile | null | undefined
): string {
  if (!profile) {
    return "guest:none";
  }

  const normalized = {
    companyName: (profile.companyName || "").trim(),
    industry: profile.industry || "",
    businessLocation: (profile.businessLocation || "").trim(),
    annualTurnover: profile.annualTurnover || "",
    yearsInBusiness: profile.yearsInBusiness || "",
    employeeCount: (profile.employeeCount || "").trim(),
    servicesOffered: (profile.servicesOffered || "").trim(),
    operatingStates: [...(profile.operatingStates ?? [])]
      .map((s) => s.trim())
      .filter(Boolean)
      .sort(),
    certifications: [...(profile.certifications ?? [])]
      .map((c) => c.trim())
      .filter(Boolean)
      .sort(),
    companyDescription: (profile.companyDescription || "").trim(),
    largestProjectValueCrores:
      typeof profile.largestProjectValueCrores === "number"
        ? profile.largestProjectValueCrores
        : null,
    completedSimilarProjectsCount:
      typeof profile.completedSimilarProjectsCount === "number"
        ? profile.completedSimilarProjectsCount
        : null,
    relevantProjectExperience: (profile.relevantProjectExperience || "").trim(),
    hasGovtOrPsuExperience:
      typeof profile.hasGovtOrPsuExperience === "boolean"
        ? profile.hasGovtOrPsuExperience
        : null,
    netWorthCrores:
      typeof profile.netWorthCrores === "number" ? profile.netWorthCrores : null,
    workingCapitalCrores:
      typeof profile.workingCapitalCrores === "number"
        ? profile.workingCapitalCrores
        : null,
  };

  return JSON.stringify(normalized);
}

export function isProfileSnapshotOutdated(
  storedFingerprint: string | undefined,
  currentProfile: CompanyProfile | null | undefined
): boolean {
  if (!storedFingerprint || storedFingerprint === "legacy:unknown") {
    return false;
  }
  return storedFingerprint !== computeProfileFingerprint(currentProfile ?? null);
}

export function getProfileDisplayLabel(
  profile: CompanyProfile | null | undefined
): string {
  if (!profile || !profile.companyName?.trim()) {
    return "Guest (No Company Profile)";
  }
  return profile.companyName.trim();
}

export function isMockAnalysisResult(
  analysis: TenderDocumentAnalysis,
  providerInfo?: ProviderInfo
): boolean {
  if (analysis.provenance) {
    return (
      analysis.provenance.isDemoData ||
      analysis.provenance.mode === "mock" ||
      !analysis.provenance.isLiveAI
    );
  }
  if (providerInfo) {
    return providerInfo.mode === "mock" || !providerInfo.isLiveAI;
  }
  return !(
    analysis.id.includes("-ai-") ||
    analysis.documentSizeFormatted.includes("OpenAI")
  );
}

function safeRemoveStorageKeys(tenderId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(getAnalysisStorageKey(tenderId));
  } catch {
    // Ignore storage removal errors
  }
  try {
    sessionStorage.removeItem(getLegacySessionStorageKey(tenderId));
  } catch {
    // Ignore storage removal errors
  }
}

export function saveStoredAnalysis(params: {
  tenderId: string;
  analysis: TenderDocumentAnalysis;
  providerInfo?: ProviderInfo;
  profile: CompanyProfile | null;
  now?: number;
  ttlMs?: number;
}): StoredAnalysisRecord {
  const {
    tenderId,
    analysis,
    providerInfo,
    profile,
    now = Date.now(),
    ttlMs = DEFAULT_ANALYSIS_TTL_MS,
  } = params;

  if (!tenderId || analysis.tenderId !== tenderId) {
    throw new Error(
      `Cannot store analysis: tender ID mismatch (${analysis.tenderId} vs ${tenderId}).`
    );
  }

  const record: StoredAnalysisRecord = {
    version: 1,
    tenderId,
    documentName: analysis.documentName,
    savedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
    profileFingerprint: computeProfileFingerprint(profile),
    profileSummaryLabel: getProfileDisplayLabel(profile),
    providerInfo,
    analysis,
  };

  if (typeof window !== "undefined") {
    const serialized = JSON.stringify(record);
    let stored = false;

    try {
      localStorage.setItem(getAnalysisStorageKey(tenderId), serialized);
      stored = true;
    } catch (err) {
      console.warn("Could not persist analysis to localStorage:", err);
    }

    // Fallback to sessionStorage only if localStorage failed, otherwise clean legacy key
    try {
      if (!stored) {
        sessionStorage.setItem(getLegacySessionStorageKey(tenderId), serialized);
      } else {
        sessionStorage.removeItem(getLegacySessionStorageKey(tenderId));
      }
    } catch {
      // Ignore sessionStorage errors
    }

    invalidateSnapshotCache();
    window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
  }

  return record;
}

export function clearStoredAnalysis(tenderId: string): void {
  if (typeof window === "undefined" || !tenderId) return;
  safeRemoveStorageKeys(tenderId);
  invalidateSnapshotCache();
  window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
}

function readRawAnalysisPayload(tenderId: string): {
  raw: string | null;
  source: "local" | "session" | null;
} {
  if (typeof window === "undefined" || !tenderId) {
    return { raw: null, source: null };
  }

  try {
    const localRaw = localStorage.getItem(getAnalysisStorageKey(tenderId));
    if (localRaw !== null) {
      return { raw: localRaw, source: "local" };
    }
  } catch {
    // Fallback to sessionStorage below
  }

  try {
    const sessionRaw = sessionStorage.getItem(getLegacySessionStorageKey(tenderId));
    if (sessionRaw !== null) {
      return { raw: sessionRaw, source: "session" };
    }
  } catch {
    // Ignore storage read errors
  }

  return { raw: null, source: null };
}

function evaluateStoredRawPayload(
  raw: string | null,
  tenderId: string,
  options: {
    expectedDocumentName?: string | null;
    currentProfile?: CompanyProfile | null;
    now?: number;
    cleanupOnError?: boolean;
  }
): AnalysisLoadResult {
  if (!raw || !tenderId) {
    return { status: "missing" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
    return {
      status: "invalid",
      reason: "Saved analysis data is corrupted and could not be parsed.",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
    return {
      status: "invalid",
      reason: "Saved analysis data has an unrecognized format.",
    };
  }

  const obj = parsed as Record<string, unknown>;
  let record: StoredAnalysisRecord;

  if (obj.version === 1 && obj.analysis && typeof obj.analysis === "object") {
    const rawRec = obj as unknown as StoredAnalysisRecord;
    const validation = validateDocumentAnalysis(rawRec.analysis);
    if (!validation.valid || !validation.data) {
      if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
      return {
        status: "invalid",
        reason: "Saved analysis data failed structural integrity validation.",
      };
    }

    if (rawRec.tenderId !== tenderId || validation.data.tenderId !== tenderId) {
      if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
      return {
        status: "invalid",
        reason:
          "Saved analysis belonged to a different tender and was discarded.",
      };
    }

    record = {
      ...rawRec,
      analysis: validation.data,
    };
  } else {
    // Legacy raw TenderDocumentAnalysis migration path
    const validation = validateDocumentAnalysis(parsed);
    if (!validation.valid || !validation.data) {
      if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
      return {
        status: "invalid",
        reason: "Saved analysis data failed structural integrity validation.",
      };
    }

    if (validation.data.tenderId !== tenderId) {
      if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
      return {
        status: "invalid",
        reason:
          "Saved analysis belonged to a different tender and was discarded.",
      };
    }

    const nowMs = options.now ?? Date.now();
    record = {
      version: 1,
      tenderId,
      documentName: validation.data.documentName,
      savedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + DEFAULT_ANALYSIS_TTL_MS).toISOString(),
      profileFingerprint: "legacy:unknown",
      profileSummaryLabel: "Previously Saved Profile",
      analysis: validation.data,
    };
  }

  // Expiry check
  const nowMs = options.now ?? Date.now();
  const expiresMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    if (options.cleanupOnError) safeRemoveStorageKeys(tenderId);
    return {
      status: "expired",
      expiredAt: record.expiresAt,
      documentName: record.documentName,
    };
  }

  const isMockAnalysis = isMockAnalysisResult(record.analysis, record.providerInfo);
  const isProfileOutdated = isProfileSnapshotOutdated(
    record.profileFingerprint,
    options.currentProfile
  );

  const expectedDoc = options.expectedDocumentName?.trim();
  if (
    expectedDoc &&
    expectedDoc !== record.documentName &&
    expectedDoc !== record.analysis.documentName
  ) {
    return {
      status: "document_mismatch",
      requestedDocumentName: expectedDoc,
      storedDocumentName: record.documentName,
      record,
      isMockAnalysis,
      isProfileOutdated,
    };
  }

  return {
    status: "found",
    record,
    isMockAnalysis,
    isProfileOutdated,
  };
}

export function loadStoredAnalysis(
  tenderId: string,
  options: {
    expectedDocumentName?: string | null;
    currentProfile?: CompanyProfile | null;
    now?: number;
    cleanupOnError?: boolean;
  } = {}
): AnalysisLoadResult {
  const { raw } = readRawAnalysisPayload(tenderId);
  return evaluateStoredRawPayload(raw, tenderId, {
    ...options,
    cleanupOnError: options.cleanupOnError ?? true,
  });
}

// ---------------------------------------------------------------------------
// React 19 useSyncExternalStore integration (SSR-safe & memoized)
// ---------------------------------------------------------------------------

const SERVER_LOADING_SNAPSHOT: AnalysisLoadResult = { status: "loading" };

let cachedSnapshotKey = "";
let cachedSnapshotValue: AnalysisLoadResult = { status: "missing" };

function invalidateSnapshotCache(): void {
  cachedSnapshotKey = "";
}

const subscribeAnalysis = (onStoreChange: () => void) => {
  window.addEventListener(ANALYSIS_UPDATED_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(ANALYSIS_UPDATED_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const getServerAnalysisSnapshot = (): AnalysisLoadResult => SERVER_LOADING_SNAPSHOT;

export function useStoredAnalysis(
  tenderId: string,
  expectedDocumentName: string | null,
  currentProfile: CompanyProfile | null
): AnalysisLoadResult {
  const fingerprint = computeProfileFingerprint(currentProfile);

  return useSyncExternalStore(
    subscribeAnalysis,
    () => {
      const { raw } = readRawAnalysisPayload(tenderId);
      const key = `${tenderId}::${expectedDocumentName || ""}::${fingerprint}::${raw || ""}`;
      if (key === cachedSnapshotKey) {
        return cachedSnapshotValue;
      }

      // Pure read inside getSnapshot (no side-effect writes during render)
      const result = evaluateStoredRawPayload(raw, tenderId, {
        expectedDocumentName,
        currentProfile,
        cleanupOnError: false,
      });
      cachedSnapshotKey = key;
      cachedSnapshotValue = result;
      return cachedSnapshotValue;
    },
    getServerAnalysisSnapshot
  );
}
