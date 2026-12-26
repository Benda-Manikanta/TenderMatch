"use client";

import React, { useState, useRef, useEffect, useId } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useProfile } from "@/lib/storage";
import { saveStoredAnalysis } from "@/lib/analysisStorage";
import { ProviderInfo, ProviderStatusInfo } from "@/lib/ai/types";
import {
  formatFileSize,
  MAX_PDF_FILE_SIZE_MB,
  validatePdfFileClient,
} from "@/lib/document/pdfValidator";
import { TenderDocumentAnalysis } from "@/types";
import {
  UploadCloud,
  FileText,
  Trash2,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Shield,
  Loader2,
  ArrowRight,
  Info,
  XCircle,
} from "lucide-react";

const CLIENT_UPLOAD_TIMEOUT_MS = 95000;

interface DocumentUploadSectionProps {
  tenderId: string;
  tenderTitle: string;
  providerStatus?: ProviderStatusInfo;
}

type UploadProcessingStage =
  | "idle"
  | "validating"
  | "uploading"
  | "extracting"
  | "analyzing"
  | "completed"
  | "failed";

interface StreamEventPayload {
  stage?: string;
  success?: boolean;
  code?: string;
  status?: number;
  analysis?: TenderDocumentAnalysis;
  providerInfo?: ProviderInfo;
  error?: string;
}

const DEFAULT_PROVIDER_STATUS: ProviderStatusInfo = {
  mode: "mock",
  status: "demo",
  providerName: "MockDocumentAnalysisProvider",
  label: "Demo Analysis Mode (Mock Provider)",
  description:
    "Uploaded PDF readability is validated locally, and structured tender requirements are simulated from demonstration templates.",
  canUseExplicitDemo: true,
};

