import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  clearChecklistState,
  computeAnalysisVersion,
  generateBidChecklist,
  getChecklistStorageKey,
  loadChecklistState,
  saveChecklistState,
  toggleChecklistItem,
} from "@/lib/checklist";
import { analyzeTenderDocument } from "@/lib/documentAnalysis";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";
import { TenderDocumentAnalysis } from "@/types";

function withMockLocalStorage(fn: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevLocal = (globalThis as Record<string, unknown>).localStorage;
  const prevEvent = (globalThis as Record<string, unknown>).Event;

  (globalThis as Record<string, unknown>).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  (globalThis as Record<string, unknown>).Event = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };

  try {
    fn(store);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevLocal;
    (globalThis as Record<string, unknown>).Event = prevEvent;
  }
}

function makeCustomAnalysis(
  overrides: Partial<TenderDocumentAnalysis> = {}
): TenderDocumentAnalysis {
  return {
    id: "analysis-ai-tender-001",
    tenderId: "tender-001",
    tenderTitle: "Enterprise Cloud Modernization",
    documentName: "RFP-Cloud-v1.pdf",
    documentSizeFormatted: "Analyzed via OpenAI",
    analyzedAt: "26 Dec 2026, 07:15 pm",
    overallReviewStatus: "Review Required",
    statusSummary: "Summary",
    tenderSummary: "Tender summary",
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
      tenderFee: "Refer to NIT",
      emdAmount: "Refer to NIT",
      emdExemptionDetails: "Refer to tender conditions",
      paymentModes: "Online",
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
    recommendedNextStep: "Review clauses.",
    ...overrides,
  };
}

test("Generates tender-specific checklist from analysis requirements and deduplicates covered docs", () => {
  const analysis = analyzeTenderDocument(
    "tender-001",
    "NIC-RFP.pdf",
    DEFAULT_COMPANY_PROFILE
  );
  const checklist = generateBidChecklist(analysis, {
    savedAt: "2026-12-26T19:00:00.000Z",
  });

  assert.equal(checklist.tenderId, "tender-001");
  assert.ok(checklist.items.length > 0);
  // Required documents from tender-001 are preserved
  assert.ok(
    checklist.items.some((i) =>
      i.title.includes("Certificate of Incorporation & Memorandum of Association")
    )
  );
  // Uncovered legal/technical requirements (e.g., GSTIN returns, Non-blacklisting affidavit, CKA engineers) are included
  assert.ok(
    checklist.items.some((i) => i.sourceSection === "legal" && /GST|Notarized/i.test(i.title))
  );
  assert.ok(
    checklist.items.some((i) => i.sourceSection === "technical" && /CKA|Uptime/i.test(i.title))
  );
  // Covered ISO 9001 / ISO 27001 certifications are not duplicated alongside doc-05
  const isoItems = checklist.items.filter((i) => /ISO 9001|ISO 27001/i.test(i.title));
  assert.equal(isoItems.length, 1);

  // Every item has sourceReference and category
  for (const item of checklist.items) {
    assert.ok(item.title.length > 0);
    assert.ok(item.description.length > 0);
    assert.ok(item.category.length > 0);
    assert.ok(item.sourceReference && item.sourceReference.length > 0);
  }
});

test("Handles missing analysis and missing/empty requiredDocuments without inventing requirements", () => {
  // Null analysis -> empty checklist (no generic DEFAULT_CHECKLIST items)
  const missing = generateBidChecklist(null);
  assert.equal(missing.items.length, 0);
  assert.equal(missing.counts.total, 0);

  // Analysis with empty requiredDocuments and no requirements -> zero invented items
  const sparseEmpty = makeCustomAnalysis();
  const emptyChecklist = generateBidChecklist(sparseEmpty);
  assert.equal(emptyChecklist.items.length, 0);

  // Analysis with missing requiredDocuments but concrete financial/cert/EMD extraction builds checklist strictly from those
  const partialExtraction = makeCustomAnalysis({
    requiredDocuments: [],
    financialRequirements: [
      {
        id: "fin-1",
        category: "financial",
        requirement: "Minimum average annual turnover of ₹3.00 Crore",
        extractedValue: "₹3.00 Crore Turnover",
        status: "matched",
        explanation: "Satisfied",
        sourceReference: "Clause 3.1, Page 5",
      },
    ],
    certificationRequirements: [
      {
        id: "cert-1",
        category: "certification",
        requirement: "Valid ISO 27001 certification required",
        extractedValue: "ISO 27001",
        status: "not_matched",
        explanation: "Missing",
        sourceReference: "Clause 3.4, Page 6",
      },
    ],
    feesAndEMD: {
      tenderFee: "₹5,000",
      emdAmount: "₹1,50,000",
      emdExemptionDetails: "100% exempt for Udyam MSMEs",
      paymentModes: "NEFT / BG",
      sourceReference: "Clause 2.8, Page 4",
    },
  });

  const partialChecklist = generateBidChecklist(partialExtraction);
  assert.equal(partialChecklist.items.length, 4);
  assert.ok(partialChecklist.items.some((i) => i.category === "Financial"));
  assert.ok(partialChecklist.items.some((i) => i.category === "Certifications"));
  assert.ok(partialChecklist.items.some((i) => i.title.includes("EMD Payment")));
  assert.ok(partialChecklist.items.some((i) => i.title.includes("Tender Document Fee")));

  // Verify ChecklistModal source no longer holds static DEFAULT_CHECKLIST
  const modalSrc = readFileSync(
    path.join(process.cwd(), "src/components/ChecklistModal.tsx"),
    "utf8"
  );
  assert.equal(modalSrc.includes("DEFAULT_CHECKLIST"), false);
});

