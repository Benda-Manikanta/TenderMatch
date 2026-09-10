
"use client";

import React, { useState, useMemo } from "react";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { SearchBar } from "@/components/SearchBar";
import { FilterControls } from "@/components/FilterControls";
import { TenderCard } from "@/components/TenderCard";
import { Files, SearchX } from "lucide-react";

export default function TendersCatalogPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [matchStatus, setMatchStatus] = useState("");
  const [scoreRange, setScoreRange] = useState("all");
  const [worthReviewingOnly, setWorthReviewingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"best_match" | "closing_soon" | "highest_value" | "lowest_value">("closing_soon");

  const handleResetFilters = () => {
    setSearchQuery("");
    setCategory("");
    setLocation("");
    setMatchStatus("");
    setScoreRange("all");
    setWorthReviewingOnly(false);
    setSortBy("closing_soon");
  };

  const hasActiveFilters = Boolean(
    searchQuery ||
    category ||
    location ||
    matchStatus ||
    scoreRange !== "all" ||
    worthReviewingOnly ||
    sortBy !== "closing_soon"
  );

  const filteredTenders = useMemo(() => {
    return MOCK_TENDERS.filter((tender) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = tender.title.toLowerCase().includes(q);
        const matchOrg = tender.organization.toLowerCase().includes(q);
        const matchDesc = tender.description.toLowerCase().includes(q);
        const matchRef = tender.tenderNumber.toLowerCase().includes(q);
        if (!matchTitle && !matchOrg && !matchDesc && !matchRef) return false;
      }

      // Category
      if (category && tender.category !== category) {
        return false;
      }

      // Location
      if (location) {
        const tenderLoc = tender.location.toLowerCase();
        const filterLoc = location.toLowerCase();
        if (!tenderLoc.includes(filterLoc) && !filterLoc.includes(tenderLoc)) {
          return false;
        }
      }

      // Match Status
      if (matchStatus && tender.matchStatus !== matchStatus) {
        return false;
      }

      // Score range
      if (scoreRange === "90_plus" && tender.matchPercentage < 90) return false;
      if (scoreRange === "75_89" && (tender.matchPercentage < 75 || tender.matchPercentage > 89)) return false;
      if (scoreRange === "50_74" && (tender.matchPercentage < 50 || tender.matchPercentage > 74)) return false;
      if (scoreRange === "below_50" && tender.matchPercentage >= 50) return false;

      // Worth reviewing
      if (worthReviewingOnly && tender.matchPercentage < 75) return false;

      return true;
    }).sort((a, b) => {
      if (sortBy === "best_match") {
        return b.matchPercentage - a.matchPercentage;
      }
      if (sortBy === "closing_soon") {
        return new Date(a.closingDate).getTime() - new Date(b.closingDate).getTime();
      }
      if (sortBy === "highest_value") {
        return b.estimatedValue - a.estimatedValue;
      }
      if (sortBy === "lowest_value") {
        return a.estimatedValue - b.estimatedValue;
      }
      return 0;
    });
  }, [searchQuery, category, location, matchStatus, scoreRange, worthReviewingOnly, sortBy]);

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/80 text-slate-800 text-xs font-semibold">
            <Files className="w-3.5 h-3.5" />
            <span>Public Procurement Directory</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Government & PSU Tenders Directory
          </h1>
          <p className="text-slate-600 text-sm max-w-2xl">
            Browse all public-sector procurement notices, central ministry RFPs, and PSU tenders across India.
          </p>
        </div>

        {/* Search & Filters */}
        <div className="space-y-3">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search all tenders across India by title, tender ID, department or keyword..."
          />

          <FilterControls
            category={category}
            onCategoryChange={setCategory}
            location={location}
            onLocationChange={setLocation}
            matchStatus={matchStatus}
            onMatchStatusChange={setMatchStatus}
            scoreRange={scoreRange}
            onScoreRangeChange={setScoreRange}
            worthReviewingOnly={worthReviewingOnly}
            onWorthReviewingOnlyChange={setWorthReviewingOnly}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            onReset={handleResetFilters}
            hasActiveFilters={hasActiveFilters}
          />
        </div>

        {/* Counter */}
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>
            Displaying <strong className="text-slate-800">{filteredTenders.length}</strong> public notices
          </span>
        </div>

        {/* Grid */}
        {filteredTenders.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTenders.map((tender) => (
              <TenderCard key={tender.id} tender={tender} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <SearchX className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                No tenders found matching your filters
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Try removing or broadening your filter criteria.
              </p>
            </div>
            <button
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
