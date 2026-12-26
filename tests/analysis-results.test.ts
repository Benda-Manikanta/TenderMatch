import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  clearStoredAnalysis,
  computeProfileFingerprint,
  getAnalysisStorageKey,
  getLegacySessionStorageKey,
  isMockAnalysisResult,
  loadStoredAnalysis,
  saveStoredAnalysis,
} from "@/lib/analysisStorage";
import { MockDocumentAnalysisProvider } from "@/lib/ai/mockProvider";
import { validateDocumentAnalysis } from "@/lib/ai/validation";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";
import { CompanyProfile, TenderDocumentAnalysis } from "@/types";

function withMockBrowserStorage(fn: (ctx: {
  localStore: Map<string, string>;
  sessionStore: Map<string, string>;
  events: string[];
}) => void | Promise<void>): Promise<void> {
  const localStore = new Map<string, string>();
  const sessionStore = new Map<string, string>();
  const events: string[] = [];

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevLocal = (globalThis as Record<string, unknown>).localStorage;
  const prevSession = (globalThis as Record<string, unknown>).sessionStorage;
  const prevEvent = (globalThis as Record<string, unknown>).Event;

  (globalThis as Record<string, unknown>).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: (ev: { type: string }) => {
      events.push(ev.type);
      return true;
    },
  };
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => localStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      localStore.set(k, v);
    },
    removeItem: (k: string) => {
      localStore.delete(k);
    },
  };
  (globalThis as Record<string, unknown>).sessionStorage = {
    getItem: (k: string) => sessionStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      sessionStore.set(k, v);
    },
    removeItem: (k: string) => {
      sessionStore.delete(k);
    },
  };
  (globalThis as Record<string, unknown>).Event = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };

  return Promise.resolve(fn({ localStore, sessionStore, events })).finally(() => {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevLocal;
    (globalThis as Record<string, unknown>).sessionStorage = prevSession;
    (globalThis as Record<string, unknown>).Event = prevEvent;
  });
}

async function createSampleMockAnalysis(
  tenderId = "tender-001",
  docName = "NIC-RFP-2026.pdf",
  profile: CompanyProfile | null = DEFAULT_COMPANY_PROFILE
): Promise<TenderDocumentAnalysis> {
  const provider = new MockDocumentAnalysisProvider();
  return provider.analyzeDocument({
    tenderId,
    document: {
      name: docName,
      size: 1024 * 500,
      mimeType: "application/pdf",
    },
    profile,
  });
}

function createSampleLiveAiAnalysis(
  tenderId = "tender-001",
  docName = "Official-NIC-RFP.pdf"
): TenderDocumentAnalysis {
  return {
    id: `analysis-ai-${tenderId}`,
    tenderId,
    tenderTitle: "Cloud Migration & Managed Support",
    documentName: docName,
    documentSizeFormatted: "Analyzed via OpenAI (4,200 tokens)",
    analyzedAt: "26 Dec 2026, 07:00 pm",
    overallReviewStatus: "Review Required",
    statusSummary: "Extracted directly via OpenAI.",
    tenderSummary: "Live RFP extraction summary.",
    financialRequirements: [],
    experienceRequirements: [],
    technicalRequirements: [],
    certificationRequirements: [],
    legalRegistrationRequirements: [],
    requiredDocuments: [],
    importantDates: {
      publishedDate: "2026-09-01",
      submissionDeadline: "2026-10-24",
      sourceReference: "Page 2",
    },
    feesAndEMD: {
      tenderFee: "Nil",
      emdAmount: "₹2,10,000",
      emdExemptionDetails: "MSME exempt",
      paymentModes: "NEFT",
      sourceReference: "Page 3",
    },
    riskFlags: [],
    sideBySideComparison: [],
    summaryCounts: {
      totalIdentified: 0,
      matchedCount: 0,
      reviewCount: 0,
      notMatchedCount: 0,
      notAvailableCount: 0,
    },
    recommendedNextStep: "Review omitted pages before bidding.",
    provenance: {
      providerName: "OpenAIDocumentAnalysisProvider",
      mode: "openai",
      isLiveAI: true,
      isDemoData: false,
    },
    documentCoverage: {
      totalPages: 40,
      includedPages: [1, 2, 5, 6],
      omittedPages: Array.from({ length: 40 }, (_, i) => i + 1).filter(
        (p) => ![1, 2, 5, 6].includes(p)
      ),
      isTruncated: true,
      analyzedChars: 27500,
    },
  };
}