test("Classifies mandatory, optional, and unclear requirements accurately", () => {
  const analysis = makeCustomAnalysis({
    requiredDocuments: [
      {
        id: "d-mand",
        documentName: "Signed Integrity Pact",
        mandatoryStatus: "Mandatory",
        reason: "Required for contracts above ₹1 Crore",
        sourceReference: "Annexure V",
      },
      {
        id: "d-opt",
        documentName: "Client Appreciation Letters",
        mandatoryStatus: "Recommended",
        reason: "Helpful for technical scoring",
        sourceReference: "Section 4",
      },
      {
        id: "d-cond",
        documentName: "Consortium Joint Venture Agreement",
        mandatoryStatus: "Conditional",
        reason: "Required only if bidding as a consortium",
        sourceReference: "Clause 2.9",
      },
    ],
    technicalRequirements: [
      {
        id: "t-unclear",
        category: "technical",
        requirement: "Prior smart-city experience may be considered at purchaser discretion",
        extractedValue: "Smart-city experience (discretionary)",
        status: "review",
        explanation: "Ambiguous",
        sourceReference: "Clause 5.1",
      },
    ],
  });

  const checklist = generateBidChecklist(analysis);
  const byId = new Map(checklist.items.map((i) => [i.id, i]));

  assert.equal(byId.get("reqdoc:d-mand")?.requirementStatus, "mandatory");
  assert.equal(byId.get("reqdoc:d-opt")?.requirementStatus, "optional");
  assert.equal(byId.get("reqdoc:d-cond")?.requirementStatus, "unclear");
  assert.equal(byId.get("technical:t-unclear")?.requirementStatus, "unclear");
  assert.equal(checklist.counts.mandatory, 1);
  assert.equal(checklist.counts.optional, 1);
  assert.equal(checklist.counts.unclear, 2);
});

test("Checklist completion persists across refreshes and stays isolated by tender ID", () => {
  withMockLocalStorage((store) => {
    const a1 = makeCustomAnalysis({
      tenderId: "tender-001",
      requiredDocuments: [
        {
          id: "doc-a",
          documentName: "Audited Balance Sheet",
          mandatoryStatus: "Mandatory",
          reason: "Turnover proof",
          sourceReference: "Clause 3.1",
        },
        {
          id: "doc-b",
          documentName: "Power of Attorney",
          mandatoryStatus: "Mandatory",
          reason: "Authorized signatory",
          sourceReference: "Annexure II",
        },
      ],
    });
    const a2 = makeCustomAnalysis({
      id: "analysis-ai-tender-002",
      tenderId: "tender-002",
      documentName: "NHAI-RFP.pdf",
      requiredDocuments: [
        {
          id: "doc-a",
          documentName: "Audited Balance Sheet",
          mandatoryStatus: "Mandatory",
          reason: "Turnover proof",
          sourceReference: "Clause 3.1",
        },
      ],
    });

    const c1 = generateBidChecklist(a1, { savedAt: "2026-12-26T10:00:00.000Z" });
    const c2 = generateBidChecklist(a2, { savedAt: "2026-12-26T10:05:00.000Z" });
    const ids1 = c1.items.map((i) => i.id);
    const ids2 = c2.items.map((i) => i.id);

    // Initially nothing is pre-checked
    assert.deepEqual(
      loadChecklistState({
        tenderId: "tender-001",
        analysisVersion: c1.analysisVersion,
        validItemIds: ids1,
      }).checkedIds,
      []
    );

    // Mark item complete
    toggleChecklistItem({
      tenderId: "tender-001",
      analysisVersion: c1.analysisVersion,
      documentName: c1.documentName,
      validItemIds: ids1,
      itemId: "reqdoc:doc-a",
    });

    // Reloading (e.g., page refresh / navigation) restores completion state
    const reloaded1 = loadChecklistState({
      tenderId: "tender-001",
      analysisVersion: c1.analysisVersion,
      validItemIds: ids1,
    });
    assert.deepEqual(reloaded1.checkedIds, ["reqdoc:doc-a"]);
    assert.equal(reloaded1.isOutdated, false);

    // Tender-002 remains completely unaffected
    const loaded2 = loadChecklistState({
      tenderId: "tender-002",
      analysisVersion: c2.analysisVersion,
      validItemIds: ids2,
    });
    assert.deepEqual(loaded2.checkedIds, []);

    // Toggle back to incomplete
    toggleChecklistItem({
      tenderId: "tender-001",
      analysisVersion: c1.analysisVersion,
      documentName: c1.documentName,
      validItemIds: ids1,
      itemId: "reqdoc:doc-a",
    });
    assert.deepEqual(
      loadChecklistState({
        tenderId: "tender-001",
        analysisVersion: c1.analysisVersion,
        validItemIds: ids1,
      }).checkedIds,
      []
    );

    // Tampered storage belonging to another tenderId is ignored safely
    store.set(
      getChecklistStorageKey("tender-002"),
      JSON.stringify({
        version: 1,
        tenderId: "tender-001",
        analysisVersion: c2.analysisVersion,
        documentName: "NHAI-RFP.pdf",
        checkedItemIds: ["reqdoc:doc-a"],
        updatedAt: new Date().toISOString(),
      })
    );
    assert.deepEqual(
      loadChecklistState({
        tenderId: "tender-002",
        analysisVersion: c2.analysisVersion,
        validItemIds: ids2,
      }).checkedIds,
      []
    );

    clearChecklistState("tender-001");
    clearChecklistState("tender-002");
  });
});

