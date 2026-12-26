import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  classifyMatchScore,
  evaluateAllTenders,
  evaluateEligibility,
  filterAndSortTenders,
  matchesScoreRange,
} from "@/lib/matcher";
import {
  clearStoredProfile,
  getSavedTenderIds,
  getStoredProfile,
  saveStoredProfile,
  toggleSavedTender,
} from "@/lib/storage";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";
import { CompanyProfile, MatchStatus } from "@/types";

const CONSTRUCTION_PROFILE: CompanyProfile = {
  companyName: "Apex Infra Builders Pvt Ltd",
  industry: "Construction",
  businessLocation: "New Delhi, Delhi NCR",
  annualTurnover: "₹15 Crore - ₹50 Crore",
  yearsInBusiness: "More than 10 years",
  employeeCount: "201 - 500 employees",
  servicesOffered:
    "Civil construction, RCC framed structures, institutional buildings, green building works",
  operatingStates: ["Delhi NCR", "Maharashtra"],
  certifications: ["CPWD Class 1 (Composite) Enlistment", "ISO 14001", "GST Registered"],
  companyDescription: "Institutional civil infrastructure and public building contractor.",
};

test("Canonical score classification and range boundary values", () => {
  assert.equal(classifyMatchScore(100), "Strong Match");
  assert.equal(classifyMatchScore(80), "Strong Match");
  assert.equal(classifyMatchScore(79), "Potential Match");
  assert.equal(classifyMatchScore(60), "Potential Match");
  assert.equal(classifyMatchScore(59), "Needs Review");
  assert.equal(classifyMatchScore(50), "Needs Review");
  assert.equal(classifyMatchScore(49), "Low Match");
  assert.equal(classifyMatchScore(0), "Low Match");

  // Filter range thresholds align strictly with canonical status classifications
  assert.equal(matchesScoreRange(100, "80_100"), true);
  assert.equal(matchesScoreRange(80, "80_100"), true);
  assert.equal(matchesScoreRange(79, "80_100"), false);

  assert.equal(matchesScoreRange(79, "60_79"), true);
  assert.equal(matchesScoreRange(60, "60_79"), true);
  assert.equal(matchesScoreRange(80, "60_79"), false);
  assert.equal(matchesScoreRange(59, "60_79"), false);

  assert.equal(matchesScoreRange(59, "50_59"), true);
  assert.equal(matchesScoreRange(50, "50_59"), true);
  assert.equal(matchesScoreRange(60, "50_59"), false);
  assert.equal(matchesScoreRange(49, "50_59"), false);

  assert.equal(matchesScoreRange(49, "below_50"), true);
  assert.equal(matchesScoreRange(0, "below_50"), true);
  assert.equal(matchesScoreRange(50, "below_50"), false);

  assert.equal(matchesScoreRange(42, "all"), true);
});

test("Identical scores and statuses across all 12 mock tenders for multiple profiles", () => {
  const profiles: Array<CompanyProfile | null> = [
    null,
    DEFAULT_COMPANY_PROFILE,
    CONSTRUCTION_PROFILE,
  ];

  for (const profile of profiles) {
    const evaluatedList = evaluateAllTenders(MOCK_TENDERS, profile);
    assert.equal(evaluatedList.length, 12);

    for (let i = 0; i < MOCK_TENDERS.length; i++) {
      const tender = MOCK_TENDERS[i];
      const detailAnalysis = evaluateEligibility(tender, profile);
      const listItem = evaluatedList[i];

      // Dashboard, Directory, Card, and Detail produce exact same score and status
      assert.equal(listItem.score, detailAnalysis.score);
      assert.equal(listItem.status, detailAnalysis.status);
      assert.equal(listItem.status, classifyMatchScore(listItem.score));

      // Criteria breakdown always sums exactly to total score
      const criteriaSum = detailAnalysis.criteria.reduce((sum, c) => sum + c.score, 0);
      assert.equal(detailAnalysis.score, criteriaSum);
    }
  }
});

test("Missing and incomplete profiles never leak stale hardcoded percentages or throw", () => {
  assert.equal(MOCK_TENDERS.length, 12);

  // Missing profile (null): neutral 50/100 baseline across all 12 tenders, NOT tender.matchPercentage (94, 88, 45...)
  for (const tender of MOCK_TENDERS) {
    const res = evaluateEligibility(tender, null);
    assert.equal(res.score, 50);
    assert.equal(res.status, "Needs Review");
    assert.equal(res.worthReviewing, false);
    assert.notEqual(res.score, tender.matchPercentage);
  }

  // Incomplete profile with missing optional/array fields must not crash or invent employee capacity
  const incompleteProfile = {
    companyName: "Partial Startup",
  } as unknown as CompanyProfile;

  for (const tender of MOCK_TENDERS) {
    const res = evaluateEligibility(tender, incompleteProfile);
    assert.ok(res.score >= 0 && res.score <= 100);
    assert.equal(res.status, classifyMatchScore(res.score));
    const empCriterion = res.criteria.find((c) => c.id === "employees");
    assert.equal(empCriterion?.status, "not_available");
    assert.equal(empCriterion?.score, 0);
  }
});