test("Saving and retrieving analysis results persists across tab/session clears", async () => {
  await withMockBrowserStorage(async ({ localStore, sessionStore, events }) => {
    const mockAnalysis = await createSampleMockAnalysis("tender-001", "RFP-001.pdf");
    const now = Date.UTC(2026, 11, 26, 12, 0, 0);

    saveStoredAnalysis({
      tenderId: "tender-001",
      analysis: mockAnalysis,
      providerInfo: { name: "MockDocumentAnalysisProvider", mode: "mock", isLiveAI: false },
      profile: DEFAULT_COMPANY_PROFILE,
      now,
    });

    assert.ok(localStore.has(getAnalysisStorageKey("tender-001")));
    assert.ok(events.includes("tendermatch_analysis_updated"));

    // Simulate opening a brand-new tab or session (sessionStorage completely empty)
    sessionStore.clear();

    const loaded = loadStoredAnalysis("tender-001", {
      expectedDocumentName: "RFP-001.pdf",
      currentProfile: DEFAULT_COMPANY_PROFILE,
      now: now + 60 * 60 * 1000, // 1 hour later
    });

    assert.equal(loaded.status, "found");
    if (loaded.status === "found") {
      assert.equal(loaded.record.tenderId, "tender-001");
      assert.equal(loaded.record.documentName, "RFP-001.pdf");
      assert.equal(loaded.record.analysis.id, mockAnalysis.id);
      assert.equal(loaded.isMockAnalysis, true);
      assert.equal(loaded.isProfileOutdated, false);
    }
  });
});

test("Different tender IDs cannot share or leak analysis results", async () => {
  await withMockBrowserStorage(async ({ localStore }) => {
    const analysis001 = await createSampleMockAnalysis("tender-001", "RFP-001.pdf");

    // Cross-tender save is rejected
    assert.throws(() =>
      saveStoredAnalysis({
        tenderId: "tender-002",
        analysis: analysis001,
        profile: DEFAULT_COMPANY_PROFILE,
      })
    );

    // Save validly for tender-001
    saveStoredAnalysis({
      tenderId: "tender-001",
      analysis: analysis001,
      profile: DEFAULT_COMPANY_PROFILE,
    });

    // Loading tender-002 returns missing
    const loaded002 = loadStoredAnalysis("tender-002", {
      currentProfile: DEFAULT_COMPANY_PROFILE,
    });
    assert.equal(loaded002.status, "missing");

    // Even if storage key for tender-002 is tampered with tender-001 payload, loader rejects it
    const raw001 = localStore.get(getAnalysisStorageKey("tender-001"))!;
    localStore.set(getAnalysisStorageKey("tender-002"), raw001);
    const tampered = loadStoredAnalysis("tender-002");
    assert.equal(tampered.status, "invalid");
  });
});

test("Missing, corrupted, expired, and mismatched-document analysis states are handled safely", async () => {
  await withMockBrowserStorage(async ({ localStore, sessionStore }) => {
    // 1. Missing
    assert.equal(loadStoredAnalysis("tender-003").status, "missing");

    // 2. Corrupted JSON
    localStore.set(getAnalysisStorageKey("tender-003"), "{not-valid-json");
    assert.equal(loadStoredAnalysis("tender-003").status, "invalid");
    assert.equal(localStore.has(getAnalysisStorageKey("tender-003")), false);

    // 3. Schema-invalid object
    localStore.set(
      getAnalysisStorageKey("tender-003"),
      JSON.stringify({ version: 1, tenderId: "tender-003", analysis: { bad: true } })
    );
    assert.equal(loadStoredAnalysis("tender-003").status, "invalid");

    // 4. Expired record
    const now = Date.UTC(2026, 11, 26, 12, 0, 0);
    const analysis004 = await createSampleMockAnalysis("tender-004", "Civil-RFP.pdf");
    saveStoredAnalysis({
      tenderId: "tender-004",
      analysis: analysis004,
      profile: DEFAULT_COMPANY_PROFILE,
      now,
      ttlMs: 1000,
    });
    const expired = loadStoredAnalysis("tender-004", { now: now + 2000 });
    assert.equal(expired.status, "expired");

    // 5. Document mismatch when URL ?doc= differs from saved document
    saveStoredAnalysis({
      tenderId: "tender-005",
      analysis: await createSampleMockAnalysis("tender-005", "IOCL-A.pdf"),
      profile: DEFAULT_COMPANY_PROFILE,
      now,
    });
    const mismatch = loadStoredAnalysis("tender-005", {
      expectedDocumentName: "IOCL-B.pdf",
      currentProfile: DEFAULT_COMPANY_PROFILE,
      now,
    });
    assert.equal(mismatch.status, "document_mismatch");
    if (mismatch.status === "document_mismatch") {
      assert.equal(mismatch.storedDocumentName, "IOCL-A.pdf");
      assert.equal(mismatch.requestedDocumentName, "IOCL-B.pdf");
    }

    // 6. Legacy sessionStorage migration works if raw TenderDocumentAnalysis is present
    const legacy = await createSampleMockAnalysis("tender-006", "Health-RFP.pdf");
    sessionStore.set(getLegacySessionStorageKey("tender-006"), JSON.stringify(legacy));
    const migrated = loadStoredAnalysis("tender-006", {
      expectedDocumentName: "Health-RFP.pdf",
      now,
    });
    assert.equal(migrated.status, "found");

    // Cleanup helper removes stored record
    clearStoredAnalysis("tender-005");
    assert.equal(loadStoredAnalysis("tender-005").status, "missing");
  });
});

