"use client";

import React, { useState } from "react";
import { Tender } from "@/types";
import {
  X,
  UploadCloud,
  CheckCircle2,
  Cpu,
  Loader2,
  Info,
} from "lucide-react";

interface DocumentAnalysisModalProps {
  tender: Tender;
  isOpen: boolean;
  onClose: () => void;
}

export function DocumentAnalysisModal({
  tender,
  isOpen,
  onClose,
}: DocumentAnalysisModalProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);

  if (!isOpen) return null;

  const handleSimulateAnalysis = () => {
    setAnalyzing(true);
    setTimeout(() => {
      setAnalyzing(false);
      setAnalyzed(true);
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                AI Tender Document Analysis
              </h3>
              <p className="text-xs text-slate-400">
                Simulated Document Parser & Clause Extraction
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Prototype Notice */}
        <div className="bg-blue-50 border-b border-blue-100 px-6 py-2.5 flex items-center gap-2 text-xs text-blue-800">
          <Info className="w-4 h-4 shrink-0 text-blue-600" />
          <span>
            <strong>Experimental Preview:</strong> In the upcoming production release, uploading official PDF tender documents will trigger automated OCR, clause parsing, and disqualifier extraction.
          </span>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Selected Tender
            </span>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{tender.title}</p>
            <p className="text-xs text-slate-600 font-mono mt-0.5">{tender.tenderNumber}</p>
          </div>

          {!analyzed && !analyzing && (
            <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center bg-slate-50/60 hover:bg-slate-50 transition-colors space-y-3">
              <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Upload Official Tender Document (NIT / RFP / BOQ)
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Supported formats: PDF, DOCX up to 45 MB
                </p>
              </div>
              <button
                type="button"
                onClick={handleSimulateAnalysis}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all cursor-pointer"
              >
                Analyze Sample RFP PDF ({tender.tenderNumber.split("/").slice(-1)[0]}.pdf)
              </button>
            </div>
          )}

          {analyzing && (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                Parsing tender clauses and financial criteria...
              </p>
              <p className="text-xs text-slate-500">
                Extracting EMD terms, technical specifications, and submission deadlines
              </p>
            </div>
          )}

          {analyzed && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Document Parsing Completed</p>
                  <p className="text-emerald-800 mt-0.5">
                    Extracted 14 mandatory eligibility clauses and 6 critical risk factors from the tender specification.
                  </p>
                </div>
              </div>

              {/* Extracted Insights */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Key Clauses Extracted
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <span className="font-semibold text-slate-900 shrink-0">1. EMD Exemption:</span>
                    <span className="text-slate-600">
                      Clause 4.2 confirms that Micro & Small Enterprises (MSEs) registered with Udyam are 100% exempt from Earnest Money Deposit.
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <span className="font-semibold text-slate-900 shrink-0">2. Joint Ventures:</span>
                    <span className="text-slate-600">
                      Clause 8.1 allows consortiums of up to 2 entities, with lead bidder holding at least 51% equity share.
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <span className="font-semibold text-slate-900 shrink-0">3. Liquidated Damages:</span>
                    <span className="text-slate-600">
                      0.5% per week of delay subject to a maximum ceiling of 10% of overall contract value.
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2">
                    <span className="font-semibold text-slate-900 shrink-0">4. Payment Terms:</span>
                    <span className="text-slate-600">
                      Progressive milestone billing with 80% on delivery & site verification, 20% on final sign-off.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
