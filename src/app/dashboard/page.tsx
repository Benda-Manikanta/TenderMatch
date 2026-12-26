"use client";

import React, { useState, useMemo } from "react";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";
import { useProfile, saveStoredProfile } from "@/lib/storage";
import {
  calculateProfileCompleteness,
  evaluateAllTenders,
  filterAndSortTenders,
  getAvailableTenderCategories,
  getAvailableTenderLocations,
} from "@/lib/matcher";
import { getTenderLifecycleInfo, useCurrentDateIso } from "@/lib/tenderLifecycle";
import { DashboardHeader } from "@/components/DashboardHeader";
import { SearchBar } from "@/components/SearchBar";
import { FilterControls } from "@/components/FilterControls";
import { TenderCard } from "@/components/TenderCard";
import { Archive, SearchX } from "lucide-react";

const AVAILABLE_CATEGORIES = getAvailableTenderCategories(MOCK_TENDERS);
const AVAILABLE_LOCATIONS = getAvailableTenderLocations(MOCK_TENDERS);

export default function DashboardPage() {
  const profile = useProfile();
  const currentDateIso = useCurrentDateIso();

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [matchStatus, setMatchStatus] = useState("");
  const [lifecycleStatus, setLifecycleStatus] = useState("all");
  const [scoreRange, setScoreRange] = useState("all");
  const [worthReviewingOnly, setWorthReviewingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<
    "best_match" | "closing_soon" | "highest_value" | "lowest_value"
  >("best_match");

  const handleLoadSampleProfile = () => {
    saveStoredProfile(DEFAULT_COMPANY_PROFILE);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setCategory("");
    setLocation("");
    setMatchStatus("");
    setLifecycleStatus("all");
    setScoreRange("all");
    setWorthReviewingOnly(false);
    setSortBy("best_match");
  };

  const hasActiveFilters = Boolean(
    searchQuery ||
      category ||
      location ||
      matchStatus ||
      lifecycleStatus !== "all" ||
      scoreRange !== "all" ||
      worthReviewingOnly ||
      sortBy !== "best_match"
  );

  // Profile Completeness
  const completeness = useMemo(() => {
    return calculateProfileCompleteness(profile);
  }, [profile]);

  // Calculate dynamic analysis for each tender against active profile
  const tendersWithAnalysis = useMemo(() => {
    return evaluateAllTenders(MOCK_TENDERS, profile);
  }, [profile]);

  // Filter & Sort using canonical matching helper
  const filteredTenders = useMemo(() => {
    return filterAndSortTenders(tendersWithAnalysis, {
      searchQuery,
      category,
      location,
      matchStatus,
      lifecycleStatus,
      scoreRange,
      worthReviewingOnly,
      sortBy,
      referenceDate: currentDateIso ?? undefined,
    });
  }, [
    tendersWithAnalysis,
    searchQuery,
    category,
    location,
    matchStatus,
    lifecycleStatus,
    scoreRange,
    worthReviewingOnly,
    sortBy,
    currentDateIso,
  ]);

  const activeCatalogCount = useMemo(() => {
    if (!currentDateIso) return MOCK_TENDERS.length;
    return MOCK_TENDERS.filter(
      (t) => getTenderLifecycleInfo(t, currentDateIso).isActiveOpportunity
    ).length;
  }, [currentDateIso]);

  // Aggregate stats across all catalog tenders based on current profile
  const strongMatchesCount = useMemo(
    () => tendersWithAnalysis.filter((t) => t.status === "Strong Match").length,
    [tendersWithAnalysis]
  );
  const potentialMatchesCount = useMemo(
    () => tendersWithAnalysis.filter((t) => t.status === "Potential Match").length,
    [tendersWithAnalysis]
  );
  const needsReviewCount = useMemo(
    () => tendersWithAnalysis.filter((t) => t.status === "Needs Review").length,
    [tendersWithAnalysis]
  );
  const lowMatchesCount = useMemo(
    () => tendersWithAnalysis.filter((t) => t.status === "Low Match").length,
    [tendersWithAnalysis]
  );

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Dashboard Header with 5 Metrics & Profile Completeness */}
        <DashboardHeader
          profile={profile}
          totalTenders={MOCK_TENDERS.length}
          strongMatchesCount={strongMatchesCount}
          potentialMatchesCount={potentialMatchesCount}
          needsReviewCount={needsReviewCount}
          lowMatchesCount={lowMatchesCount}
          completeness={completeness}
          onLoadSampleProfile={handleLoadSampleProfile}
        />

        {/* Historical Demo Deadline Banner when catalog contains closed/expired records */}
        {currentDateIso !== null && activeCatalogCount < MOCK_TENDERS.length && (
          <div
            role="note"
            className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950"
          >
            <Archive className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Historical Demo Catalog Notice ({activeCatalogCount} Active /{" "}
                {MOCK_TENDERS.length - activeCatalogCount} Closed or Expired)
              </p>
              <p className="text-amber-900 mt-0.5 leading-relaxed">
                Sample procurement notices whose submission closing dates have passed are explicitly labeled <strong>Closed</strong> or <strong>Expired</strong> so they are never mistaken for currently open government tenders. You can inspect them or upload tender PDFs for qualification testing.
              </p>
            </div>
          </div>
        )}

        {/* Search & Filter Controls */}
        <div className="space-y-3">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search opportunities by keyword, authority (e.g. NHAI, RailTel, NIC), or scope..."
          />

          <FilterControls
            category={category}
            onCategoryChange={setCategory}
            location={location}
            onLocationChange={setLocation}
            matchStatus={matchStatus}
            onMatchStatusChange={setMatchStatus}
            lifecycleStatus={lifecycleStatus}
            onLifecycleStatusChange={setLifecycleStatus}
            scoreRange={scoreRange}
            onScoreRangeChange={setScoreRange}
            worthReviewingOnly={worthReviewingOnly}
            onWorthReviewingOnlyChange={setWorthReviewingOnly}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            onReset={handleResetFilters}
            hasActiveFilters={hasActiveFilters}
            availableCategories={AVAILABLE_CATEGORIES}
            availableLocations={AVAILABLE_LOCATIONS}
          />
        </div>

        {/* Results Counter & Indicator */}
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>
            Showing <strong className="text-slate-800">{filteredTenders.length}</strong> of{" "}
            {MOCK_TENDERS.length} tenders
            {hasActiveFilters && " (Filtered)"}
          </span>
          <div className="flex items-center gap-3">
            {worthReviewingOnly && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                Filtered: Worth Reviewing (≥75)
              </span>
            )}
            <span className="font-mono text-[11px]">
              Sorted by: {sortBy.replace("_", " ").toUpperCase()}
            </span>
          </div>
        </div>

        {/* Tenders Grid */}
        {filteredTenders.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTenders.map(({ tender, analysis, score, status }) => (
              <TenderCard
                key={tender.id}
                tender={tender}
                matchScore={score}
                matchStatus={status}
                matchAnalysis={analysis}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <SearchX className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                No tenders match your current filter criteria
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Try widening your deadline status, score range, or clearing category filters.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
