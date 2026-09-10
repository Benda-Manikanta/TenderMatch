"use client";

import React, { useState } from "react";
import { Tender } from "@/types";
import {
  X,
  CheckSquare,
  Square,
  Printer,
} from "lucide-react";

interface ChecklistModalProps {
  tender: Tender;
  isOpen: boolean;
  onClose: () => void;
}

interface ChecklistItem {
  id: string;
  category: "Technical Bid" | "Financial Bid" | "Statutory & Compliance";
  title: string;
  description: string;
  mandatory: boolean;
}

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  {
    id: "c-1",
    category: "Statutory & Compliance",
    title: "GST Registration Certificate & Latest GSTR-3B Return",
    description: "Valid GSTIN document matching registered entity name",
    mandatory: true,
  },
  {
    id: "c-2",
    category: "Statutory & Compliance",
    title: "MSME / Udyam Certificate or EMD Proof",
    description: "Original Bank Guarantee, FDR, or valid MSME certificate for EMD waiver",
    mandatory: true,
  },
  {
    id: "c-3",
    category: "Statutory & Compliance",
    title: "CA-Certified Turnover Certificate with UDIN",
    description: "Audited profit and loss statements across last 3 financial years",
    mandatory: true,
  },
  {
    id: "c-4",
    category: "Statutory & Compliance",
    title: "Non-Blacklisting Undertaking on Stamp Paper",
    description: "Notarized affidavit declaring entity has not been debarred by any PSU/Govt department",
    mandatory: true,
  },
  {
    id: "c-5",
    category: "Technical Bid",
    title: "Work Completion Certificates / Client Testimonials",
    description: "Proof of executing projects meeting minimum value threshold within last 5 years",
    mandatory: true,
  },
  {
    id: "c-6",
    category: "Technical Bid",
    title: "Power of Attorney (PoA) / Board Resolution",
    description: "Authorizing the digital signature signatory to submit tender responses",
    mandatory: true,
  },
  {
    id: "c-7",
    category: "Technical Bid",
    title: "Technical Compliance Matrix & Datasheets",
    description: "Clause-by-clause compliance statement on bidder's official letterhead",
    mandatory: true,
  },
  {
    id: "c-8",
    category: "Financial Bid",
    title: "Duly Filled Bill of Quantities (BoQ) Template",
    description: "Item-rate or percentage breakdown uploaded into designated encrypted envelope",
    mandatory: true,
  },
];

export function ChecklistModal({
  tender,
  isOpen,
  onClose,
}: ChecklistModalProps) {
  const [checkedIds, setCheckedIds] = useState<string[]>(["c-1", "c-2"]);

  if (!isOpen) return null;

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const progress = Math.round((checkedIds.length / DEFAULT_CHECKLIST.length) * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
              <CheckSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                Submission & Compliance Checklist
              </h3>
              <p className="text-xs text-slate-400">
                Mandatory Documentation for Bid Submission
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tender Context & Progress Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 truncate max-w-md">
              {tender.title}
            </p>
            <p className="text-[11px] text-slate-500 font-mono">
              {tender.tenderNumber} • Closes: {tender.closingDate}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <span className="text-xs font-bold text-slate-800">{progress}% Ready</span>
              <span className="text-[10px] text-slate-500 block">
                {checkedIds.length} of {DEFAULT_CHECKLIST.length} completed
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

        {/* Checklist items */}
        <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
          {DEFAULT_CHECKLIST.map((item) => {
            const isChecked = checkedIds.includes(item.id);
            return (
              <div
                key={item.id}
                onClick={() => toggleCheck(item.id)}
                className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-3 ${
                  isChecked
                    ? "bg-emerald-50/60 border-emerald-200 text-slate-900"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <button
                  type="button"
                  className="mt-0.5 text-emerald-600 shrink-0"
                  aria-label={isChecked ? "Mark incomplete" : "Mark complete"}
                >
                  {isChecked ? (
                    <CheckSquare className="w-4 h-4 fill-emerald-600 text-white" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-semibold ${isChecked ? "line-through text-slate-500" : "text-slate-900"}`}>
                      {item.title}
                    </span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-slate-600 border border-slate-200">
                      {item.category}
                    </span>
                    {item.mandatory && (
                      <span className="text-[10px] text-rose-600 font-semibold">
                        Mandatory
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500 text-[11px] mt-0.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-medium"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Checklist</span>
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
