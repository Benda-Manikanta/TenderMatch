"use client";

import React, { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ExtractedRequirement, Tender } from "@/types";
import { useProfile } from "@/lib/storage";
import {
  clearStoredAnalysis,
  getProfileDisplayLabel,
  useStoredAnalysis,
} from "@/lib/analysisStorage";
import { ChecklistModal } from "@/components/ChecklistModal";
import {
  FileText,
  ArrowLeft,
  Calendar,
  Building2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  CheckSquare,
  FileSpreadsheet,
  Sliders,
  Info,
  Clock,
  ShieldAlert,
  DollarSign,
  Briefcase,
  Award,
  Landmark,
  Loader2,
  UploadCloud,
  RefreshCw,
  MapPin,
  Quote,
} from "lucide-react";

function formatPageRanges(pages: number[]): string {
  if (!pages || pages.length === 0) return "";
  const sorted = [...pages].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push(start === end ? `${start}` : `${start}–${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push(start === end ? `${start}` : `${start}–${end}`);
  return ranges.join(", ");
}

interface DocumentAnalysisViewProps {
  tender: Tender;
}

export function DocumentAnalysisView({ tender }: DocumentAnalysisViewProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const docQuery = searchParams.get("doc");

  const profile = useProfile();
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>("all");

  const loadState = useStoredAnalysis(tender.id, docQuery, profile);

  if (loadState.status === "loading") {
    return (
      <div className="bg-slate-50 min-h-screen py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
            <h2 className="text-base font-bold text-slate-900">
              Loading saved analysis results...
            </h2>
            <p className="text-xs text-slate-500">
              Verifying stored tender document analysis and profile consistency
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (
    loadState.status === "missing" ||
    loadState.status === "invalid" ||
    loadState.status === "expired" ||
    loadState.status === "document_mismatch"
  ) {
    return (
      <div className="bg-slate-50 min-h-screen py-10 sm:py-14">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <Link
            href={`/tenders/${tender.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Tender Overview</span>
          </Link>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  {tender.tenderNumber}
                </span>
                <h1 className="text-xl font-bold text-slate-900">
                  {loadState.status === "missing" && "No Saved Analysis Found for This Tender"}
                  {loadState.status === "invalid" && "Saved Analysis Could Not Be Loaded"}
                  {loadState.status === "expired" && "Saved Document Analysis Expired"}
                  {loadState.status === "document_mismatch" &&
                    "Requested Document Does Not Match Saved Analysis"}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {loadState.status === "missing" &&
                    (docQuery
                      ? `No persisted analysis result was found for "${docQuery}". Results are saved per tender in this browser; please upload and analyze the tender PDF again.`
                      : "You have not uploaded and analyzed a PDF document for this tender yet. Demo data is not shown automatically as a replacement.")}
                  {loadState.status === "invalid" &&
                    `${loadState.reason} Please upload and re-analyze the tender PDF.`}
                  {loadState.status === "expired" &&
                    `The saved analysis for "${loadState.documentName}" expired on ${new Date(
                      loadState.expiredAt
                    ).toLocaleDateString("en-IN")}. Upload and re-analyze the PDF to generate fresh results.`}
                  {loadState.status === "document_mismatch" &&
                    `You opened results for "${loadState.requestedDocumentName}", while the saved analysis for this tender belongs to "${loadState.storedDocumentName}".`}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <strong className="text-slate-800">Tender:</strong> {tender.title}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {loadState.status === "invalid" || loadState.status === "expired" ? (
                <button
                  type="button"
                  onClick={() => {
                    clearStoredAnalysis(tender.id);
                    router.push(`/tenders/${tender.id}#upload-tender-document`);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload & Analyze Tender PDF</span>
                </button>
              ) : (
                <Link
                  href={`/tenders/${tender.id}#upload-tender-document`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload & Analyze Tender PDF</span>
                </Link>
              )}

              {loadState.status === "document_mismatch" && (
                <Link
                  href={`/tenders/${tender.id}/analysis?doc=${encodeURIComponent(
                    loadState.storedDocumentName
                  )}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  <span>View Saved Analysis ({loadState.storedDocumentName})</span>
                </Link>
              )}

              <Link
                href={`/tenders/${tender.id}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Tender Overview</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { record, isMockAnalysis, isProfileOutdated } = loadState;
  const analysis = record.analysis;

  const financialReqs = analysis.financialRequirements ?? [];
  const experienceReqs = analysis.experienceRequirements ?? [];
  const technicalReqs = analysis.technicalRequirements ?? [];
  const certificationReqs = analysis.certificationRequirements ?? [];
  const legalReqs = analysis.legalRegistrationRequirements ?? [];
  const geographicalReqs = analysis.geographicalRequirements ?? [];
  const requiredDocs = analysis.requiredDocuments ?? [];
  const riskFlags = analysis.riskFlags ?? [];
  const sideBySide = analysis.sideBySideComparison ?? [];
  const coverage = analysis.documentCoverage;

  const renderStatusBadge = (
    status: "matched" | "review" | "not_matched" | "not_available"
  ) => {
    switch (status) {
      case "matched":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Appears to match</span>
          </span>
        );
      case "review":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            <span>Requires verification</span>
          </span>
        );
      case "not_matched":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
            <XCircle className="w-3 h-3 text-rose-600" />
            <span>Potential issue</span>
          </span>
        );
      case "not_available":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <HelpCircle className="w-3 h-3 text-slate-500" />
            <span>Information not available</span>
          </span>
        );
    }
  };

  const renderComparisonSymbol = (
    status: "matched" | "review" | "not_matched" | "not_available"
  ) => {
    switch (status) {
      case "matched":
        return <span className="font-bold text-emerald-600 text-base">✓</span>;
      case "review":
        return <span className="font-bold text-amber-600 text-base">⚠</span>;
      case "not_matched":
        return <span className="font-bold text-rose-600 text-base">✕</span>;
      case "not_available":
        return <span className="font-bold text-slate-400 text-base">?</span>;
    }
  };

  const renderRequirementList = (
    items: ExtractedRequirement[],
    emptyLabel: string,
    showCompanyValue = true
  ) => {
    if (items.length === 0) {
      return (
        <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {items.map((req) => (
          <div
            key={req.id}
            className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-bold text-slate-900 text-sm">{req.requirement}</p>
                <div className="flex items-center gap-2 flex-wrap pt-0.5">
                  <span className="font-mono text-[11px] text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    Extracted: {req.extractedValue || "Not specified"}
                  </span>
                  {showCompanyValue && req.companyValue && (
                    <span className="text-[11px] text-slate-600">
                      Declared Profile:{" "}
                      <strong className="text-slate-800">{req.companyValue}</strong>
                    </span>
                  )}
                  {req.isAmbiguous && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                      Conditional / Ambiguous
                    </span>
                  )}
                  {req.hasConflict && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                      Conflicting Clauses
                    </span>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {renderStatusBadge(req.status)}
              </div>
            </div>

            <p className="text-slate-600 leading-relaxed text-[11px]">
              {req.explanation}
            </p>

            {/* Verified direct PDF excerpt rendered ONLY when matched against extracted PDF text */}
            {req.quoteVerified && req.sourceSnippet && (
              <blockquote className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 flex items-start gap-2">
                <Quote className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-blue-800 mr-1.5">
                    Verified PDF Excerpt:
                  </span>
                  <span className="italic">&ldquo;{req.sourceSnippet}&rdquo;</span>
                </div>
              </blockquote>
            )}

            <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
              <span className="font-mono text-slate-500 font-medium">
                Source: {req.sourceReference || "Reference not specified"}
                {typeof req.sourcePage === "number" ? ` (Page ${req.sourcePage})` : ""}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const overallAccent =
    analysis.overallReviewStatus === "High Review Gaps"
      ? {
          iconWrap: "bg-rose-500/20 border-rose-400/30 text-rose-300",
          titleColor: "text-rose-300",
          Icon: XCircle,
        }
      : analysis.overallReviewStatus === "Potential Match"
      ? {
          iconWrap: "bg-emerald-500/20 border-emerald-400/30 text-emerald-300",
          titleColor: "text-emerald-300",
          Icon: CheckCircle2,
        }
      : {
          iconWrap: "bg-amber-500/20 border-amber-400/30 text-amber-400",
          titleColor: "text-amber-400",
          Icon: AlertTriangle,
        };
  const OverallIcon = overallAccent.Icon;

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Link
            href={`/tenders/${tender.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Tender Overview</span>
          </Link>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Ref: {tender.tenderNumber}</span>
          </div>
        </div>

        {/* 1. Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                  Document Analysis Results
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${
                    isMockAnalysis
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-emerald-50 text-emerald-800 border-emerald-200"
                  }`}
                >
                  {isMockAnalysis ? "Demo / Mock Output" : "Live AI Extraction"}
                </span>
                <span className="text-xs text-slate-400 font-mono">{analysis.id}</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Tender Document Analysis
              </h1>

              <p className="text-base font-semibold text-slate-800">
                {analysis.tenderTitle || tender.title}
              </p>

              <div className="flex flex-wrap items-center gap-y-2 gap-x-5 text-xs text-slate-600 pt-1">
                <div className="flex items-center gap-1.5 font-medium">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-semibold text-slate-900">
                    {analysis.documentName}
                  </span>
                  <span className="text-slate-400">
                    ({analysis.documentSizeFormatted})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{tender.organization}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Analyzed on {analysis.analyzedAt}</span>
                </div>
                {coverage && (
                  <div className="flex items-center gap-1.5 font-medium">
                    <FileSpreadsheet className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      {coverage.includedPages.length} of {coverage.totalPages} pages analyzed
                      {coverage.isTruncated ? " (partial)" : ""}
                    </span>
                  </div>
                )}
              </div>

              {/* Explicit AI vs Demo/Mock Provider Provenance Banner */}
              <div
                className={`mt-2 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                  isMockAnalysis
                    ? "bg-amber-50/70 border-amber-200 text-amber-900"
                    : "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                    isMockAnalysis ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                <span>
                  <strong>
                    {isMockAnalysis
                      ? "Demo Analysis (Mock Provider)"
                      : "Live AI Analysis (OpenAI)"}
                    :
                  </strong>{" "}
                  {isMockAnalysis
                    ? "This analysis was generated in prototype mock mode using simulated tender templates—not live AI extraction from your uploaded PDF text."
                    : "Requirements below were extracted directly from the uploaded PDF document via OpenAI."}
                </span>
              </div>
            </div>

            <div className="shrink-0 flex sm:flex-col items-end justify-between sm:justify-start gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
              <button
                type="button"
                onClick={() => setShowChecklistModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Generate Bid Checklist</span>
              </button>

              <Link
                href={`/tenders/${tender.id}#upload-tender-document`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Analyze Another PDF</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Profile Change Detection Warning Banner */}
        {isProfileOutdated && (
          <div
            role="status"
            className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <RefreshCw className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-amber-950">
                <p className="font-bold text-sm">
                  Company profile changed since this analysis was generated
                </p>
                <p className="text-amber-900 leading-relaxed">
                  This historical result was evaluated against{" "}
                  <strong>{record.profileSummaryLabel}</strong>, whereas your active profile is now{" "}
                  <strong>{getProfileDisplayLabel(profile)}</strong>. Existing extracted findings have been preserved without silent recalculation and may be outdated.
                </p>
              </div>
            </div>

            <Link
              href={`/tenders/${tender.id}#upload-tender-document`}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-analyze with Current Profile</span>
            </Link>
          </div>
        )}

        {/* Document Truncation / Omitted Pages Banner */}
        {coverage?.isTruncated && (
          <div
            role="note"
            className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 flex items-start gap-3 text-xs text-amber-950"
          >
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-sm">
                Partial Document Coverage — {coverage.omittedPages.length} of{" "}
                {coverage.totalPages} Pages Omitted
              </p>
              <p className="text-amber-900 leading-relaxed">
                Due to prompt size limits, AI extraction processed{" "}
                <strong>{coverage.includedPages.length}</strong> prioritized pages (
                {formatPageRanges(coverage.includedPages)}) and omitted{" "}
                <strong>{coverage.omittedPages.length}</strong> pages (Pages{" "}
                {formatPageRanges(coverage.omittedPages)}). Manually review omitted pages in the original PDF before submitting a bid.
              </p>
            </div>
          </div>
        )}

        {/* 2. Overall Review Status Banner */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-6 sm:p-7 shadow-md space-y-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center font-bold shrink-0 ${overallAccent.iconWrap}`}
            >
              <OverallIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Overall Assessment
              </span>
              <h2 className={`text-xl sm:text-2xl font-bold ${overallAccent.titleColor}`}>
                {analysis.overallReviewStatus}
              </h2>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
            {analysis.statusSummary}
          </p>

          <div className="pt-2 border-t border-slate-700/80 flex items-center gap-2 text-[11px] text-slate-400">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              Evaluation based on extracted RFP clauses compared with profile snapshot:{" "}
              <strong className="text-slate-200">{record.profileSummaryLabel}</strong>.
            </span>
          </div>
        </div>

        {/* 3. Requirements Summary Cards (5 Metrics) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-sm">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Requirements
            </span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-2xl font-bold text-slate-900">
                {analysis.summaryCounts.totalIdentified}
              </span>
              <FileSpreadsheet className="w-5 h-5 text-slate-400" />
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              Identified in document
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
            <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider block">
              Matched
            </span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-2xl font-bold text-emerald-600">
                {analysis.summaryCounts.matchedCount}
              </span>
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            </div>
            <span className="text-[10px] text-emerald-700 block mt-0.5">
              Appears to match
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/20 shadow-sm">
            <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider block">
              Needs Review
            </span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-2xl font-bold text-amber-600">
                {analysis.summaryCounts.reviewCount}
              </span>
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            </div>
            <span className="text-[10px] text-amber-700 block mt-0.5">
              Requires verification
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-rose-200 bg-rose-50/20 shadow-sm">
            <span className="text-[11px] font-semibold text-rose-800 uppercase tracking-wider block">
              Not Matched
            </span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-2xl font-bold text-rose-600">
                {analysis.summaryCounts.notMatchedCount}
              </span>
              <XCircle className="w-5 h-5 text-rose-500" />
            </div>
            <span className="text-[10px] text-rose-700 block mt-0.5">
              Potential issue
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Unavailable
            </span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-2xl font-bold text-slate-700">
                {analysis.summaryCounts.notAvailableCount}
              </span>
              <HelpCircle className="w-5 h-5 text-slate-400" />
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              Missing in profile
            </span>
          </div>
        </div>

        {/* 4. Side-by-Side Comparison */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-blue-600" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Your Business vs Tender Requirements
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Side-by-side comparison of major tender thresholds against the company profile snapshot used during analysis
            </p>
          </div>

          {sideBySide.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
              No side-by-side comparison rows were returned for this document.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Requirement</th>
                      <th className="py-3 px-4">Tender Requires</th>
                      <th className="py-3 px-4">Profile Snapshot</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4">Extracted Source Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sideBySide.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {item.requirementName}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 font-medium max-w-xs">
                          {item.tenderRequires}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900 max-w-xs">
                          {item.yourProfile}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-50 border border-slate-200">
                            {renderComparisonSymbol(item.status)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono bg-blue-50 text-blue-700 border border-blue-200">
                            {item.sourceReference || "Reference not specified"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden space-y-3">
                {sideBySide.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">
                        {item.requirementName}
                      </span>
                      <span>{renderComparisonSymbol(item.status)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                        Tender Requires:
                      </span>
                      <p className="text-slate-700 font-medium">{item.tenderRequires}</p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                        Profile Snapshot:
                      </span>
                      <p className="text-slate-900 font-semibold">{item.yourProfile}</p>
                    </div>
                    <div className="pt-1">
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono bg-blue-50 text-blue-700 border border-blue-200">
                        {item.sourceReference || "Reference not specified"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* 5. Categorized Extracted Requirements with Verified Evidence */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Detailed Extracted Requirements
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Full clause-by-clause breakdown mapped against official tender document sections
              </p>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs">
              {[
                { id: "all", label: "All Clauses" },
                { id: "financial", label: "Financial" },
                { id: "experience", label: "Experience" },
                { id: "technical", label: "Technical" },
                { id: "certification", label: "Certifications" },
                { id: "legal", label: "Legal" },
                { id: "geographical", label: "Geographical" },
              ].map((tab) => (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => setSelectedCategoryTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    selectedCategoryTab === tab.id
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {(selectedCategoryTab === "all" || selectedCategoryTab === "financial") && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                  <span>A. Financial Requirements</span>
                </h4>
                {renderRequirementList(
                  financialReqs,
                  "No financial eligibility clauses were extracted from this document."
                )}
              </div>
            )}

            {(selectedCategoryTab === "all" || selectedCategoryTab === "experience") && (
              <div className="space-y-3 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-blue-600" />
                  <span>B. Experience Requirements</span>
                </h4>
                {renderRequirementList(
                  experienceReqs,
                  "No experience or past project clauses were extracted from this document."
                )}
              </div>
            )}

            {(selectedCategoryTab === "all" || selectedCategoryTab === "technical") && (
              <div className="space-y-3 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-purple-600" />
                  <span>C. Technical Requirements</span>
                </h4>
                {renderRequirementList(
                  technicalReqs,
                  "No specific technical requirements were extracted from this document.",
                  false
                )}
              </div>
            )}

            {(selectedCategoryTab === "all" || selectedCategoryTab === "certification") && (
              <div className="space-y-3 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-indigo-600" />
                  <span>D. Certifications & Statutory Accreditations</span>
                </h4>
                {renderRequirementList(
                  certificationReqs,
                  "No specific statutory certifications were extracted from this document."
                )}
              </div>
            )}

            {(selectedCategoryTab === "all" || selectedCategoryTab === "legal") && (
              <div className="space-y-3 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-slate-600" />
                  <span>E. Legal & Registration Requirements</span>
                </h4>
                {renderRequirementList(
                  legalReqs,
                  "No specific legal registration clauses were extracted from this document.",
                  false
                )}
              </div>
            )}

            {(selectedCategoryTab === "all" || selectedCategoryTab === "geographical") && (
              <div className="space-y-3 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-rose-600" />
                  <span>F. Geographical & Local Office Restrictions</span>
                </h4>
                {renderRequirementList(
                  geographicalReqs,
                  "No explicit geographical or local-office eligibility restrictions were extracted from this document."
                )}
              </div>
            )}
          </div>
        </section>

        {/* 6. Required Documents Checklist */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-emerald-600" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Required Bid Documents Checklist
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Mandatory and conditional documentation extracted from the tender&apos;s Instructions to Bidders (ITB)
            </p>
          </div>

          {requiredDocs.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
              No specific submission checklist documents were extracted from this PDF. Review the original ITB section manually.
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {requiredDocs.map((doc, idx) => (
                <div
                  key={doc.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm">
                        {idx + 1}. {doc.documentName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          doc.mandatoryStatus === "Mandatory"
                            ? "bg-rose-100 text-rose-800"
                            : doc.mandatoryStatus === "Conditional"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {doc.mandatoryStatus}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      {doc.reason}
                    </p>
                  </div>

                  <div className="shrink-0 font-mono text-[10px] text-slate-500 bg-white px-2 py-1 rounded border border-slate-200">
                    {doc.sourceReference || "Reference not specified"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 7. Important Dates & Fees & EMD Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Important Extracted Dates
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {analysis.importantDates?.sourceReference || "Critical Dates"}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                <span className="text-slate-600">Publication Date</span>
                <span className="font-semibold text-slate-900">
                  {analysis.importantDates?.publishedDate || "Not specified"}
                </span>
              </div>
              {analysis.importantDates?.preBidMeetingDate && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                  <span className="text-slate-600">Pre-Bid Meeting</span>
                  <span className="font-semibold text-slate-900">
                    {analysis.importantDates.preBidMeetingDate}
                  </span>
                </div>
              )}
              {analysis.importantDates?.clarificationDeadline && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                  <span className="text-slate-600">Clarification Deadline</span>
                  <span className="font-semibold text-slate-900">
                    {analysis.importantDates.clarificationDeadline}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                <span className="font-bold text-amber-900">Submission Due Deadline</span>
                <span className="font-extrabold text-amber-900">
                  {analysis.importantDates?.submissionDeadline || "Not specified"}
                </span>
              </div>
              {analysis.importantDates?.technicalOpeningDate && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                  <span className="text-slate-600">Technical Bid Opening</span>
                  <span className="font-semibold text-slate-900">
                    {analysis.importantDates.technicalOpeningDate}
                  </span>
                </div>
              )}
            </div>

            <p className="text-[10px] text-slate-400 italic">
              {isMockAnalysis
                ? "* Dates shown from demo template. Always verify against active corrigenda on the official portal."
                : "* Dates extracted from the uploaded PDF. Always verify against active corrigenda on the official portal."}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Fees & Bid Security (EMD)
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {analysis.feesAndEMD?.sourceReference || "EMD Clause"}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 space-y-1">
                <span className="text-[11px] text-slate-500 uppercase font-bold block">
                  Tender Document Fee
                </span>
                <span className="font-bold text-slate-900 text-sm">
                  {analysis.feesAndEMD?.tenderFee || "Not specified"}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 space-y-1">
                <span className="text-[11px] text-slate-500 uppercase font-bold block">
                  Earnest Money Deposit (EMD)
                </span>
                <span className="font-bold text-slate-900 text-sm">
                  {analysis.feesAndEMD?.emdAmount || "Not specified"}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-100 space-y-1">
                <span className="text-[11px] text-blue-900 uppercase font-bold block">
                  Exemption Provisions
                </span>
                <p className="text-slate-700 leading-relaxed text-[11px]">
                  {analysis.feesAndEMD?.emdExemptionDetails ||
                    "Refer to tender conditions for MSE / Startup exemption terms."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 8. Risk Flags / Potential Issues */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <h3 className="text-base font-bold text-slate-900">
              Potential Issues to Review (Risk Flags)
            </h3>
          </div>

          {riskFlags.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
              No explicit risk flags were identified in this document analysis.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {riskFlags.map((rf) => (
                <div
                  key={rf.id}
                  className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-950 text-sm">
                      ⚠ {rf.title}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      Source: {rf.sourceReference || "Reference not specified"}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed text-[11px]">
                    {rf.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 9. Recommended Next Step & Actions */}
        <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-6 shadow-md">
          <div className="space-y-2">
            <span className="text-xs font-bold text-blue-400 uppercase tracking-wider block">
              Recommended Next Step
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-white">
              {analysis.recommendedNextStep}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowChecklistModal(true)}
              className="px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <CheckSquare className="w-4 h-4" />
              <span>Generate Bid Checklist</span>
            </button>

            <Link
              href={`/tenders/${tender.id}`}
              className="px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-colors cursor-pointer"
            >
              Back to Tender
            </Link>

            <Link
              href="/profile"
              className="px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-colors cursor-pointer"
            >
              Update Company Profile
            </Link>
          </div>
        </section>

        {/* 10. Legal & Accuracy Disclaimer Box */}
        <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 space-y-1">
          <p className="leading-relaxed text-[11px]">
            <strong>Legal & Accuracy Disclaimer:</strong> TenderMatch provides an informational assessment based on the tender information available and your company profile. It is not legal advice or a definitive determination of tender eligibility. Always verify requirements against the official tender document before submitting a bid.
          </p>
        </div>
      </div>

      {/* Interactive Bid Checklist Modal */}
      <ChecklistModal
        tender={tender}
        analysis={analysis}
        analysisSavedAt={record.savedAt}
        analysisProfileFingerprint={record.profileFingerprint}
        analysisProfileSummaryLabel={record.profileSummaryLabel}
        isMockAnalysis={isMockAnalysis}
        isOpen={showChecklistModal}
        onClose={() => setShowChecklistModal(false)}
      />
    </div>
  );
}
