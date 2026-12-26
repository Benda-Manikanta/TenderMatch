"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Tender } from "@/types";
import { ProviderStatusInfo } from "@/lib/ai/types";
import { useProfile, useSavedTenderIds, toggleSavedTender } from "@/lib/storage";
import { useStoredAnalysis } from "@/lib/analysisStorage";
import { evaluateEligibility } from "@/lib/matcher";
import { getTenderLifecycleInfo, useCurrentDateIso } from "@/lib/tenderLifecycle";
import { MatchBadge } from "@/components/MatchBadge";
import { TenderLifecycleBadge } from "@/components/TenderLifecycleBadge";
import { MatchBreakdownModal } from "@/components/MatchBreakdownModal";
import { DocumentUploadSection } from "@/components/DocumentUploadSection";
import { ChecklistModal } from "@/components/ChecklistModal";
import {
  Building2,
  MapPin,
  Calendar,
  Bookmark,
  ArrowLeft,
  FileText,
  ShieldCheck,
  CheckSquare,
  Info,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Archive,
} from "lucide-react";

interface TenderDetailViewProps {
  tender: Tender;
  providerStatus: ProviderStatusInfo;
}

export function TenderDetailView({
  tender,
  providerStatus,
}: TenderDetailViewProps) {
  const profile = useProfile();
  const savedIds = useSavedTenderIds();
  const currentDateIso = useCurrentDateIso();
  const isSaved = savedIds.includes(tender.id);

  const [showBreakdownModal, setShowBreakdownModal] = useState(false);
  const [showChecklistModal, setShowChecklistModal] = useState(false);

  const analysis = evaluateEligibility(tender, profile);
  const storedAnalysis = useStoredAnalysis(tender.id, null, profile);
  const hasSavedAnalysis = storedAnalysis.status === "found";

  const lifecycle = currentDateIso
    ? getTenderLifecycleInfo(tender, currentDateIso)
    : null;

  const handleToggleSave = () => {
    toggleSavedTender(tender.id);
  };

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb / Back Link */}
        <div className="flex items-center justify-between">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Ref: {tender.tenderNumber}</span>
          </div>
        </div>

        {/* Historical / Expired Demo Tender Notice */}
        {lifecycle?.isPastDeadline && (
          <div
            role="note"
            className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-950"
          >
            <Archive className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">
                Historical Demonstration Tender ({lifecycle.status})
              </p>
              <p className="text-amber-900 leading-relaxed">
                {lifecycle.description} You can still test matching, PDF document upload analysis, and bid checklist workflows with this record.
              </p>
            </div>
          </div>
        )}

        {/* Top Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-3 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  {tender.category}
                </span>
                <TenderLifecycleBadge
                  tender={tender}
                  currentDateIso={currentDateIso}
                  size="md"
                />
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-slate-900 text-white">
                  {analysis.score} Match Score
                </span>
                <MatchBadge status={analysis.status} size="md" />
                <span className="text-xs text-slate-400 font-mono">
                  {tender.tenderNumber}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 leading-tight">
                {tender.title}
              </h1>

              <div className="flex flex-wrap items-center gap-y-2 gap-x-5 text-xs text-slate-600 font-medium">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{tender.organization}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{tender.location}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Published: {tender.publishedDate}</span>
                </div>
              </div>
            </div>

            {/* Actions: Save & Value Box */}
            <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-4 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100">
              <button
                type="button"
                onClick={handleToggleSave}
                aria-pressed={isSaved}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isSaved
                    ? "bg-blue-50 border-blue-200 text-blue-700 shadow-xs"
                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? "fill-blue-600 text-blue-600" : ""}`}
                />
                <span>{isSaved ? "Saved Tender" : "Save Tender"}</span>
              </button>

              <div className="text-right">
                <span className="text-[11px] uppercase font-semibold text-slate-400 block">
                  Estimated Tender Value
                </span>
                <span className="text-2xl font-extrabold text-slate-900">
                  {tender.estimatedValueFormatted}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Specifications Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-100 text-xs">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span className="text-slate-400 block text-[11px] mb-0.5">
                {lifecycle?.isPastDeadline ? "Closed Date" : "Submission Closing Date"}
              </span>
              <span className="font-bold text-slate-900 text-sm">{tender.closingDate}</span>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span className="text-slate-400 block text-[11px] mb-0.5">
                EMD / Bid Security
              </span>
              <span className="font-bold text-slate-900 text-xs">{tender.emdAmount}</span>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span className="text-slate-400 block text-[11px] mb-0.5">
                Tender Document Fee
              </span>
              <span className="font-bold text-slate-900 text-xs">{tender.tenderFee}</span>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span className="text-slate-400 block text-[11px] mb-0.5">
                Submission Portal
              </span>
              <span className="font-semibold text-blue-700 text-xs truncate block">
                {tender.submissionPortal.split("(")[0]}
              </span>
            </div>
          </div>
        </div>

        {/* SECTION A & B: DUAL-CONCEPT MATCH & ELIGIBILITY ARCHITECTURE */}
        <div className="space-y-6">
          {/* SECTION A: PROFILE MATCH */}
          <section className="bg-white rounded-2xl border-2 border-blue-200/90 shadow-md p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      A. Profile Match Breakdown
                    </h2>
                    <p className="text-xs text-slate-500">
                      Heuristic assessment mapped directly against your declared business profile
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowBreakdownModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>View Points Breakdown</span>
                </button>
                <MatchBadge status={analysis.status} size="lg" />
              </div>
            </div>

            {/* Summary Sentence */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 flex items-start gap-3 text-sm">
              <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">{analysis.summary}</p>
                {!profile && (
                  <p className="text-xs text-slate-500 mt-1">
                    <Link href="/profile" className="text-blue-600 underline font-medium">
                      Configure your company profile
                    </Link>{" "}
                    to see custom criteria scoring and gap analysis.
                  </p>
                )}
              </div>
            </div>

            {/* Criteria Breakdown Grid with exact status symbols */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Individual Profile Match Criteria
              </h3>

              <div className="space-y-2.5">
                {analysis.criteria.map((c) => {
                  let symbol = "✓";
                  let symbolClass = "text-emerald-600";
                  let bgClass = "bg-emerald-50/40 border-emerald-200";
                  let statusText = "Appears to match";

                  if (c.status === "review") {
                    symbol = "⚠";
                    symbolClass = "text-amber-600";
                    bgClass = "bg-amber-50/50 border-amber-200";
                    statusText = "Requires verification";
                  } else if (c.status === "not_matched") {
                    symbol = "✕";
                    symbolClass = "text-rose-600";
                    bgClass = "bg-rose-50/50 border-rose-200";
                    statusText = "Potential issue";
                  } else if (c.status === "not_available") {
                    symbol = "?";
                    symbolClass = "text-slate-500";
                    bgClass = "bg-slate-50 border-slate-200";
                    statusText = "Information not available";
                  }

                  return (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${bgClass}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`text-base font-bold shrink-0 ${symbolClass}`}>
                          {symbol}
                        </span>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">{c.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                c.status === "matched"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : c.status === "review"
                                  ? "bg-amber-100 text-amber-800"
                                  : c.status === "not_matched"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {statusText}
                            </span>
                            <span className="text-slate-400 font-mono text-[10px]">
                              ({c.score}/{c.maxScore} pts)
                            </span>
                          </div>
                          <p className="text-slate-600 mt-1 leading-relaxed">
                            {c.explanation}
                          </p>
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 min-w-[140px]">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                          Profile Record
                        </span>
                        <span className="font-semibold text-slate-800 text-xs truncate max-w-[160px] block">
                          {c.profileValue || "Not configured"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Expired / Invalid Saved Analysis Inline Notice */}
            {(storedAnalysis.status === "expired" ||
              storedAnalysis.status === "invalid") && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {storedAnalysis.status === "expired"
                  ? `Saved analysis for "${storedAnalysis.documentName}" has expired. Upload the tender PDF below to re-analyze.`
                  : "Saved analysis could not be verified and was cleared. Upload the tender PDF below to run a fresh analysis."}
              </div>
            )}

            {/* Action Buttons (DEF-10 B: Show Full Analysis CTA ONLY when valid analysis exists) */}
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
              <a
                href="#upload-tender-document"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <FileText className="w-4 h-4" />
                <span>
                  {hasSavedAnalysis
                    ? "Re-upload / Analyze New PDF"
                    : "Upload & Analyze Document"}
                </span>
              </a>

              {hasSavedAnalysis && (
                <Link
                  href={`/tenders/${tender.id}/analysis?doc=${encodeURIComponent(
                    storedAnalysis.record.documentName
                  )}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Sliders className="w-4 h-4" />
                  <span>
                    View Saved Document Analysis
                    {storedAnalysis.isProfileOutdated ? " (Profile Changed)" : ""}
                  </span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => setShowChecklistModal(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <CheckSquare className="w-4 h-4" />
                <span>
                  {hasSavedAnalysis ? "Open Bid Checklist" : "Bid Checklist (Requires Analysis)"}
                </span>
              </button>
            </div>
          </section>

          {/* SECTION B: TENDER ELIGIBILITY — REQUIRES DOCUMENT REVIEW */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  B. Tender Eligibility — Requires Document Review
                </h2>
                <p className="text-xs text-slate-500">
                  Critical distinction between profile heuristics and formal regulatory bidding qualification
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 space-y-2">
              <p className="font-semibold text-slate-900">
                Notice on Formal Public-Sector Bid Qualification:
              </p>
              <p className="leading-relaxed text-slate-600">
                A high Profile Match Score indicates that your business parameters (turnover, sector, tenure) align with the tender&apos;s baseline criteria. However, government and PSU procurement rules require rigorous physical or CA-audited documentary proof before acceptance.
              </p>
            </div>

            {/* 5. What you should verify before bidding */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                What you should verify before bidding
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {analysis.verificationItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-white border border-slate-200 shadow-xs flex items-start gap-2.5"
                  >
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="text-slate-700 font-medium leading-relaxed">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 6. Why this tender may be worth reviewing vs Potential Concerns */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Why this tender may be worth reviewing</span>
                </h4>
                <ul className="space-y-1.5 text-xs text-emerald-950 font-medium">
                  {analysis.whyWorthReviewing.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold shrink-0">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Potential concerns</span>
                </h4>
                <ul className="space-y-1.5 text-xs text-amber-950 font-medium">
                  {analysis.potentialConcerns.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-amber-600 font-bold shrink-0">⚠</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Legal Advisory Disclaimer */}
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <p className="leading-relaxed text-[11px]">
                <strong>Legal Disclaimer:</strong> Match scores are based on the information provided in your company profile. They are not a legal determination of tender eligibility. Official bids require verification of issuing authority bid conditions and document submission requirements.
              </p>
            </div>
          </section>
        </div>

        {/* PROMINENT TENDER DOCUMENT UPLOAD EXPERIENCE */}
        <div id="upload-tender-document">
          <DocumentUploadSection
            tenderId={tender.id}
            tenderTitle={tender.title}
            providerStatus={providerStatus}
          />
        </div>

        {/* Tender Scope and Requirements */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                Tender Overview & Scope of Work
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {tender.description}
              </p>

              <div className="pt-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Key Scope Deliverables
                </h3>
                <ul className="space-y-2">
                  {tender.scopeOfWork.map((scope, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                      <span>{scope}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Mandatory Eligibility Criteria
              </h2>

              <div>
                <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1">
                  Required Annual Turnover
                </span>
                <p className="text-xs text-slate-800 font-medium">
                  {tender.requiredTurnover}
                </p>
              </div>

              <div>
                <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1">
                  Required Experience & Tenure
                </span>
                <p className="text-xs text-slate-800 font-medium">
                  {tender.requiredExperience}
                </p>
              </div>

              <div>
                <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1.5">
                  Required Certifications & Enlistments
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {tender.requiredCertifications.map((cert) => (
                    <span
                      key={cert}
                      className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-700 border border-slate-200 font-medium"
                    >
                      {cert}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                  <span className="font-semibold text-slate-800 block">
                    Official e-Procurement Portal
                  </span>
                  <span>{tender.submissionPortal}</span>
                  <p className="text-[10px] text-slate-400 pt-1">
                    Bids must be digitally signed and submitted via the designated portal before the closing deadline.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Modals */}
      <MatchBreakdownModal
        tender={tender}
        matchAnalysis={analysis}
        isOpen={showBreakdownModal}
        onClose={() => setShowBreakdownModal(false)}
      />

      <ChecklistModal
        tender={tender}
        isOpen={showChecklistModal}
        onClose={() => setShowChecklistModal(false)}
      />
    </div>
  );
}
