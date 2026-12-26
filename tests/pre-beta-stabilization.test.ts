import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/analyze-tender/route";
import { getActiveProviderStatus } from "@/lib/ai/provider";
import { resetRateLimiterForTests } from "@/lib/security/rateLimiter";
import { validateAndSanitizeCompanyProfile } from "@/lib/security/sanitize";
import {
  evaluateCertificationRequirement,
  evaluateExperienceRequirement,
  evaluateFinancialRequirement,
  evaluateGeographicalRequirement,
} from "@/lib/eligibility";
import {
  filterAndSortTenders,
  evaluateAllTenders,
  getAvailableTenderCategories,
  getAvailableTenderLocations,
} from "@/lib/matcher";
import {
  getTenderLifecycleInfo,
  matchesLifecycleFilter,
} from "@/lib/tenderLifecycle";
import {
  computeProfileFingerprint,
  isProfileSnapshotOutdated,
  loadStoredAnalysis,
  saveStoredAnalysis,
} from "@/lib/analysisStorage";
import {
  generateBidChecklist,
  loadChecklistState,
  toggleChecklistItem,
} from "@/lib/checklist";
import { clearStoredProfile, getSavedTenderIds, saveStoredProfile, toggleSavedTender } from "@/lib/storage";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";
import { CompanyProfile, TenderDocumentAnalysis } from "@/types";

