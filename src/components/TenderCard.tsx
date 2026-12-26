"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Tender, MatchAnalysis } from "@/types";
import { MatchBadge } from "@/components/MatchBadge";
import { TenderLifecycleBadge } from "@/components/TenderLifecycleBadge";
import { toggleSavedTender, useSavedTenderIds, useProfile } from "@/lib/storage";
import { evaluateEligibility } from "@/lib/matcher";
import { getTenderLifecycleInfo, useCurrentDateIso } from "@/lib/tenderLifecycle";
import { MatchBreakdownModal } from "@/components/MatchBreakdownModal";
import {
  Building2,
  Calendar,
  ArrowUpRight,
  Bookmark,
  HelpCircle,
} from "lucide-react";

interface TenderCardProps {
  tender: Tender;
  matchScore?: number;
  matchStatus?: "Strong Match" | "Potential Match" | "Needs Review" | "Low Match";
  matchAnalysis?: MatchAnalysis;
}

export function TenderCard({
  tender,
  matchScore,
  matchStatus,
  matchAnalysis: propAnalysis,
}: TenderCardProps) {
  const profile = useProfile();
  const savedIds = useSavedTenderIds();
  const currentDateIso = useCurrentDateIso();
  const isSaved = savedIds.includes(tender.id);
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);

  const handleToggleSave = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleSavedTender(tender.id);
  };

  const handleOpenBreakdown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowBreakdownModal(true);
  };

  // Get full analysis for modal & card
  const analysis = propAnalysis ?? evaluateEligibility(tender, profile);
  const currentScore = matchScore ?? analysis.score;
  const currentStatus = matchStatus ?? analysis.status;

  const lifecycle = currentDateIso
    ? getTenderLifecycleInfo(tender, currentDateIso)
    : null;
  const isClosingSoon = lifecycle?.status === "Closing Soon";
  const isPastDeadline = lifecycle?.isPastDeadline ?? false;

  return (
    <>
      <div
        className={`group bg-white rounded-xl border shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden ${
          isPastDeadline
            ? "border-slate-200/80 hover:border-slate-300"
            : "border-slate-200/90 hover:border-blue-300"
        }`}
      >
        {/* Card Header & Badges */}
        <div className="p-5 pb-3">
          <div className="flex items-start justify-between gap-3 mb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                {tender.category}
              </span>
              <TenderLifecycleBadge
                tender={tender}
                currentDateIso={currentDateIso}
                size="sm"
              />
              <span className="text-[11px] text-slate-400 font-mono">
                Ref: {tender.tenderNumber.split("/").slice(-1)[0]}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSave}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isSaved
                    ? "bg-blue-50 border-blue-200 text-blue-600"
                    : "bg-white border-slate-200 text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                }`}
                title={isSaved ? "Remove from saved tenders" : "Save tender"}
                aria-label={isSaved ? "Remove from saved tenders" : "Save tender"}
                aria-pressed={isSaved}
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? "fill-blue-600 text-blue-600" : ""}`}
                />
              </button>
            </div>
          </div>

          {/* Title */}
          <Link href={`/tenders/${tender.id}`} className="block group-hover:text-blue-600">
            <h3 className="text-base font-semibold text-slate-900 leading-snug line-clamp-2 transition-colors mb-2">
              {tender.title}
            </h3>
          </Link>

          {/* Organization */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600 mb-3 font-medium">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{tender.organization}</span>
          </div>

          {/* Short Description */}
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
            {tender.description}
          </p>

          {/* Quick Requirement Badges */}
          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-medium block">
                Estimated Value
              </span>
              <div className="flex items-center gap-1 text-slate-900 font-bold text-sm">
                <span>{tender.estimatedValueFormatted}</span>
              </div>
            </div>

            <div>
              <span className="text-[10px] text-slate-400 uppercase font-medium block">
                {isPastDeadline ? "Closed Date" : "Submission Due"}
              </span>
              <div className="flex items-center gap-1 font-semibold text-slate-700 text-xs">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span
                  className={
                    isClosingSoon
                      ? "text-amber-700 font-bold"
                      : isPastDeadline
                      ? "text-slate-500"
                      : ""
                  }
                >
                  {tender.closingDate}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card Footer: Match Score + "Why?" button + Action */}
        <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-900 text-white">
                {currentScore} Match Score
              </span>
              <MatchBadge status={currentStatus} size="sm" />
            </div>

            <button
              type="button"
              onClick={handleOpenBreakdown}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              title="View why this tender matches your profile"
            >
              <HelpCircle className="w-3 h-3" />
              <span>Why?</span>
            </button>
          </div>

          <Link
            href={`/tenders/${tender.id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span>View Tender</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Match Breakdown Modal */}
      <MatchBreakdownModal
        tender={tender}
        matchAnalysis={analysis}
        isOpen={showBreakdownModal}
        onClose={() => setShowBreakdownModal(false)}
      />
    </>
  );
}
