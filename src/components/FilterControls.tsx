"use client";

import React, { useId } from "react";
import { RotateCcw, CheckSquare } from "lucide-react";
import { MOCK_TENDERS } from "@/data/mockTenders";
import {
  getAvailableTenderCategories,
  getAvailableTenderLocations,
} from "@/lib/matcher";

interface FilterControlsProps {
  category: string;
  onCategoryChange: (cat: string) => void;
  location: string;
  onLocationChange: (loc: string) => void;
  matchStatus: string;
  onMatchStatusChange: (status: string) => void;
  lifecycleStatus?: string;
  onLifecycleStatusChange?: (status: string) => void;
  scoreRange: string;
  onScoreRangeChange: (range: string) => void;
  worthReviewingOnly: boolean;
  onWorthReviewingOnlyChange: (val: boolean) => void;
  sortBy: "best_match" | "closing_soon" | "highest_value" | "lowest_value";
  onSortByChange: (sort: "best_match" | "closing_soon" | "highest_value" | "lowest_value") => void;
  onReset: () => void;
  hasActiveFilters: boolean;
  availableCategories?: string[];
  availableLocations?: string[];
}

const DEFAULT_CATEGORIES = getAvailableTenderCategories(MOCK_TENDERS);
const DEFAULT_LOCATIONS = getAvailableTenderLocations(MOCK_TENDERS);

const MATCH_STATUSES = [
  "All Match Levels",
  "Strong Match",
  "Potential Match",
  "Needs Review",
  "Low Match",
];

const LIFECYCLE_STATUSES = [
  { label: "All Deadlines", value: "all" },
  { label: "Active Only (Open / Closing Soon)", value: "active" },
  { label: "Open", value: "Open" },
  { label: "Closing Soon (≤14 days)", value: "Closing Soon" },
  { label: "Closed", value: "Closed" },
  { label: "Expired", value: "Expired" },
  { label: "Upcoming", value: "Upcoming" },
];

const SCORE_RANGES = [
  { label: "All Match Scores", value: "all" },
  { label: "80–100 Strong Match", value: "80_100" },
  { label: "60–79 Potential Match", value: "60_79" },
  { label: "50–59 Needs Review", value: "50_59" },
  { label: "Below 50 Low Match", value: "below_50" },
];

export function FilterControls({
  category,
  onCategoryChange,
  location,
  onLocationChange,
  matchStatus,
  onMatchStatusChange,
  lifecycleStatus = "all",
  onLifecycleStatusChange,
  scoreRange,
  onScoreRangeChange,
  worthReviewingOnly,
  onWorthReviewingOnlyChange,
  sortBy,
  onSortByChange,
  onReset,
  hasActiveFilters,
  availableCategories = DEFAULT_CATEGORIES,
  availableLocations = DEFAULT_LOCATIONS,
}: FilterControlsProps) {
  const baseId = useId();
  const ids = {
    category: `${baseId}-category`,
    location: `${baseId}-location`,
    lifecycle: `${baseId}-lifecycle`,
    scoreRange: `${baseId}-score-range`,
    matchStatus: `${baseId}-match-status`,
    worthReviewing: `${baseId}-worth-reviewing`,
    sortBy: `${baseId}-sort-by`,
  };

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
      {/* Top Filter Selectors Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Category Dropdown */}
        <div>
          <label
            htmlFor={ids.category}
            className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            Category / Domain
          </label>
          <select
            id={ids.category}
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            <option value="">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Location Dropdown */}
        <div>
          <label
            htmlFor={ids.location}
            className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            Location / Region
          </label>
          <select
            id={ids.location}
            value={location}
            onChange={(e) => onLocationChange(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            <option value="">All Locations</option>
            {availableLocations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        {/* Deadline Lifecycle Filter */}
        <div>
          <label
            htmlFor={ids.lifecycle}
            className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            Tender Status
          </label>
          <select
            id={ids.lifecycle}
            value={lifecycleStatus}
            onChange={(e) => onLifecycleStatusChange?.(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            {LIFECYCLE_STATUSES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Match Score Range Filter */}
        <div>
          <label
            htmlFor={ids.scoreRange}
            className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            Match Score Range
          </label>
          <select
            id={ids.scoreRange}
            value={scoreRange}
            onChange={(e) => onScoreRangeChange(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            {SCORE_RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Match Status Dropdown */}
        <div>
          <label
            htmlFor={ids.matchStatus}
            className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
          >
            Match Status Tier
          </label>
          <select
            id={ids.matchStatus}
            value={matchStatus}
            onChange={(e) => onMatchStatusChange(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            {MATCH_STATUSES.map((m) => (
              <option key={m} value={m === "All Match Levels" ? "" : m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bottom Bar: Worth Reviewing Toggle + Sort + Reset */}
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Toggle: Show only tenders worth reviewing */}
        <label
          htmlFor={ids.worthReviewing}
          className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors"
        >
          <input
            id={ids.worthReviewing}
            type="checkbox"
            checked={worthReviewingOnly}
            onChange={(e) => onWorthReviewingOnlyChange(e.target.checked)}
            className="sr-only peer"
          />
          <span
            aria-hidden="true"
            className={`w-4 h-4 rounded flex items-center justify-center border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 ${
              worthReviewingOnly
                ? "bg-blue-600 border-blue-600 text-white"
                : "border-slate-300 bg-white"
            }`}
          >
            {worthReviewingOnly && <CheckSquare className="w-3.5 h-3.5" />}
          </span>
          <span className="flex items-center gap-1.5">
            <span>Show only tenders worth reviewing</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 font-bold border border-blue-200">
              Score ≥ 75
            </span>
          </span>
        </label>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor={ids.sortBy}
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider"
            >
              Sort:
            </label>
            <select
              id={ids.sortBy}
              value={sortBy}
              onChange={(e) =>
                onSortByChange(
                  e.target.value as "best_match" | "closing_soon" | "highest_value" | "lowest_value"
                )
              }
              className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors cursor-pointer"
            >
              <option value="best_match">Best Match Score</option>
              <option value="closing_soon">Closing Soonest</option>
              <option value="highest_value">Highest Value (₹)</option>
              <option value="lowest_value">Lowest Value (₹)</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              title="Reset all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
