"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CompanyProfile, ProfileCompleteness } from "@/types";
import { clearStoredProfile } from "@/lib/storage";
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  Edit3,
  AlertTriangle,
  HelpCircle,
  ArrowRight,
  Trash2,
} from "lucide-react";

interface DashboardHeaderProps {
  profile: CompanyProfile | null;
  totalTenders: number;
  strongMatchesCount: number;
  potentialMatchesCount: number;
  needsReviewCount: number;
  lowMatchesCount: number;
  completeness: ProfileCompleteness;
  onLoadSampleProfile?: () => void;
}

export function DashboardHeader({
  profile,
  totalTenders,
  strongMatchesCount,
  potentialMatchesCount,
  needsReviewCount,
  lowMatchesCount,
  completeness,
  onLoadSampleProfile,
}: DashboardHeaderProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="space-y-6">
      {/* 1. If NO Profile Configured */}
      {!profile ? (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
                Action Recommended
              </span>
              <span className="text-xs text-slate-500 font-medium">
                No company profile configured
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Personalize matches for your specific business
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
              Currently showing baseline tender opportunities. Provide your turnover, industry, and certifications to compute tailored eligibility scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onLoadSampleProfile && (
              <button
                onClick={onLoadSampleProfile}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm transition-colors cursor-pointer"
              >
                Load Sample Profile
              </button>
            )}
            <Link
              href="/profile"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Create Company Profile</span>
            </Link>
          </div>
        </div>
      ) : (
        /* 2. Active Profile Summary Banner */
        <div className="space-y-3">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg font-bold text-slate-900">
                    {profile.companyName}
                  </h2>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Profile Active
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {profile.industry} • Turnover: {profile.annualTurnover} • Location: {profile.businessLocation} • Experience: {profile.yearsInBusiness}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Update Profile</span>
              </Link>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  title="Clear saved company profile and switch back to guest mode"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Profile</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 text-xs">
                  <span className="text-rose-900 font-semibold">Switch to guest?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      clearStoredProfile();
                    }}
                    className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 3. Profile Completeness Banner (if < 100%) */}
          {!completeness.isComplete && (
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Your company profile is {completeness.percentage}% complete.</span>
                </div>
                <p className="text-amber-800 text-[11px]">
                  Complete your company profile to improve matching accuracy and reduce review flags.
                </p>
                {completeness.missingFields.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                    <span className="text-[10px] uppercase font-bold text-amber-700">
                      Missing:
                    </span>
                    {completeness.missingFields.slice(0, 4).map((f) => (
                      <span
                        key={f.key}
                        className="px-2 py-0.5 rounded text-[10px] bg-white border border-amber-300 text-amber-900 font-medium"
                      >
                        ⚠ {f.label}
                      </span>
                    ))}
                    {completeness.missingFields.length > 4 && (
                      <span className="text-[10px] text-amber-700 font-semibold">
                        +{completeness.missingFields.length - 4} more
                      </span>
                    )}
                  </div>
                )}
              </div>

              <Link
                href="/profile"
                className="self-start sm:self-center px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <span>Complete Profile</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Main Page Title & Intro */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Matching Tender Opportunities
        </h1>
        <p className="text-slate-600 text-sm mt-1 max-w-3xl">
          Based on your company profile, these opportunities may be relevant to your business. Review requirements, check eligibility, and prepare submissions.
        </p>
      </div>

      {/* 5 Dynamic Summary Metrics (Total, Strong, Potential, Needs Review, Low) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {/* Total Analyzed */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Tenders Analyzed
          </span>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold text-slate-900">{totalTenders}</span>
            <FileCheck className="w-5 h-5 text-slate-400" />
          </div>
          <span className="text-[10px] text-slate-400 block mt-0.5">In current catalog</span>
        </div>

        {/* Strong Matches */}
        <div className="bg-white p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/20 shadow-sm">
          <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
            Strong Matches
          </span>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold text-emerald-600">{strongMatchesCount}</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-500/80" />
          </div>
          <span className="text-[10px] text-emerald-600 block mt-0.5">Score 80–100</span>
        </div>

        {/* Potential Matches */}
        <div className="bg-white p-3.5 rounded-xl border border-amber-200/80 bg-amber-50/20 shadow-sm">
          <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider block">
            Potential Matches
          </span>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold text-amber-600">{potentialMatchesCount}</span>
            <AlertCircle className="w-5 h-5 text-amber-500/80" />
          </div>
          <span className="text-[10px] text-amber-600 block mt-0.5">Score 60–79</span>
        </div>

        {/* Needs Review */}
        <div className="bg-white p-3.5 rounded-xl border border-orange-200/80 bg-orange-50/20 shadow-sm">
          <span className="text-[11px] font-semibold text-orange-700 uppercase tracking-wider block">
            Needs Review
          </span>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold text-orange-600">{needsReviewCount}</span>
            <AlertTriangle className="w-5 h-5 text-orange-500/80" />
          </div>
          <span className="text-[10px] text-orange-600 block mt-0.5">Score 50–59</span>
        </div>

        {/* Low Matches */}
        <div className="col-span-2 sm:col-span-1 bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Low Match
          </span>
          <div className="flex items-center justify-between mt-1">
            <span className="text-2xl font-bold text-slate-700">{lowMatchesCount}</span>
            <HelpCircle className="w-5 h-5 text-slate-400" />
          </div>
          <span className="text-[10px] text-slate-400 block mt-0.5">Score Below 50</span>
        </div>
      </div>
    </div>
  );
}
