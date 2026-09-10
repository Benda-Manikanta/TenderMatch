"use client";

import React, { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useProfile } from "@/lib/storage";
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
} from "lucide-react";

interface DocumentUploadSectionProps {
  tenderId: string;
  tenderTitle: string;
}

export function DocumentUploadSection({
  tenderId,
  tenderTitle,
}: DocumentUploadSectionProps) {
  const router = useRouter();
  const profile = useProfile();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFileObj, setSelectedFileObj] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    sizeFormatted: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progressStep, setProgressStep] = useState<number>(0);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const validateAndSetFile = (file: File) => {
    setErrorMsg("");

    // Check if PDF
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setErrorMsg("Please upload a PDF file.");
      setSelectedFile(null);
      return;
    }

    // Check size limit: 20 MB = 20 * 1024 * 1024 bytes
    const MAX_SIZE = 20 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      setErrorMsg("This file is larger than 20 MB.");
      setSelectedFile(null);
      setSelectedFileObj(null);
      return;
    }

    setSelectedFileObj(file);
    setSelectedFile({
      name: file.name,
      sizeFormatted: formatFileSize(file.size),
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setSelectedFileObj(null);
    setErrorMsg("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleStartAnalysis = async () => {
    if (!selectedFileObj || !selectedFile) return;

    setIsAnalyzing(true);
    setErrorMsg("");
    setProgressStep(1); // "Uploading document"

    // Honest progression timers while network request executes
    const t2 = setTimeout(() => setProgressStep(2), 350); // "Preparing document"
    const t3 = setTimeout(() => setProgressStep(3), 750); // "Analyzing tender requirements"
    const t4 = setTimeout(() => setProgressStep(4), 1150); // "Comparing with company profile"

    try {
      const formData = new FormData();
      formData.append("file", selectedFileObj);
      formData.append("tenderId", tenderId);
      formData.append("companyProfile", JSON.stringify(profile));
      formData.append(
        "metadata",
        JSON.stringify({
          tenderTitle,
          uploadedAt: new Date().toISOString(),
        })
      );

      const response = await fetch("/api/analyze-tender", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        clearTimeout(t2);
        clearTimeout(t3);
        clearTimeout(t4);
        let errorData: { error?: string; message?: string } = {};
        try {
          errorData = await response.json();
        } catch {
          // fallback
        }
        throw new Error(
          errorData.error || errorData.message || `Upload failed with HTTP ${response.status}`
        );
      }

      const result = await response.json();

      // Step 5: Preparing review summary
      setProgressStep(5);

      // Cache server analysis result in sessionStorage for the analysis view
      if (result.analysis) {
        try {
          sessionStorage.setItem(
            `tender_analysis_${tenderId}`,
            JSON.stringify(result.analysis)
          );
        } catch (storageErr) {
          console.warn("Could not cache analysis to sessionStorage:", storageErr);
        }
      }

      // Allow brief moment for user to see completed checklist
      setTimeout(() => {
        const encodedName = encodeURIComponent(selectedFile.name);
        router.push(`/tenders/${tenderId}/analysis?doc=${encodedName}`);
      }, 450);
    } catch (err: unknown) {
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      setIsAnalyzing(false);
      setProgressStep(0);
      const msg = err instanceof Error ? err.message : "Document analysis failed. Please try again.";
      setErrorMsg(msg);
    }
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
            Upload the official tender document for <span className="font-semibold text-slate-800">{tenderTitle}</span> to identify eligibility requirements, important conditions, and documents you may need before bidding.
          </p>
        </div>
      </div>

      {/* Upload Box / Progress View */}
      {!isAnalyzing ? (
        <div className="space-y-4">
          {!selectedFile ? (
            /* Drag & Drop Area */
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-all duration-200 ${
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
                or <span className="text-blue-600 font-semibold underline">choose a PDF from your computer</span>
              </p>

              <div className="flex items-center justify-center gap-4 text-[11px] text-slate-400 mt-4 font-medium">
                <span>PDF files only</span>
                <span>•</span>
                <span>Maximum 20 MB</span>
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

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-600 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>

                <button
                  type="button"
                  onClick={handleStartAnalysis}
                  className="px-5 py-2 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Analyze Document</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Validation Error Banner */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold">{errorMsg}</span>
            </div>
          )}

          {/* Privacy & Provider Data Handling Disclaimer */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <div className="flex items-center gap-2 text-slate-700 font-semibold">
              <Shield className="w-3.5 h-3.5 text-blue-600" />
              <span>Document Processing & Privacy Notice</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              When live AI analysis is enabled, document processing is performed by the configured AI provider. Review the provider&apos;s data-handling terms before uploading confidential documents. During prototype mode, demo analysis runs locally with in-memory processing. Uploaded files are not permanently stored.
            </p>
          </div>
        </div>
      ) : (
        /* Progress Interface */
        <div className="p-8 rounded-2xl bg-slate-900 text-white space-y-6">
          <div className="flex items-center gap-3">
            <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
            <div>
              <h3 className="text-base font-bold text-white">
                Analyzing tender document...
              </h3>
              <p className="text-xs text-slate-400">
                {selectedFile?.name}
              </p>
            </div>
          </div>

          {/* Step-by-step progress list */}
          <div className="space-y-3 pt-2 text-xs">
            <div className="flex items-center gap-2.5">
              {progressStep >= 1 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <div className="w-4 h-4 rounded-full border border-slate-600" />
              )}
              <span className={progressStep >= 1 ? "text-slate-200 font-medium" : "text-slate-500"}>
                Uploading document
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {progressStep >= 2 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : progressStep === 1 ? (
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-400 animate-pulse" />
              ) : (
                <div className="w-4 h-4 rounded-full border border-slate-600" />
              )}
              <span className={progressStep >= 2 ? "text-slate-200 font-medium" : "text-slate-500"}>
                Preparing document
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {progressStep >= 3 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : progressStep === 2 ? (
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-400 animate-pulse" />
              ) : (
                <div className="w-4 h-4 rounded-full border border-slate-600" />
              )}
              <span className={progressStep >= 3 ? "text-slate-200 font-medium" : "text-slate-500"}>
                Analyzing tender requirements
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {progressStep >= 4 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : progressStep === 3 ? (
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-400 animate-pulse" />
              ) : (
                <div className="w-4 h-4 rounded-full border border-slate-600" />
              )}
              <span className={progressStep >= 4 ? "text-slate-200 font-medium" : "text-slate-500"}>
                Comparing with company profile
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {progressStep >= 5 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : progressStep === 4 ? (
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-400 animate-pulse" />
              ) : (
                <div className="w-4 h-4 rounded-full border border-slate-600" />
              )}
              <span className={progressStep >= 5 ? "text-slate-200 font-medium" : "text-slate-500"}>
                Preparing review summary
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
