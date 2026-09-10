"use client";

import React from "react";
import { MatchAnalysis, Tender } from "@/types";
import { MatchBadge } from "@/components/MatchBadge";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Building2,
  Sliders,
  Info,
} from "lucide-react";

interface MatchBreakdownModalProps {
  tender: Tender;
  matchAnalysis: MatchAnalysis;
  isOpen: boolean;
  onClose: () => void;
}

export function MatchBreakdownModal({
  tender,
  matchAnalysis,
  isOpen,
  onClose,
}: MatchBreakdownModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                Profile Match Breakdown
              </h3>
              <p className="text-xs text-slate-400">
                Transparent 100-Point Criteria Evaluation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Tender Quick Summary */}
          <div className="border-b border-slate-100 pb-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Tender Opportunity
            </span>
            <h4 className="text-base font-bold text-slate-900 mt-0.5 leading-snug">
              {tender.title}
            </h4>
            <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{tender.organization}</span>
              <span>•</span>
              <span className="font-mono">{tender.tenderNumber}</span>
            </div>
          </div>

          {/* Match Score Display */}
          <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 p-4 sm:p-5 rounded-xl border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                Profile Match Score
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                  {matchAnalysis.score}
                </span>
                <span className="text-slate-500 text-sm font-semibold">/ 100</span>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5">
              <MatchBadge
                status={matchAnalysis.status}
                percentage={matchAnalysis.score}
                showScore={false}
                size="lg"
              />
              <span className="text-[11px] text-slate-500">
                {matchAnalysis.worthReviewing
                  ? "✓ Recommended for bid evaluation"
                  : "Review qualification gaps below"}
              </span>
            </div>
          </div>

          {/* 1. WHY THIS MATCHES */}
          {matchAnalysis.whyMatches.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Why This Matches</span>
              </h4>
              <div className="space-y-1.5">
                {matchAnalysis.whyMatches.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200/80 text-xs text-emerald-950 font-medium flex items-start gap-2"
                  >
                    <span className="text-emerald-600 font-bold shrink-0">✓</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. NEEDS REVIEW */}
          {matchAnalysis.needsReview.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Needs Review</span>
              </h4>
              <div className="space-y-1.5">
                {matchAnalysis.needsReview.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 font-medium flex items-start gap-2"
                  >
                    <span className="text-amber-600 font-bold shrink-0">⚠</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. NOT MATCHED */}
          {matchAnalysis.notMatched.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                <XCircle className="w-4 h-4 text-rose-600" />
                <span>Not Matched</span>
              </h4>
              <div className="space-y-1.5">
                {matchAnalysis.notMatched.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-200/80 text-xs text-rose-950 font-medium flex items-start gap-2"
                  >
                    <span className="text-rose-600 font-bold shrink-0">✕</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Detailed Criteria Points Table */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Score Breakdown by Criterion
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 text-xs">
              {matchAnalysis.criteria.map((c) => {
                let statusBadge = (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                    Matched
                  </span>
                );
                if (c.status === "review") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                      Review
                    </span>
                  );
                } else if (c.status === "not_matched") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">
                      Unmet
                    </span>
                  );
                } else if (c.status === "not_available") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                      Missing Info
                    </span>
                  );
                }

                return (
                  <div key={c.id} className="p-3 bg-white hover:bg-slate-50/70 transition-colors">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{c.name}</span>
                        {statusBadge}
                      </div>
                      <div className="font-mono font-bold text-slate-800 text-xs shrink-0">
                        {c.score} <span className="text-slate-400 font-normal">/ {c.maxScore} pts</span>
                      </div>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      {c.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mandatory Legal Disclaimer */}
          <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <p className="leading-relaxed text-[11px]">
              <strong>Advisory Disclaimer:</strong> Match scores are based on the information provided in your company profile. They are not a legal determination of tender eligibility. Official bids require verification of issuing authority bid conditions and document submission requirements.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
          >
            Close Breakdown
          </button>
        </div>
      </div>
    </div>
  );
}