function buildPdf(streamContent: string | null): Buffer {
  const objects: string[] = [];
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  if (streamContent !== null) {
    objects.push(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n"
    );
    objects.push(
      `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`
    );
    objects.push(
      "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    );
  } else {
    objects.push(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n"
    );
  }

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}

function buildEncryptedLookingPdf(): Buffer {
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n",
    "4 0 obj\n<< /Filter /Standard /V 2 /R 3 /Length 128 /O (abc) /U (def) /P -4 >>\nendobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Encrypt 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}

function makePostRequest(opts: {
  pdfBytes: Buffer;
  tenderId?: string;
  profile?: string | null;
  demoMode?: string;
  ip?: string;
  accept?: string;
  signal?: AbortSignal;
}): NextRequest {
  const form = new FormData();
  form.append(
    "file",
    new File([new Uint8Array(opts.pdfBytes)], "tender-spec.pdf", {
      type: "application/pdf",
    })
  );
  form.append("tenderId", opts.tenderId ?? "tender-001");
  if (opts.profile !== undefined && opts.profile !== null) {
    form.append("companyProfile", opts.profile);
  }
  if (opts.demoMode !== undefined) {
    form.append("demoMode", opts.demoMode);
  }

  const headers: Record<string, string> = {};
  if (opts.ip) headers["x-real-ip"] = opts.ip;
  if (opts.accept) headers["accept"] = opts.accept;

  return new NextRequest("http://localhost:3000/api/analyze-tender", {
    method: "POST",
    headers,
    body: form,
    signal: opts.signal,
  });
}

test("AI provider status, explicit mock vs live config, no silent fallback, and no quota charge on 503", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  const prevKey = process.env.AI_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  const prevMax = process.env.ANALYSIS_RATE_LIMIT_MAX_REQUESTS;
  const prevFetch = globalThis.fetch;

  try {
    resetRateLimiterForTests();
    process.env.ANALYSIS_RATE_LIMIT_MAX_REQUESTS = "2";

    // 1. Explicit mock mode status
    process.env.DOCUMENT_ANALYSIS_PROVIDER = "mock";
    delete process.env.AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    assert.equal(getActiveProviderStatus().status, "demo");
    assert.equal(getActiveProviderStatus().mode, "mock");

    // 2. OpenAI mode without key -> unconfigured; 503 never falls back silently or wastes quota
    process.env.DOCUMENT_ANALYSIS_PROVIDER = "openai";
    const unconf = getActiveProviderStatus();
    assert.equal(unconf.status, "unconfigured");
    assert.equal(unconf.canUseExplicitDemo, true);

    const textPdf = buildPdf(
      "BT /F1 12 Tf 72 720 Td (Minimum annual turnover Rs 2.50 Crore for 3 years) Tj ET"
    );

    // Hit 503 twice (equal to max=2) — must NOT deduct client quota
    for (let i = 0; i < 3; i++) {
      const res503 = await POST(
        makePostRequest({
          pdfBytes: textPdf,
          ip: "203.0.113.150",
        })
      );
      assert.equal(res503.status, 503);
      const body503 = (await res503.json()) as { code: string };
      assert.equal(body503.code, "AI_SERVICE_UNAVAILABLE");
    }

    // Explicit demoMode=true when unconfigured succeeds explicitly as demo data
    const demoRes = await POST(
      makePostRequest({
        pdfBytes: textPdf,
        demoMode: "true",
        ip: "203.0.113.150",
      })
    );
    assert.equal(demoRes.status, 200);
    // Full limit=2 meant 1 remaining after the 3 previous 503 errors!
    assert.equal(demoRes.headers.get("x-ratelimit-remaining"), "1");
    const demoBody = (await demoRes.json()) as {
      analysis: TenderDocumentAnalysis;
    };
    assert.equal(demoBody.analysis.provenance?.isDemoData, true);
    assert.equal(demoBody.analysis.provenance?.isLiveAI, false);

    // 3. Live AI configured mode -> live_ready; 401 upstream error also refunds quota
    process.env.AI_API_KEY = "sk-test-live-configured-999999";
    assert.equal(getActiveProviderStatus().status, "live_ready");
    assert.equal(getActiveProviderStatus().canUseExplicitDemo, false);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: { message: "bad key" } }), {
        status: 401,
      })) as typeof fetch;

    const authFailRes = await POST(
      makePostRequest({
        pdfBytes: textPdf,
        demoMode: "true", // Must NOT bypass live OpenAI when configured!
        ip: "203.0.113.151",
      })
    );
    assert.equal(authFailRes.status, 503);

    // Subsequent valid request on same IP still sees full remaining (2 - 1 = 1) because 401 refunded
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  tenderTitle: "Live Cloud Tender",
                  issuingAuthority: "NIC",
                  tenderSummary: "Live summary",
                  financialRequirements: [],
                  experienceRequirements: [],
                  technicalRequirements: [],
                  certificationRequirements: [],
                  legalRequirements: [],
                  geographicalRequirements: [],
                  requiredDocuments: [],
                  importantDates: {
                    publishedDate: "2026-09-01",
                    submissionDeadline: "2026-10-24",
                    sourceReference: "Page 1",
                  },
                  feesAndEMD: {
                    tenderFee: "Nil",
                    emdAmount: "Nil",
                    emdExemptionDetails: "None",
                    paymentModes: "Online",
                    sourceReference: "Page 1",
                  },
                  riskFlags: [],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )) as typeof fetch;

    const liveOkRes = await POST(
      makePostRequest({
        pdfBytes: textPdf,
        ip: "203.0.113.151",
      })
    );
    assert.equal(liveOkRes.status, 200);
    assert.equal(liveOkRes.headers.get("x-ratelimit-remaining"), "1");
    const liveOkJson = (await liveOkRes.json()) as {
      analysis: TenderDocumentAnalysis;
    };
    assert.equal(liveOkJson.analysis.provenance?.isLiveAI, true);
    assert.equal(liveOkJson.analysis.provenance?.isDemoData, false);
  } finally {
    resetRateLimiterForTests();
    globalThis.fetch = prevFetch;
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
    if (prevKey === undefined) delete process.env.AI_API_KEY;
    else process.env.AI_API_KEY = prevKey;
    if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevOpenAi;
    if (prevMax === undefined) delete process.env.ANALYSIS_RATE_LIMIT_MAX_REQUESTS;
    else process.env.ANALYSIS_RATE_LIMIT_MAX_REQUESTS = prevMax;
  }
});

