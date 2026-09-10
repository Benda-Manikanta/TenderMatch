"use client";

import React from "react";
import { RotateCcw, CheckSquare } from "lucide-react";

interface FilterControlsProps {
  category: string;
  onCategoryChange: (cat: string) => void;
  location: string;
  onLocationChange: (loc: string) => void;
  matchStatus: string;
  onMatchStatusChange: (status: string) => void;
  scoreRange: string;
  onScoreRangeChange: (range: string) => void;
  worthReviewingOnly: boolean;
  onWorthReviewingOnlyChange: (val: boolean) => void;
  sortBy: "best_match" | "closing_soon" | "highest_value" | "lowest_value";
  onSortByChange: (sort: "best_match" | "closing_soon" | "highest_value" | "lowest_value") => void;
  onReset: () => void;
  hasActiveFilters: boolean;
}

const CATEGORIES = [
  "All Categories",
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
];

const LOCATIONS = [
  "All Locations",
  "Pan-India",
  "New Delhi",
  "Maharashtra",
  "Karnataka",
  "Delhi NCR",
  "Gujarat",
  "Haryana",
];

const MATCH_STATUSES = [
  "All Match Levels",
  "Strong Match",
  "Potential Match",
  "Needs Review",
  "Low Match",
];

const SCORE_RANGES = [
  { label: "All Match Scores", value: "all" },
  { label: "90+ Excellent Match", value: "90_plus" },
  { label: "75–89 Strong Match", value: "75_89" },
  { label: "50–74 Potential Match", value: "50_74" },
  { label: "Below 50 Low Match", value: "below_50" },
];

export function FilterControls({
  category,
  onCategoryChange,
  location,
  onLocationChange,
  matchStatus,
  onMatchStatusChange,
  scoreRange,
  onScoreRangeChange,
  worthReviewingOnly,
  onWorthReviewingOnlyChange,
  sortBy,
  onSortByChange,
  onReset,
  hasActiveFilters,
}: FilterControlsProps) {
  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
      {/* Top Filter Selectors Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Category Dropdown */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Category / Domain
          </label>
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c === "All Categories" ? "" : c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Location Dropdown */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Location / State
          </label>
          <select
            value={location}
            onChange={(e) => onLocationChange(e.target.value)}
            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors cursor-pointer"
          >
            {LOCATIONS.map((l) => (
              <option key={l} value={l === "All Locations" ? "" : l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        {/* Match Score Range Filter */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Match Score Range
          </label>
          <select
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
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Match Status Tier
          </label>
          <select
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
        <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors">
          <input
            type="checkbox"
            checked={worthReviewingOnly}
            onChange={(e) => onWorthReviewingOnlyChange(e.target.checked)}
            className="sr-only"
          />
          <div
            className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
              worthReviewingOnly
                ? "bg-blue-600 border-blue-600 text-white"
                : "border-slate-300 bg-white"
            }`}
          >
            {worthReviewingOnly && <CheckSquare className="w-3.5 h-3.5" />}
          </div>
          <span className="flex items-center gap-1.5">
            <span>Show only tenders worth reviewing</span>
            <span className="px-1.5 py-0.2 rounded text-[10px] bg-blue-50 text-blue-700 font-bold border border-blue-200">
              Score ≥ 75
            </span>
          </span>
        </label>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Sort:
            </span>
            <select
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
              onClick={onReset}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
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