test("Mock vs Live AI provenance and truncation coverage are preserved and distinguished without silent fallback", async () => {
  await withMockBrowserStorage(async () => {
    const mockResult = await createSampleMockAnalysis("tender-001", "Mock.pdf");
    assert.equal(isMockAnalysisResult(mockResult), true);
    assert.equal(mockResult.provenance?.isDemoData, true);
    assert.equal(mockResult.provenance?.isLiveAI, false);

    const liveResult = createSampleLiveAiAnalysis("tender-001", "Real-Tender.pdf");
    assert.equal(isMockAnalysisResult(liveResult), false);
    assert.equal(liveResult.provenance?.isLiveAI, true);
    assert.equal(liveResult.provenance?.isDemoData, false);
    assert.equal(validateDocumentAnalysis(liveResult).valid, true);

    const now = Date.UTC(2026, 11, 26, 12, 0, 0);
    saveStoredAnalysis({
      tenderId: "tender-001",
      analysis: liveResult,
      providerInfo: { name: "OpenAIDocumentAnalysisProvider", mode: "openai", isLiveAI: true },
      profile: DEFAULT_COMPANY_PROFILE,
      now,
    });

    const loaded = loadStoredAnalysis("tender-001", {
      expectedDocumentName: "Real-Tender.pdf",
      currentProfile: DEFAULT_COMPANY_PROFILE,
      now,
    });
    assert.equal(loaded.status, "found");
    if (loaded.status === "found") {
      assert.equal(loaded.isMockAnalysis, false);
      assert.equal(loaded.record.analysis.documentCoverage?.isTruncated, true);
      assert.equal(loaded.record.analysis.documentCoverage?.totalPages, 40);
      assert.deepEqual(loaded.record.analysis.documentCoverage?.includedPages, [1, 2, 5, 6]);
      assert.equal(loaded.record.analysis.documentCoverage?.omittedPages.length, 36);
    }

    // Verify analysis results page no longer imports analyzeTenderDocument for silent mock fallback
    const analysisPageSrc = readFileSync(
      path.join(process.cwd(), "src/app/tenders/[id]/analysis/page.tsx"),
      "utf8"
    );
    assert.equal(analysisPageSrc.includes("analyzeTenderDocument"), false);
  });
});

test("Profile changes flag existing analysis as outdated without rewriting historical findings", async () => {
  await withMockBrowserStorage(async () => {
    const now = Date.UTC(2026, 11, 26, 12, 0, 0);
    const liveResult = createSampleLiveAiAnalysis("tender-001", "Real-RFP.pdf");

    saveStoredAnalysis({
      tenderId: "tender-001",
      analysis: liveResult,
      providerInfo: { name: "OpenAIDocumentAnalysisProvider", mode: "openai", isLiveAI: true },
      profile: DEFAULT_COMPANY_PROFILE,
      now,
    });

    // Re-saving identical values with a new updatedAt must NOT mark as outdated
    const identicalReSaved: CompanyProfile = {
      ...DEFAULT_COMPANY_PROFILE,
      updatedAt: "2026-12-27T00:00:00.000Z",
    };
    assert.equal(
      computeProfileFingerprint(DEFAULT_COMPANY_PROFILE),
      computeProfileFingerprint(identicalReSaved)
    );
    const freshCheck = loadStoredAnalysis("tender-001", {
      currentProfile: identicalReSaved,
      now,
    });
    assert.equal(freshCheck.status, "found");
    if (freshCheck.status === "found") {
      assert.equal(freshCheck.isProfileOutdated, false);
    }

    // Modifying turnover or certifications flags existing analysis as outdated
    const updatedProfile: CompanyProfile = {
      ...DEFAULT_COMPANY_PROFILE,
      annualTurnover: "Under ₹50 Lakhs",
      certifications: ["GST Registered"],
    };
    const outdatedCheck = loadStoredAnalysis("tender-001", {
      currentProfile: updatedProfile,
      now,
    });
    assert.equal(outdatedCheck.status, "found");
    if (outdatedCheck.status === "found") {
      assert.equal(outdatedCheck.isProfileOutdated, true);
      // Historical profile label & analysis remain preserved intact
      assert.equal(
        outdatedCheck.record.profileSummaryLabel,
        DEFAULT_COMPANY_PROFILE.companyName
      );
      assert.equal(outdatedCheck.record.analysis.id, liveResult.id);
    }

    // Clearing profile (null) also flags analysis as outdated
    const clearedCheck = loadStoredAnalysis("tender-001", {
      currentProfile: null,
      now,
    });
    assert.equal(clearedCheck.status, "found");
    if (clearedCheck.status === "found") {
      assert.equal(clearedCheck.isProfileOutdated, true);
    }
  });
});