test("Scanned/empty PDFs are rejected with 422 in BOTH mock and live AI modes, along with corrupted and encrypted PDFs", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  const prevKey = process.env.AI_API_KEY;

  try {
    resetRateLimiterForTests();
    const blankPdf = buildPdf(null);
    const corruptPdf = Buffer.from("%PDF-1.4\ncorrupted-xref");
    const encryptedPdf = buildEncryptedLookingPdf();

    // Mock mode rejects scanned PDF cleanly instead of returning template output
    process.env.DOCUMENT_ANALYSIS_PROVIDER = "mock";
    const mockScannedRes = await POST(
      makePostRequest({
        pdfBytes: blankPdf,
        ip: "203.0.113.160",
      })
    );
    assert.equal(mockScannedRes.status, 422);
    assert.equal(
      ((await mockScannedRes.json()) as { code: string }).code,
      "PDF_TEXT_EXTRACTION_FAILED"
    );

    // Corrupted PDF -> 400
    const corruptRes = await POST(
      makePostRequest({
        pdfBytes: corruptPdf,
        ip: "203.0.113.161",
      })
    );
    assert.equal(corruptRes.status, 400);
    assert.equal(((await corruptRes.json()) as { code: string }).code, "CORRUPTED_PDF");

    // Encrypted PDF -> 422 PDF_ENCRYPTED
    const encRes = await POST(
      makePostRequest({
        pdfBytes: encryptedPdf,
        ip: "203.0.113.162",
      })
    );
    assert.equal(encRes.status, 422);
    assert.equal(((await encRes.json()) as { code: string }).code, "PDF_ENCRYPTED");

    // Live AI mode also rejects scanned PDF cleanly before upstream call
    process.env.DOCUMENT_ANALYSIS_PROVIDER = "openai";
    process.env.AI_API_KEY = "sk-test-dummy-123456";
    const liveScannedRes = await POST(
      makePostRequest({
        pdfBytes: blankPdf,
        ip: "203.0.113.163",
      })
    );
    assert.equal(liveScannedRes.status, 422);
    assert.equal(
      ((await liveScannedRes.json()) as { code: string }).code,
      "PDF_TEXT_EXTRACTION_FAILED"
    );
  } finally {
    resetRateLimiterForTests();
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
    if (prevKey === undefined) delete process.env.AI_API_KEY;
    else process.env.AI_API_KEY = prevKey;
  }
});