export function DocumentUploadSection({
  tenderId,
  tenderTitle,
  providerStatus = DEFAULT_PROVIDER_STATUS,
}: DocumentUploadSectionProps) {
  const router = useRouter();
  const profile = useProfile();
  const demoToggleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  const [selectedFileObj, setSelectedFileObj] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    sizeFormatted: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [lastErrorCode, setLastErrorCode] = useState<string>("");
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [stage, setStage] = useState<UploadProcessingStage>("idle");
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [explicitDemoOptIn, setExplicitDemoOptIn] = useState<boolean>(false);

  const isProcessing =
    stage === "validating" ||
    stage === "uploading" ||
    stage === "extracting" ||
    stage === "analyzing" ||
    stage === "completed";

  useEffect(() => {
    return () => {
      if (xhrRef.current) {
        xhrRef.current.abort();
        xhrRef.current = null;
      }
      isSubmittingRef.current = false;
    };
  }, []);

  const resetFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const validateAndSetFile = async (file: File) => {
    if (isSubmittingRef.current || isProcessing) return;

    setErrorMsg("");
    setLastErrorCode("");
    setStage("validating");
    setUploadPercent(null);

    const validation = await validatePdfFileClient(file);
    if (!validation.valid) {
      setErrorMsg(validation.error || "Invalid PDF file.");
      setLastErrorCode(validation.code || "");
      setSelectedFile(null);
      setSelectedFileObj(null);
      setStage("failed");
      resetFileInput();
      return;
    }

    setSelectedFileObj(file);
    setSelectedFile({
      name: file.name,
      sizeFormatted: formatFileSize(file.size),
    });
    setStage("idle");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      void validateAndSetFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isProcessing) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      void validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    if (isProcessing) return;
    setSelectedFile(null);
    setSelectedFileObj(null);
    setErrorMsg("");
    setLastErrorCode("");
    setStage("idle");
    setUploadPercent(null);
    resetFileInput();
  };

  const finishWithAnalysis = (
    analysis: TenderDocumentAnalysis,
    fileName: string,
    providerInfo?: ProviderInfo
  ) => {
    setStage("completed");
    try {
      saveStoredAnalysis({
        tenderId,
        analysis,
        providerInfo,
        profile,
      });
    } catch (storageErr) {
      console.warn("Could not persist analysis result:", storageErr);
    }
    const encodedName = encodeURIComponent(fileName);
    router.push(`/tenders/${tenderId}/analysis?doc=${encodedName}`);
  };

  const failUpload = (message: string, code = "") => {
    isSubmittingRef.current = false;
    if (xhrRef.current) {
      xhrRef.current.onload = null;
      xhrRef.current.onprogress = null;
      xhrRef.current.onerror = null;
      xhrRef.current.ontimeout = null;
      xhrRef.current.onabort = null;
      xhrRef.current.upload.onprogress = null;
      xhrRef.current.upload.onload = null;
    }
    xhrRef.current = null;
    setStage("failed");
    setUploadPercent(null);
    setErrorMsg(message);
    setLastErrorCode(code);
  };

  const handleCancelAnalysis = () => {
    if (!xhrRef.current) return;
    xhrRef.current.abort();
  };

  const startAnalysis = async (forceExplicitDemo = false) => {
    if (!selectedFileObj || !selectedFile) return;
    if (isSubmittingRef.current || isProcessing) return;

    isSubmittingRef.current = true;
    setErrorMsg("");
    setLastErrorCode("");
    setStage("validating");
    setUploadPercent(null);

    const preflight = await validatePdfFileClient(selectedFileObj);
    if (!preflight.valid) {
      failUpload(
        preflight.error || "Selected file failed PDF validation.",
        preflight.code || ""
      );
      return;
    }

    const useDemoFlag =
      (forceExplicitDemo || explicitDemoOptIn) && providerStatus.canUseExplicitDemo;

    const formData = new FormData();
    formData.append("file", selectedFileObj);
    formData.append("tenderId", tenderId);
    if (profile) {
      formData.append("companyProfile", JSON.stringify(profile));
    }
    if (useDemoFlag) {
      formData.append("demoMode", "true");
    }
    formData.append(
      "metadata",
      JSON.stringify({
        tenderTitle,
        uploadedAt: new Date().toISOString(),
      })
    );

    setStage("uploading");
    setUploadPercent(0);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;

    let processedChars = 0;
    let settled = false;

    const handleStreamEvent = (event: StreamEventPayload) => {
      if (settled) return;

      if (event.stage === "extracting") {
        setStage("extracting");
      } else if (event.stage === "analyzing") {
        setStage("analyzing");
      } else if (event.stage === "completed" && event.analysis) {
        settled = true;
        isSubmittingRef.current = false;
        xhrRef.current = null;
        finishWithAnalysis(event.analysis, selectedFile.name, event.providerInfo);
      } else if (event.stage === "failed") {
        settled = true;
        failUpload(
          event.error || "Document analysis failed. Please try again.",
          event.code || ""
        );
      }
    };

    const consumeNdjsonLines = (flushRemainder: boolean) => {
      const responseText = xhr.responseText || "";
      if (responseText.length <= processedChars && !flushRemainder) return;

      const chunk = responseText.slice(processedChars);
      const lines = chunk.split("\n");
      const completeLines = flushRemainder ? lines : lines.slice(0, -1);

      if (flushRemainder) {
        processedChars = responseText.length;
      } else {
        const trailing = lines[lines.length - 1] || "";
        processedChars = responseText.length - trailing.length;
      }

      for (const line of completeLines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as StreamEventPayload;
          handleStreamEvent(parsed);
        } catch {
          // Ignore partial or non-JSON line
        }
      }
    };

    xhr.upload.onprogress = (event) => {
      if (settled) return;
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        setUploadPercent(pct);
      }
    };

    xhr.upload.onload = () => {
      if (settled) return;
      setUploadPercent(100);
      setStage((prev) => (prev === "uploading" ? "extracting" : prev));
    };

    xhr.onprogress = () => {
      const contentType = xhr.getResponseHeader("content-type") || "";
      if (contentType.includes("application/x-ndjson")) {
        consumeNdjsonLines(false);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      const contentType = xhr.getResponseHeader("content-type") || "";

      if (contentType.includes("application/x-ndjson") && xhr.status >= 200 && xhr.status < 300) {
        consumeNdjsonLines(true);
        if (!settled) {
          failUpload("Analysis stream ended unexpectedly before completion. Please try again.");
        }
        return;
      }

      let payload: {
        error?: string;
        message?: string;
        code?: string;
        analysis?: TenderDocumentAnalysis;
        providerInfo?: ProviderInfo;
      } = {};
      try {
        payload = JSON.parse(xhr.responseText || "{}");
      } catch {
        // Fallback if non-JSON response
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload.analysis) {
        settled = true;
        isSubmittingRef.current = false;
        xhrRef.current = null;
        finishWithAnalysis(payload.analysis, selectedFile.name, payload.providerInfo);
        return;
      }

      settled = true;
      failUpload(
        payload.error ||
          payload.message ||
          `Document upload failed (HTTP ${xhr.status}). Please verify the PDF and try again.`,
        payload.code || ""
      );
    };

    xhr.onerror = () => {
      if (settled) return;
      settled = true;
      failUpload(
        "Network error while uploading the document. Check your connection and try again."
      );
    };

    xhr.ontimeout = () => {
      if (settled) return;
      settled = true;
      failUpload(
        "The upload and analysis request exceeded the 95-second timeout budget. Try uploading a smaller PDF or retry.",
        "CLIENT_TIMEOUT"
      );
    };

    xhr.onabort = () => {
      if (settled) return;
      settled = true;
      failUpload(
        "Document upload and analysis was cancelled. You can retry whenever ready.",
        "REQUEST_CANCELLED"
      );
    };

    xhr.open("POST", "/api/analyze-tender");
    xhr.setRequestHeader("Accept", "application/x-ndjson, application/json");
    xhr.timeout = CLIENT_UPLOAD_TIMEOUT_MS;
    xhr.send(formData);
  };

  const renderProviderStatusBanner = () => {
    const toneMap = {
      live_ready: {
        wrap: "bg-emerald-50/70 border-emerald-200 text-emerald-950",
        dot: "bg-emerald-500",
        badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
        badgeText: "Live AI Ready",
      },
      demo: {
        wrap: "bg-amber-50/70 border-amber-200 text-amber-950",
        dot: "bg-amber-500",
        badge: "bg-amber-100 text-amber-900 border-amber-200",
        badgeText: "Demo Mode",
      },
      unconfigured: {
        wrap: "bg-rose-50/70 border-rose-200 text-rose-950",
        dot: "bg-rose-500",
        badge: "bg-rose-100 text-rose-800 border-rose-200",
        badgeText: "AI Unconfigured",
      },
    }[providerStatus.status];

    return (
      <div className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${toneMap.wrap}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <span className={`w-2 h-2 rounded-full shrink-0 ${toneMap.dot}`} />
            <span>Active Analyzer Mode: {providerStatus.label}</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${toneMap.badge}`}
          >
            {toneMap.badgeText}
          </span>
        </div>

        <p className="text-[11px] leading-relaxed opacity-90">
          {providerStatus.description} Note: Scanned image-only PDFs without embedded selectable text cannot be processed (OCR is not enabled).
        </p>

        {providerStatus.status === "unconfigured" && providerStatus.canUseExplicitDemo && (
          <label
            htmlFor={demoToggleId}
            className="flex items-start gap-2 pt-1 cursor-pointer select-none text-[11px] font-semibold"
          >
            <input
              id={demoToggleId}
              type="checkbox"
              checked={explicitDemoOptIn}
              onChange={(e) => setExplicitDemoOptIn(e.target.checked)}
              className="mt-0.5 rounded border-slate-400 text-blue-600 focus:ring-blue-500"
            />
            <span>
              Run explicit demo preview (uses simulated tender templates after verifying PDF text readability instead of failing with HTTP 503).
            </span>
          </label>
        )}
      </div>
    );
  };

  const renderProgressTracker = () => {
    const steps: Array<{
      id: "uploading" | "extracting" | "analyzing" | "completed";
      label: string;
    }> = [
      {
        id: "uploading",
        label:
          stage === "uploading" && uploadPercent !== null
            ? `Uploading document (${uploadPercent}%)`
            : "Uploading document",
      },
      { id: "extracting", label: "Validating PDF structure & reading text layer" },
      { id: "analyzing", label: "Analyzing tender requirements" },
      { id: "completed", label: "Analysis completed — preparing results" },
    ];

    const stageOrder: Record<UploadProcessingStage, number> = {
      idle: -1,
      failed: -1,
      validating: 0,
      uploading: 0,
      extracting: 1,
      analyzing: 2,
      completed: 3,
    };

    const currentIndex = stageOrder[stage];

    return (
      <div className="p-8 rounded-2xl bg-slate-900 text-white space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {stage === "completed" ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
            ) : (
              <Loader2 className="w-6 h-6 text-blue-400 animate-spin shrink-0" />
            )}
            <div>
              <h3 className="text-base font-bold text-white">
                {stage === "validating" && "Validating PDF file..."}
                {stage === "uploading" &&
                  (uploadPercent !== null
                    ? `Uploading tender document (${uploadPercent}%)...`
                    : "Uploading tender document...")}
                {stage === "extracting" && "Extracting text from PDF..."}
                {stage === "analyzing" && "Analyzing tender requirements..."}
                {stage === "completed" && "Analysis completed!"}
              </h3>
              <p className="text-xs text-slate-400">{selectedFile?.name}</p>
            </div>
          </div>

          {stage !== "completed" && (
            <button
              type="button"
              onClick={handleCancelAnalysis}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          )}
        </div>

        {/* Genuine byte-level upload progress bar when uploading */}
        {stage === "uploading" && uploadPercent !== null && (
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-blue-500 h-full transition-all duration-150"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        )}

        <div className="space-y-3 pt-1 text-xs">
          {steps.map((step, idx) => {
            const isDone = currentIndex > idx || stage === "completed";
            const isActive = currentIndex === idx && stage !== "completed";

            return (
              <div key={step.id} className="flex items-center gap-2.5">
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : isActive ? (
                  <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
                ) : (
                  <div className="w-4 h-4 rounded-full border border-slate-600 shrink-0" />
                )}
                <span
                  className={
                    isDone || isActive
                      ? "text-slate-200 font-medium"
                      : "text-slate-500"
                  }
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
      {/* Section Header */}
      <div className="border-b border-slate-100 pb-4 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
          <FileText className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Analyze Tender Document
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Upload the official tender document for{" "}
            <span className="font-semibold text-slate-800">{tenderTitle}</span>{" "}
            to identify eligibility requirements, important conditions, and documents you may need before bidding.
          </p>
        </div>
      </div>

      {/* Explicit Server Mode Status Banner */}
      {renderProviderStatusBanner()}

      {/* Missing Company Profile Guest Mode Notice */}
      {!profile && (
        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              No company profile configured — uploading in guest mode
            </p>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              We will extract requirements from your PDF, and profile comparison fields will remain marked as unavailable until you{" "}
              <Link href="/profile" className="underline font-semibold text-amber-950">
                set up your company profile
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      {/* Upload Box / Progress View */}
      {!isProcessing ? (
        <div className="space-y-4">
          {!selectedFile ? (
            /* Drag & Drop Area */
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label="Upload tender PDF file"
              className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isDragging
                  ? "border-blue-500 bg-blue-50/70 scale-[1.005]"
                  : "border-slate-300 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-400"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="hidden"
                id="tender-pdf-upload"
              />

              <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
                <UploadCloud className="w-7 h-7" />
              </div>

              <h3 className="text-base font-bold text-slate-800">
                Drag & drop your tender PDF here
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                or{" "}
                <span className="text-blue-600 font-semibold underline">
                  choose a PDF from your computer
                </span>
              </p>

              <div className="flex items-center justify-center gap-4 text-[11px] text-slate-400 mt-4 font-medium">
                <span>Text-based PDF files only</span>
                <span>•</span>
                <span>Maximum {MAX_PDF_FILE_SIZE_MB} MB</span>
                <span>•</span>
                <span>NIT / RFP / BOQ specifications</span>
              </div>
            </div>
          ) : (
            /* File Selected Card */
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 truncate max-w-sm">
                      {selectedFile.name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                      PDF
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    File size: {selectedFile.sizeFormatted} • Ready for analysis
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  disabled={isProcessing}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-600 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>

                <button
                  type="button"
                  onClick={() => void startAnalysis(false)}
                  disabled={isProcessing}
                  className="px-5 py-2 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>{stage === "failed" ? "Retry Analysis" : "Analyze Document"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Validation / Processing Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{errorMsg}</span>
              </div>

              {lastErrorCode === "AI_SERVICE_UNAVAILABLE" &&
                providerStatus.canUseExplicitDemo &&
                selectedFileObj && (
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => {
                        setExplicitDemoOptIn(true);
                        void startAnalysis(true);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      Run Explicit Demo Preview (Mock Data)
                    </button>
                  </div>
                )}
            </div>
          )}

          {/* Privacy & Provider Data Handling Disclaimer */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <div className="flex items-center gap-2 text-slate-700 font-semibold">
              <Shield className="w-3.5 h-3.5 text-blue-600" />
              <span>Document Processing & Privacy Notice</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              When live AI analysis is enabled, extracted PDF text is sent to the configured AI provider. Review data-handling terms before uploading confidential documents. Uploaded files are processed in memory and not stored on the server.
            </p>
          </div>
        </div>
      ) : (
        renderProgressTracker()
      )}
    </section>
  );
}