test("Dynamic filtering and sorting use calculated scores rather than static tender values", () => {
  // With Construction profile, tender-004 (Construction) must score much higher than tender-001 (IT & Software)
  // even though tender-001 has static matchPercentage=94 and tender-004 has static matchPercentage=65.
  const evaluated = evaluateAllTenders(MOCK_TENDERS, CONSTRUCTION_PROFILE);

  const bestSorted = filterAndSortTenders(evaluated, { sortBy: "best_match" });
  for (let i = 1; i < bestSorted.length; i++) {
    assert.ok(bestSorted[i - 1].score >= bestSorted[i].score);
  }

  const itTender = evaluated.find((e) => e.tender.id === "tender-001");
  const civilTender = evaluated.find((e) => e.tender.id === "tender-004");
  assert.ok(itTender && civilTender);
  assert.ok(civilTender.score > itTender.score);
  assert.equal(bestSorted[0].tender.id, "tender-004");

  // Status filter must match dynamic status, not static mock status
  const strongOnly = filterAndSortTenders(evaluated, {
    matchStatus: "Strong Match",
  });
  assert.ok(strongOnly.every((item) => item.status === "Strong Match"));
  assert.equal(
    strongOnly.some((item) => item.tender.id === "tender-001"),
    false
  );

  // Score range filter 80_100 must align strictly with >= 80
  const range80 = filterAndSortTenders(evaluated, { scoreRange: "80_100" });
  assert.ok(range80.every((item) => item.score >= 80));

  // Combined search + worthReviewingOnly + closing_soon sort
  const combined = filterAndSortTenders(evaluated, {
    searchQuery: "CPWD",
    worthReviewingOnly: true,
    sortBy: "closing_soon",
  });
  assert.equal(combined.length, 1);
  assert.equal(combined[0].tender.id, "tender-004");

  // Value sorting
  const highestValue = filterAndSortTenders(evaluated, { sortBy: "highest_value" });
  const lowestValue = filterAndSortTenders(evaluated, { sortBy: "lowest_value" });
  assert.ok(
    highestValue[0].tender.estimatedValue >=
      highestValue[highestValue.length - 1].tender.estimatedValue
  );
  assert.ok(
    lowestValue[0].tender.estimatedValue <=
      lowestValue[lowestValue.length - 1].tender.estimatedValue
  );
});

test("Profile changes update matching results immediately while preserving saved tenders", () => {
  const store = new Map<string, string>();
  const dispatchedEvents: string[] = [];

  const mockWindow = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: (ev: { type: string }) => {
      dispatchedEvents.push(ev.type);
      return true;
    },
  };

  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevStorage = (globalThis as Record<string, unknown>).localStorage;
  const prevEvent = (globalThis as Record<string, unknown>).Event;

  (globalThis as Record<string, unknown>).window = mockWindow;
  (globalThis as Record<string, unknown>).localStorage = mockLocalStorage;
  (globalThis as Record<string, unknown>).Event = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };

  try {
    // Save tenders first
    toggleSavedTender("tender-001");
    toggleSavedTender("tender-004");
    assert.deepEqual(getSavedTenderIds(), ["tender-001", "tender-004"]);

    // Save IT profile -> tender-001 Strong Match, tender-004 lower
    saveStoredProfile(DEFAULT_COMPANY_PROFILE);
    const itStored = getStoredProfile();
    assert.equal(itStored?.companyName, DEFAULT_COMPANY_PROFILE.companyName);

    const itScore001 = evaluateEligibility(MOCK_TENDERS[0], itStored).score;
    const itScore004 = evaluateEligibility(MOCK_TENDERS[3], itStored).score;
    assert.ok(itScore001 > itScore004);

    // Update to Construction profile -> scores reflect latest profile & saved tenders remain intact
    saveStoredProfile(CONSTRUCTION_PROFILE);
    const civilStored = getStoredProfile();
    assert.equal(civilStored?.companyName, CONSTRUCTION_PROFILE.companyName);

    const civilScore001 = evaluateEligibility(MOCK_TENDERS[0], civilStored).score;
    const civilScore004 = evaluateEligibility(MOCK_TENDERS[3], civilStored).score;
    assert.ok(civilScore004 > civilScore001);
    assert.notEqual(civilScore001, itScore001);
    assert.deepEqual(getSavedTenderIds(), ["tender-001", "tender-004"]);
    assert.ok(dispatchedEvents.includes("tendermatch_profile_updated"));

    // Clear profile -> reverts cleanly to null without removing saved tenders
    clearStoredProfile();
    assert.equal(getStoredProfile(), null);
    assert.deepEqual(getSavedTenderIds(), ["tender-001", "tender-004"]);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevStorage;
    (globalThis as Record<string, unknown>).Event = prevEvent;
  }
});

test("MatchBadge supports all four canonical MatchStatus classifications including Needs Review", () => {
  const projectRoot = path.resolve(process.cwd());
  const badgeSource = readFileSync(
    path.join(projectRoot, "src/components/MatchBadge.tsx"),
    "utf8"
  );
  const statuses: MatchStatus[] = [
    "Strong Match",
    "Potential Match",
    "Needs Review",
    "Low Match",
  ];

  for (const s of statuses) {
    assert.match(badgeSource, new RegExp(`case "${s}":`));
  }
});