test("Company profile extensions (net worth, working capital, Govt/PSU projects, custom certs), sanitization, clearing, and backward compatibility", () => {
  // 1. Net worth & working capital never use annualTurnover
  const baseNoExtra: CompanyProfile = {
    ...DEFAULT_COMPANY_PROFILE,
    annualTurnover: "Above ₹50 Crore",
  };
  assert.equal(
    evaluateFinancialRequirement(
      {
        requirementText: "Positive net worth across last 3 FYs",
        extractedValue: "Positive Net Worth",
      },
      baseNoExtra
    ).status,
    "not_available"
  );
  assert.equal(
    evaluateFinancialRequirement(
      {
        requirementText: "Minimum working capital of ₹2.00 Crore",
        extractedValue: "₹2.00 Crore",
      },
      baseNoExtra
    ).status,
    "not_available"
  );

  // Explicit net worth & working capital evaluate numerically
  const richFinancialProfile: CompanyProfile = {
    ...DEFAULT_COMPANY_PROFILE,
    netWorthCrores: 3.5,
    workingCapitalCrores: 1.0,
  };
  assert.equal(
    evaluateFinancialRequirement(
      {
        requirementText: "Minimum net worth of ₹2.50 Crore required",
        extractedValue: "₹2.50 Crore",
      },
      richFinancialProfile
    ).status,
    "matched"
  );
  assert.equal(
    evaluateFinancialRequirement(
      {
        requirementText: "Positive net worth certified by CA",
        extractedValue: "Positive Net Worth",
      },
      richFinancialProfile
    ).status,
    "matched"
  );
  assert.equal(
    evaluateFinancialRequirement(
      {
        requirementText: "Minimum working capital of ₹2.00 Crore",
        extractedValue: "₹2.00 Crore",
      },
      richFinancialProfile
    ).status,
    "not_matched"
  );

  // 2. Govt/PSU experience flag + project values
  const govtWorkOrder = {
    requirementText:
      "At least 1 similar Govt/PSU project completed of value not less than ₹2.00 Crore",
    extractedValue: "1 Similar Govt/PSU Project (≥ ₹2.00 Cr)",
  };
  assert.equal(
    evaluateExperienceRequirement(govtWorkOrder, {
      ...DEFAULT_COMPANY_PROFILE,
      largestProjectValueCrores: 3.0,
      completedSimilarProjectsCount: 2,
      hasGovtOrPsuExperience: true,
    }).status,
    "matched"
  );
  assert.equal(
    evaluateExperienceRequirement(govtWorkOrder, {
      ...DEFAULT_COMPANY_PROFILE,
      largestProjectValueCrores: 3.0,
      completedSimilarProjectsCount: 2,
      hasGovtOrPsuExperience: false,
    }).status,
    "not_matched"
  );
  assert.equal(
    evaluateExperienceRequirement(govtWorkOrder, {
      ...DEFAULT_COMPANY_PROFILE,
      largestProjectValueCrores: 3.0,
      completedSimilarProjectsCount: 2,
    }).status,
    "review"
  );

  // 3. Custom certifications matching
  const customCertProfile: CompanyProfile = {
    ...DEFAULT_COMPANY_PROFILE,
    certifications: ["GST Registered", "ISO 14001", "STQC Certified Devices", "CDSCO License"],
  };
  assert.equal(
    evaluateCertificationRequirement(
      { requirementText: "Valid ISO 14001 environmental certification", extractedValue: "ISO 14001" },
      customCertProfile
    ).status,
    "matched"
  );
  assert.equal(
    evaluateCertificationRequirement(
      { requirementText: "STQC Certification for Biometric Sensors", extractedValue: "STQC" },
      customCertProfile
    ).status,
    "matched"
  );
  assert.equal(
    evaluateCertificationRequirement(
      { requirementText: "MNRE Empanelment", extractedValue: "MNRE" },
      customCertProfile
    ).status,
    "not_available"
  );

  // 4. Server sanitization rejects/strips negative project/working capital counts while keeping valid numbers
  const sanitized = validateAndSanitizeCompanyProfile(
    JSON.stringify({
      ...DEFAULT_COMPANY_PROFILE,
      largestProjectValueCrores: -5,
      completedSimilarProjectsCount: -2,
      workingCapitalCrores: -1,
      netWorthCrores: 4.2,
      hasGovtOrPsuExperience: true,
      relevantProjectExperience: "Completed NIC cloud setup",
    })
  );
  assert.equal(sanitized.ok, true);
  if (sanitized.ok && sanitized.profile) {
    assert.equal(sanitized.profile.largestProjectValueCrores, undefined);
    assert.equal(sanitized.profile.completedSimilarProjectsCount, undefined);
    assert.equal(sanitized.profile.workingCapitalCrores, undefined);
    assert.equal(sanitized.profile.netWorthCrores, 4.2);
    assert.equal(sanitized.profile.hasGovtOrPsuExperience, true);
    assert.equal(sanitized.profile.relevantProjectExperience, "Completed NIC cloud setup");
  }

  // 5. Profile clearing preserves saved tenders & flags analysis outdated cleanly
  const localStore = new Map<string, string>();
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevLS = (globalThis as Record<string, unknown>).localStorage;
  const prevSS = (globalThis as Record<string, unknown>).sessionStorage;
  const prevEv = (globalThis as Record<string, unknown>).Event;
  (globalThis as Record<string, unknown>).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => localStore.get(k) ?? null,
    setItem: (k: string, v: string) => localStore.set(k, v),
    removeItem: (k: string) => localStore.delete(k),
  };
  (globalThis as Record<string, unknown>).sessionStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  (globalThis as Record<string, unknown>).Event = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };
  try {
    toggleSavedTender("tender-001");
    saveStoredProfile(DEFAULT_COMPANY_PROFILE);
    saveStoredAnalysis({
      tenderId: "tender-001",
      profile: DEFAULT_COMPANY_PROFILE,
      analysis: {
        id: "analysis-ai-tender-001",
        tenderId: "tender-001",
        tenderTitle: "Test",
        documentName: "rfp.pdf",
        documentSizeFormatted: "1 MB",
        analyzedAt: "26 Dec 2026",
        overallReviewStatus: "Review Required",
        statusSummary: "Summary",
        tenderSummary: "Summary",
        financialRequirements: [],
        experienceRequirements: [],
        technicalRequirements: [],
        certificationRequirements: [],
        legalRegistrationRequirements: [],
        requiredDocuments: [],
        importantDates: {
          publishedDate: "2026-09-01",
          submissionDeadline: "2026-10-24",
          sourceReference: "P1",
        },
        feesAndEMD: {
          tenderFee: "Nil",
          emdAmount: "Nil",
          emdExemptionDetails: "None",
          paymentModes: "Online",
          sourceReference: "P1",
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
        recommendedNextStep: "Review",
      },
    });
    clearStoredProfile();
    assert.deepEqual(getSavedTenderIds(), ["tender-001"]);
    const loaded = loadStoredAnalysis("tender-001", { currentProfile: null });
    assert.equal(loaded.status, "found");
    if (loaded.status === "found") {
      assert.equal(loaded.isProfileOutdated, true);
    }
  } finally {
    (globalThis as Record<string, unknown>).window = prevWin;
    (globalThis as Record<string, unknown>).localStorage = prevLS;
    (globalThis as Record<string, unknown>).sessionStorage = prevSS;
    (globalThis as Record<string, unknown>).Event = prevEv;
  }
});

