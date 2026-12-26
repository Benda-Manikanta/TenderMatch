"use client";

import React, { useId, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Tender, TenderDocumentAnalysis } from "@/types";
import { useProfile } from "@/lib/storage";
import {
  getProfileDisplayLabel,
  isProfileSnapshotOutdated,
  useStoredAnalysis,
} from "@/lib/analysisStorage";
import {
  ChecklistRequirementStatus,
  generateBidChecklist,
  saveChecklistState,
  toggleChecklistItem,
  useBidChecklistState,
} from "@/lib/checklist";
import {
  X,
  CheckSquare,
  Square,
  Printer,
  AlertTriangle,
  UploadCloud,
  RotateCcw,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";

interface ChecklistModalProps {
  tender: Tender;
  analysis?: TenderDocumentAnalysis | null;
  analysisSavedAt?: string;
  analysisProfileFingerprint?: string;
  analysisProfileSummaryLabel?: string;
  isMockAnalysis?: boolean;
  isOpen: boolean;
  onClose: () => void;
}

export function ChecklistModal({
  tender,
  analysis: analysisProp,
  analysisSavedAt,
  analysisProfileFingerprint,
  analysisProfileSummaryLabel,
  isMockAnalysis: isMockProp,
  isOpen,
  onClose,
}: ChecklistModalProps) {
  const router = useRouter();
  const baseId = useId();
  const profile = useProfile();

  // Only consult stored analysis if caller didn't pass an explicit analysis object
  const storedLoad = useStoredAnalysis(tender.id, null, profile);

  const activeAnalysis = useMemo(() => {
    if (analysisProp !== undefined) return analysisProp;
    if (storedLoad.status === "found") return storedLoad.record.analysis;
    return null;
  }, [analysisProp, storedLoad]);

  const activeSavedAt =
    analysisSavedAt ??
    (storedLoad.status === "found" ? storedLoad.record.savedAt : undefined);

  const isMock =
    isMockProp ??
    (storedLoad.status === "found"
      ? storedLoad.isMockAnalysis
      : activeAnalysis?.provenance?.isDemoData ?? false);

  const isProfileOutdated = useMemo(() => {
    if (analysisProp !== undefined) {
      return isProfileSnapshotOutdated(analysisProfileFingerprint, profile);
    }
    return storedLoad.status === "found" ? storedLoad.isProfileOutdated : false;
  }, [analysisProp, analysisProfileFingerprint, profile, storedLoad]);

  const historicalProfileLabel = useMemo(() => {
    if (analysisProp !== undefined) {
      return analysisProfileSummaryLabel || "Earlier Profile";
    }
    if (storedLoad.status === "found") {
      return storedLoad.record.profileSummaryLabel;
    }
    return "Earlier Profile";
  }, [analysisProp, analysisProfileSummaryLabel, storedLoad]);

  const checklist = useMemo(
    () => generateBidChecklist(activeAnalysis, { savedAt: activeSavedAt }),
    [activeAnalysis, activeSavedAt]
  );

  const validItemIds = useMemo(
    () => checklist.items.map((item) => item.id),
    [checklist.items]
  );

  const checklistState = useBidChecklistState(
    tender.id,
    checklist.analysisVersion,
    validItemIds
  );

  if (!isOpen) return null;

  const isLoading = analysisProp === undefined && storedLoad.status === "loading";
  const checkedIds = checklistState.checkedIds;
  const totalItems = checklist.items.length;
  const progress =
    totalItems > 0 ? Math.round((checkedIds.length / totalItems) * 100) : 0;

  const handleToggle = (itemId: string) => {
    if (!activeAnalysis || !checklist.analysisVersion) return;
    toggleChecklistItem({
      tenderId: tender.id,
      analysisVersion: checklist.analysisVersion,
      documentName: activeAnalysis.documentName,
      validItemIds,
      itemId,
    });
  };

  const handleStartFresh = () => {
    if (!activeAnalysis || !checklist.analysisVersion) return;
    saveChecklistState({
      tenderId: tender.id,
      analysisVersion: checklist.analysisVersion,
      documentName: activeAnalysis.documentName,
      checkedItemIds: [],
    });
  };

  const handleRestoreMatching = () => {
    if (!activeAnalysis || !checklist.analysisVersion) return;
    saveChecklistState({
      tenderId: tender.id,
      analysisVersion: checklist.analysisVersion,
      documentName: activeAnalysis.documentName,
      checkedItemIds: checklistState.matchingCarryoverIds,
    });
  };

  const handleGoToUpload = () => {
    onClose();
    const uploadSection = document.getElementById("upload-tender-document");
    if (uploadSection) {
      uploadSection.scrollIntoView({ behavior: "smooth" });
    } else {
      router.push(`/tenders/${tender.id}#upload-tender-document`);
    }
  };

  const renderRequirementStatusBadge = (status: ChecklistRequirementStatus) => {
    switch (status) {
      case "mandatory":
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-100 text-rose-700 font-semibold border border-rose-200">
            Mandatory
          </span>
        );
      case "optional":
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 font-semibold border border-blue-200">
            Optional / Recommended
          </span>
        );
      case "unclear":
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 font-semibold border border-amber-200">
            Unclear / Conditional
          </span>
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-modal-title`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shrink-0">
              <CheckSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id={`${baseId}-modal-title`}
                  className="text-base font-bold text-white leading-tight"
                >
                  Submission & Compliance Checklist
                </h3>
                {activeAnalysis && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      isMock
                        ? "bg-amber-500/20 text-amber-200 border border-amber-400/30"
                        : "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                    }`}
                  >
                    {isMock ? "Demo Analysis" : "Live AI Analysis"}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {activeAnalysis
                  ? `Extracted from ${activeAnalysis.documentName}`
                  : "Requires a valid tender document analysis"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            aria-label="Close checklist modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Loading State */}
        {isLoading ? (
          <div className="p-10 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-600">
              Loading saved tender analysis...
            </p>
          </div>
        ) : !activeAnalysis ? (
          /* Missing / Expired / Invalid Analysis State */
          <div className="p-6 sm:p-8 space-y-5">
            <div className="p-5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs">
                <h4 className="font-bold text-slate-900 text-sm">
                  {storedLoad.status === "expired"
                    ? "Saved Document Analysis Expired"
                    : storedLoad.status === "invalid"
                    ? "Saved Analysis Could Not Be Verified"
                    : "Document Analysis Required First"}
                </h4>
                <p className="text-slate-700 leading-relaxed">
                  {storedLoad.status === "expired" ? (
                    <>
                      The earlier analysis for{" "}
                      <strong className="text-slate-900">
                        {storedLoad.documentName}
                      </strong>{" "}
                      expired. Re-upload and analyze the tender PDF to regenerate its checklist.
                    </>
                  ) : (
                    <>
                      No valid document analysis was found for{" "}
                      <strong className="text-slate-900">{tender.title}</strong>. Upload and analyze the official tender PDF first so your checklist reflects the tender&apos;s actual submission requirements—generic items are not invented.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleGoToUpload}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Upload & Analyze Tender PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Tender Context & Progress Bar */}
            <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900 truncate max-w-md">
                  {tender.title}
                </p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {tender.tenderNumber} • Closes: {tender.closingDate}
                </p>
                {totalItems > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-[10px] pt-0.5">
                    <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                      {checklist.counts.mandatory} Mandatory
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                      {checklist.counts.optional} Optional
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                      {checklist.counts.unclear} Unclear
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <span className="text-xs font-bold text-slate-800">
                    {progress}% Ready
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    {checkedIds.length} of {totalItems} completed
                  </span>
                </div>
                <div className="w-20 bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Profile Change Staleness Banner (DEF-09) */}
            {isProfileOutdated && (
              <div
                role="status"
                className="mx-6 mt-4 p-3.5 rounded-xl bg-amber-50 border-2 border-amber-300 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <RefreshCw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      Company profile changed since this analysis was generated
                    </p>
                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      Underlying analysis used{" "}
                      <strong>{historicalProfileLabel}</strong>, whereas your active profile is now{" "}
                      <strong>{getProfileDisplayLabel(profile)}</strong>. Checklist progress is preserved without silently modifying historical findings.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGoToUpload}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold text-[11px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Re-analyze PDF
                </button>
              </div>
            )}

            {/* Outdated Checklist Version Banner (Replaced Document Analysis) */}
            {checklistState.isOutdated && (
              <div className="mx-6 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      Checklist updated for new analysis — previous progress is outdated
                    </p>
                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      Previous progress was saved for{" "}
                      <strong>
                        {checklistState.previousDocumentName || "an earlier analysis"}
                      </strong>
                      . New items remain unchecked so nothing is silently marked complete.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <button
                    type="button"
                    onClick={handleStartFresh}
                    className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    Start Fresh
                  </button>
                  {checklistState.matchingCarryoverIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRestoreMatching}
                      className="px-2.5 py-1 rounded bg-amber-700 text-white font-semibold text-[11px] hover:bg-amber-800 transition-colors cursor-pointer"
                    >
                      Restore {checklistState.matchingCarryoverIds.length} Matching Item(s)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Checklist Items (Native Accessible Checkboxes) */}
            <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
              {totalItems === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center space-y-2 text-xs text-slate-600">
                  <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="font-semibold text-slate-800">
                    No submission requirements identified in this analysis
                  </p>
                  <p className="text-[11px] text-slate-500">
                    The analysis for {activeAnalysis.documentName} did not extract required documents or actionable submission clauses. Review the original tender document manually.
                  </p>
                </div>
              ) : (
                checklist.items.map((item, idx) => {
                  const isChecked = checkedIds.includes(item.id);
                  const checkboxId = `${baseId}-item-${idx}`;
                  return (
                    <label
                      key={item.id}
                      htmlFor={checkboxId}
                      className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-3 select-none ${
                        isChecked
                          ? "bg-emerald-50/60 border-emerald-200 text-slate-900"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggle(item.id)}
                        className="sr-only peer"
                      />
                      <span
                        aria-hidden="true"
                        className="mt-0.5 text-emerald-600 shrink-0 rounded peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 fill-emerald-600 text-white" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </span>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`font-semibold ${
                              isChecked
                                ? "line-through text-slate-500"
                                : "text-slate-900"
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600 border border-slate-200">
                            {item.category}
                          </span>
                          {renderRequirementStatusBadge(item.requirementStatus)}
                        </div>
                        <p className="text-slate-600 text-[11px] leading-relaxed">
                          {item.description}
                        </p>
                        {item.sourceReference && (
                          <p className="font-mono text-[10px] text-slate-500">
                            Source: {item.sourceReference}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                {totalItems > 0 && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Checklist</span>
                  </button>
                )}
                {checkedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleStartFresh}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-700 font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded px-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Checks</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