test("Replacing tender analysis marks prior checklist outdated without auto-completing new items", () => {
  withMockLocalStorage(() => {
    const v1Analysis = makeCustomAnalysis({
      documentName: "RFP-v1.pdf",
      requiredDocuments: [
        {
          id: "doc-1",
          documentName: "Certificate of Incorporation",
          mandatoryStatus: "Mandatory",
          reason: "Legal identity",
          sourceReference: "Page 4",
        },
      ],
    });
    const c1 = generateBidChecklist(v1Analysis, {
      savedAt: "2026-12-26T10:00:00.000Z",
    });

    toggleChecklistItem({
      tenderId: "tender-001",
      analysisVersion: c1.analysisVersion,
      documentName: "RFP-v1.pdf",
      validItemIds: c1.items.map((i) => i.id),
      itemId: "reqdoc:doc-1",
    });

    // Replace analysis with RFP-v2.pdf adding a new mandatory item doc-2
    const v2Analysis = makeCustomAnalysis({
      documentName: "RFP-v2.pdf",
      analyzedAt: "26 Dec 2026, 07:30 pm",
      requiredDocuments: [
        {
          id: "doc-1",
          documentName: "Certificate of Incorporation",
          mandatoryStatus: "Mandatory",
          reason: "Legal identity",
          sourceReference: "Page 4",
        },
        {
          id: "doc-2",
          documentName: "ISO 27001 Certificate",
          mandatoryStatus: "Mandatory",
          reason: "Security requirement",
          sourceReference: "Page 9",
        },
      ],
    });
    const c2 = generateBidChecklist(v2Analysis, {
      savedAt: "2026-12-26T19:30:00.000Z",
    });

    assert.notEqual(
      computeAnalysisVersion(v1Analysis, "2026-12-26T10:00:00.000Z"),
      computeAnalysisVersion(v2Analysis, "2026-12-26T19:30:00.000Z")
    );

    const stateAfterReplace = loadChecklistState({
      tenderId: "tender-001",
      analysisVersion: c2.analysisVersion,
      validItemIds: c2.items.map((i) => i.id),
    });

    assert.equal(stateAfterReplace.isOutdated, true);
    assert.equal(stateAfterReplace.previousDocumentName, "RFP-v1.pdf");
    // Crucially: new checklist starts unchecked; nothing silently marked completed
    assert.deepEqual(stateAfterReplace.checkedIds, []);
    // Surviving matching item ID is offered only as explicit carryover candidate
    assert.deepEqual(stateAfterReplace.matchingCarryoverIds, ["reqdoc:doc-1"]);

    // Acknowledging / starting fresh updates stored version and clears outdated flag
    saveChecklistState({
      tenderId: "tender-001",
      analysisVersion: c2.analysisVersion,
      documentName: "RFP-v2.pdf",
      checkedItemIds: [],
    });
    const resetState = loadChecklistState({
      tenderId: "tender-001",
      analysisVersion: c2.analysisVersion,
      validItemIds: c2.items.map((i) => i.id),
    });
    assert.equal(resetState.isOutdated, false);
    assert.deepEqual(resetState.checkedIds, []);
  });
});