test("Geographical restriction evaluator handles state, regional, local-office, missing, excluded, and ambiguous clauses", () => {
  const mahaProfile: CompanyProfile = {
    ...DEFAULT_COMPANY_PROFILE,
    businessLocation: "Pune, Maharashtra",
    operatingStates: ["Maharashtra", "Gujarat"],
  };

  // State match
  assert.equal(
    evaluateGeographicalRequirement(
      {
        eligibleStates: ["Maharashtra"],
        localOfficeRequired: false,
        requirementText: "Bidders operating in Maharashtra",
      },
      mahaProfile
    ).status,
    "matched"
  );

  // State mismatch
  assert.equal(
    evaluateGeographicalRequirement(
      {
        eligibleStates: ["Tamil Nadu"],
        localOfficeRequired: false,
        requirementText: "Restricted to entities operating in Tamil Nadu",
      },
      mahaProfile
    ).status,
    "not_matched"
  );

  // Local office in same state MUST NOT auto-match (state co-location != office proof)
  assert.equal(
    evaluateGeographicalRequirement(
      {
        eligibleStates: ["Maharashtra"],
        districtRestrictions: ["Nagpur District"],
        localOfficeRequired: true,
        localPresenceRequirement: "Must maintain service center in Nagpur District",
        requirementText: "Local service office mandatory in Nagpur District",
      },
      mahaProfile
    ).status,
    "review"
  );

  // Mandatory registered office in different state -> not_matched
  assert.equal(
    evaluateGeographicalRequirement(
      {
        eligibleStates: ["Karnataka"],
        registeredOfficeRequirement: "Bidder must have registered office in Karnataka",
        localOfficeRequired: true,
        requirementText: "Registered office in Karnataka mandatory",
      },
      mahaProfile
    ).status,
    "not_matched"
  );

  // Excluded location
  assert.equal(
    evaluateGeographicalRequirement(
      {
        exclusions: ["Maharashtra"],
        requirementText: "Firms headquartered in Maharashtra are excluded from Lot B",
      },
      mahaProfile
    ).status,
    "not_matched"
  );

  // Ambiguous regional clause -> review
  assert.equal(
    evaluateGeographicalRequirement(
      {
        eligibleRegions: ["Western Region"],
        isAmbiguous: true,
        requirementText: "Western Region preference at purchaser discretion",
      },
      mahaProfile
    ).status,
    "review"
  );

  // Missing profile location -> not_available
  assert.equal(
    evaluateGeographicalRequirement(
      {
        eligibleStates: ["Maharashtra"],
        requirementText: "Operating in Maharashtra",
      },
      null
    ).status,
    "not_available"
  );
});

test("Tender lifecycle classification covers Open, Closing Soon, Closed, Expired, Upcoming and dynamic filters cover all 12 tenders", () => {
  const refDate = "2026-10-15";

  assert.equal(
    getTenderLifecycleInfo(
      { publishedDate: "2026-09-01", closingDate: "2026-11-15" },
      refDate
    ).status,
    "Open"
  );
  assert.equal(
    getTenderLifecycleInfo(
      { publishedDate: "2026-09-01", closingDate: "2026-10-20" },
      refDate
    ).status,
    "Closing Soon"
  );
  assert.equal(
    getTenderLifecycleInfo(
      { publishedDate: "2026-09-01", closingDate: "2026-10-05" },
      refDate
    ).status,
    "Closed"
  );
  assert.equal(
    getTenderLifecycleInfo(
      { publishedDate: "2026-07-01", closingDate: "2026-08-15" },
      refDate
    ).status,
    "Expired"
  );
  assert.equal(
    getTenderLifecycleInfo(
      { publishedDate: "2026-10-20", closingDate: "2026-11-20" },
      refDate
    ).status,
    "Upcoming"
  );

  // Dynamic categories and locations cover EVERY mock tender (including tender-003 railway zones)
  const categories = getAvailableTenderCategories(MOCK_TENDERS);
  const locations = getAvailableTenderLocations(MOCK_TENDERS);
  assert.ok(locations.includes("Northern & North-Western Railway Zones"));

  const evaluated = evaluateAllTenders(MOCK_TENDERS, DEFAULT_COMPANY_PROFILE);
  const railwayFiltered = filterAndSortTenders(evaluated, {
    location: "Northern & North-Western Railway Zones",
  });
  assert.equal(railwayFiltered.length, 1);
  assert.equal(railwayFiltered[0].tender.id, "tender-003");
  for (const t of MOCK_TENDERS) {
    assert.ok(categories.includes(t.category), `Missing category for ${t.id}`);
    const matchingLoc = locations.find(
      (loc) =>
        t.location.toLowerCase().includes(loc.toLowerCase()) ||
        loc.toLowerCase().includes(t.location.toLowerCase())
    );
    assert.ok(matchingLoc, `No derived location filter matches ${t.id}: ${t.location}`);
  }

  // Filter & closing_soon sort put active tenders before closed/expired tenders
  const mixedTenders = [
    ...MOCK_TENDERS.slice(0, 2), // closingDate 2026-10-24 (Closing Soon on 2026-10-15), 2026-11-15 (Open)
    MOCK_TENDERS[9], // closingDate 2026-10-08 (Closed on 2026-10-15)
  ];
  const mixedEval = evaluateAllTenders(mixedTenders, DEFAULT_COMPANY_PROFILE);
  const sortedMixed = filterAndSortTenders(mixedEval, {
    sortBy: "closing_soon",
    referenceDate: refDate,
  });
  assert.equal(sortedMixed[0].tender.id, "tender-001");
  assert.equal(sortedMixed[1].tender.id, "tender-002");
  assert.equal(sortedMixed[2].tender.id, "tender-010");

  const activeOnly = filterAndSortTenders(mixedEval, {
    lifecycleStatus: "active",
    referenceDate: refDate,
  });
  assert.equal(activeOnly.length, 2);
  assert.equal(activeOnly.some((x) => x.tender.id === "tender-010"), false);
  assert.equal(
    matchesLifecycleFilter(
      getTenderLifecycleInfo(MOCK_TENDERS[9], "2026-12-26"),
      "Expired"
    ),
    true
  );
});

test("Client cancellation, timeout, in-flight lock release, and verified evidence traceability", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  const prevKey = process.env.AI_API_KEY;
  const prevFetch = globalThis.fetch;

  try {
    resetRateLimiterForTests();
    process.env.DOCUMENT_ANALYSIS_PROVIDER = "openai";
    process.env.AI_API_KEY = "sk-test-traceability-123456";

    const verbatimText = "Minimum average annual turnover of Rs 2.50 Crore during last 3 years";
    const pdf = buildPdf(`BT /F1 12 Tf 72 720 Td (${verbatimText}) Tj ET`);

    // 1. Client abort cancels upstream fetch and releases in-flight lock for retry
    const ac = new AbortController();
    globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      })) as typeof fetch;

    const cancelledPromise = POST(
      makePostRequest({
        pdfBytes: pdf,
        ip: "203.0.113.180",
        signal: ac.signal,
      })
    );
    setTimeout(() => ac.abort(), 30);
    const cancelledRes = await cancelledPromise;
    assert.equal(cancelledRes.status, 499);
    assert.equal(((await cancelledRes.json()) as { code: string }).code, "REQUEST_CANCELLED");

    // 2. Retry succeeds immediately (lock was cleanly released!) AND verifies quotes strictly
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  tenderTitle: "Cloud RFP",
                  issuingAuthority: "NIC",
                  tenderSummary: "Summary",
                  financialRequirements: [
                    {
                      id: "fin-1",
                      requirement: "Minimum annual turnover of ₹2.50 Crore",
                      extractedValue: "₹2.50 Crore",
                      page: 1,
                      snippet: verbatimText, // Exact match in PDF -> quoteVerified: true
                      sourceReference: "Clause 3.1, Page 1",
                    },
                    {
                      id: "fin-2",
                      requirement: "Positive net worth",
                      extractedValue: "Positive Net Worth",
                      page: 99, // Out of range page -> must be discarded!
                      snippet: "Fabricated quote never appearing in PDF", // -> quoteVerified: false!
                      sourceReference: "Clause 3.2",
                      isAmbiguous: true,
                    },
                  ],
                  experienceRequirements: [],
                  technicalRequirements: [],
                  certificationRequirements: [],
                  legalRequirements: [],
                  geographicalRequirements: [
                    {
                      id: "geo-1",
                      eligibleStates: ["Maharashtra"],
                      eligibleRegions: [],
                      districtRestrictions: [],
                      localOfficeRequired: false,
                      exclusions: [],
                      requirement: "Bidders in Maharashtra",
                      extractedValue: "Maharashtra",
                      page: 1,
                      sourceReference: "Clause 2.1, Page 1",
                    },
                  ],
                  requiredDocuments: [],
                  importantDates: {
                    publishedDate: "2026-09-01",
                    submissionDeadline: "2026-10-24",
                    sourceReference: "Page 1",
                  },
                  feesAndEMD: {
                    tenderFee: "Nil",
                    emdAmount: "Nil",
                    emdExemptionDetails: "None",
                    paymentModes: "Online",
                    sourceReference: "Page 1",
                  },
                  riskFlags: [],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )) as typeof fetch;

    const retryRes = await POST(
      makePostRequest({
        pdfBytes: pdf,
        profile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
        ip: "203.0.113.180",
      })
    );
    assert.equal(retryRes.status, 200);
    const body = (await retryRes.json()) as { analysis: TenderDocumentAnalysis };

    const fin1 = body.analysis.financialRequirements[0];
    assert.equal(fin1.quoteVerified, true);
    assert.equal(fin1.sourcePage, 1);
    assert.equal(fin1.sourceSnippet, verbatimText);

    const fin2 = body.analysis.financialRequirements[1];
    assert.equal(fin2.quoteVerified, false);
    assert.equal(fin2.sourcePage, undefined);
    assert.equal(fin2.sourceSnippet, undefined);
    assert.equal(fin2.isAmbiguous, true);

    assert.equal(body.analysis.geographicalRequirements?.length, 1);
    assert.equal(body.analysis.geographicalRequirements?.[0].status, "matched");

    // 3. When OpenAI returns empty geographicalRequirements, side-by-side reports unavailable rather than static mock location
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  tenderTitle: "Cloud RFP",
                  issuingAuthority: "NIC",
                  tenderSummary: "Summary",
                  financialRequirements: [],
                  experienceRequirements: [],
                  technicalRequirements: [],
                  certificationRequirements: [],
                  legalRequirements: [],
                  geographicalRequirements: [],
                  requiredDocuments: [],
                  importantDates: {
                    publishedDate: "2026-09-01",
                    submissionDeadline: "2026-10-24",
                    sourceReference: "Page 1",
                  },
                  feesAndEMD: {
                    tenderFee: "Nil",
                    emdAmount: "Nil",
                    emdExemptionDetails: "None",
                    paymentModes: "Online",
                    sourceReference: "Page 1",
                  },
                  riskFlags: [],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      )) as typeof fetch;

    const noGeoRes = await POST(
      makePostRequest({
        pdfBytes: pdf,
        profile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
        ip: "203.0.113.181",
      })
    );
    assert.equal(noGeoRes.status, 200);
    const noGeoJson = (await noGeoRes.json()) as {
      analysis: TenderDocumentAnalysis;
    };
    const compLoc = noGeoJson.analysis.sideBySideComparison.find(
      (c) => c.id === "comp-location"
    );
    assert.equal(compLoc?.status, "not_available");
    assert.match(compLoc?.tenderRequires || "", /No geographical restriction specified/i);
  } finally {
    resetRateLimiterForTests();
    globalThis.fetch = prevFetch;
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
    if (prevKey === undefined) delete process.env.AI_API_KEY;
    else process.env.AI_API_KEY = prevKey;
  }
});

test("Checklist staleness detects profile changes, accessibility attributes exist, and dead modal is removed", () => {
  const originalFp = computeProfileFingerprint(DEFAULT_COMPANY_PROFILE);
  assert.equal(isProfileSnapshotOutdated(originalFp, DEFAULT_COMPANY_PROFILE), false);
  assert.equal(
    isProfileSnapshotOutdated(originalFp, {
      ...DEFAULT_COMPANY_PROFILE,
      netWorthCrores: 5.0,
    }),
    true
  );
  assert.equal(isProfileSnapshotOutdated("legacy:unknown", DEFAULT_COMPANY_PROFILE), false);

  // Verify checklist state stays preserved while outdated flag triggers on profile update
  const store = new Map<string, string>();
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevLS = (globalThis as Record<string, unknown>).localStorage;
  const prevEv = (globalThis as Record<string, unknown>).Event;
  (globalThis as Record<string, unknown>).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  (globalThis as Record<string, unknown>).Event = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };
  try {
    const providerAnalysis: TenderDocumentAnalysis = {
      id: "analysis-ai-tender-001",
      tenderId: "tender-001",
      tenderTitle: "Test",
      documentName: "doc.pdf",
      documentSizeFormatted: "1 MB",
      analyzedAt: "26 Dec 2026",
      overallReviewStatus: "Review Required",
      statusSummary: "Summary",
      tenderSummary: "Summary",
      financialRequirements: [],
      experienceRequirements: [],
      technicalRequirements: [],
      certificationRequirements: [],
      legalRegistrationRequirements: [],
      requiredDocuments: [
        {
          id: "doc-1",
          documentName: "Audited Statements",
          mandatoryStatus: "Mandatory",
          reason: "Proof",
          sourceReference: "Clause 3",
        },
      ],
      importantDates: {
        publishedDate: "2026-09-01",
        submissionDeadline: "2026-10-24",
        sourceReference: "P1",
      },
      feesAndEMD: {
        tenderFee: "Nil",
        emdAmount: "Nil",
        emdExemptionDetails: "None",
        paymentModes: "Online",
        sourceReference: "P1",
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
      recommendedNextStep: "Review",
    };
    const checklist = generateBidChecklist(providerAnalysis, {
      savedAt: "2026-12-26T10:00:00.000Z",
    });
    toggleChecklistItem({
      tenderId: "tender-001",
      analysisVersion: checklist.analysisVersion,
      documentName: "doc.pdf",
      validItemIds: checklist.items.map((i) => i.id),
      itemId: "reqdoc:doc-1",
    });
    const saved = loadChecklistState({
      tenderId: "tender-001",
      analysisVersion: checklist.analysisVersion,
      validItemIds: checklist.items.map((i) => i.id),
    });
    assert.deepEqual(saved.checkedIds, ["reqdoc:doc-1"]);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWin;
    (globalThis as Record<string, unknown>).localStorage = prevLS;
    (globalThis as Record<string, unknown>).Event = prevEv;
  }

  // Structural & Accessibility UI contract verification
  const root = process.cwd();
  assert.equal(
    existsSync(path.join(root, "src/components/DocumentAnalysisModal.tsx")),
    false
  );

  const profileFormSrc = readFileSync(
    path.join(root, "src/components/CompanyProfileForm.tsx"),
    "utf8"
  );
  assert.match(profileFormSrc, /type="checkbox"[\s\S]*className="sr-only peer"/);
  assert.match(profileFormSrc, /peer-focus-visible:ring-2/);
  assert.match(profileFormSrc, /aria-invalid=/);
  assert.match(profileFormSrc, /clearStoredProfile/);
  assert.match(profileFormSrc, /companyName\.trim\(\)/);

  const filterSrc = readFileSync(
    path.join(root, "src/components/FilterControls.tsx"),
    "utf8"
  );
  assert.match(filterSrc, /htmlFor=\{ids\.category\}/);
  assert.match(filterSrc, /htmlFor=\{ids\.lifecycle\}/);
  assert.match(filterSrc, /peer-focus-visible:ring-2/);

  const checklistModalSrc = readFileSync(
    path.join(root, "src/components/ChecklistModal.tsx"),
    "utf8"
  );
  assert.match(checklistModalSrc, /isProfileSnapshotOutdated/);
  assert.match(checklistModalSrc, /Company profile changed since this analysis was generated/);
  assert.match(checklistModalSrc, /type="checkbox"[\s\S]*className="sr-only peer"/);

  const detailRouteSrc = readFileSync(
    path.join(root, "src/app/tenders/[id]/page.tsx"),
    "utf8"
  );
  const analysisRouteSrc = readFileSync(
    path.join(root, "src/app/tenders/[id]/analysis/page.tsx"),
    "utf8"
  );
  assert.match(detailRouteSrc, /notFound\(\)/);
  assert.match(analysisRouteSrc, /notFound\(\)/);
  assert.equal(
    existsSync(path.join(root, "src/app/tenders/[id]/not-found.tsx")),
    true
  );
});
