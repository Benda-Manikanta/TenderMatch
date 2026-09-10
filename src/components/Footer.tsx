import React from "react";
import Link from "next/link";
import { FileCheck2, ShieldAlert, ExternalLink } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-slate-950 text-slate-400 text-sm border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
          {/* Brand & Purpose */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <FileCheck2 className="w-4 h-4" />
              </div>
              <span className="text-white font-bold text-lg">
                Tender<span className="text-blue-400">Match</span>
              </span>
            </div>
            <p className="text-slate-300 text-sm font-medium">
              Find government tenders your business can actually bid for.
            </p>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed">
              TenderMatch is an experimental intelligent procurement discovery tool designed for Indian micro, small, medium, and enterprise businesses to assess qualifying criteria before spending resources on bid preparation.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-slate-900 border border-slate-800 text-xs text-amber-400">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Pilot MVP Prototype — Demo records enabled for user validation</span>
            </div>
          </div>

          {/* Quick Navigation */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200 mb-4">
              Platform
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home Overview
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-white transition-colors">
                  Matching Dashboard
                </Link>
              </li>
              <li>
                <Link href="/tenders" className="hover:text-white transition-colors">
                  All Tenders Directory
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-white transition-colors">
                  Company Profile & Qualifications
                </Link>
              </li>
            </ul>
          </div>

          {/* Public Procurement Portals */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200 mb-4">
              Official Indian Portals
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="https://gem.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <span>GeM (Government e-Marketplace)</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a
                  href="https://eprocure.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <span>CPPP (eprocure.gov.in)</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a
                  href="https://udyamregistration.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <span>Udyam MSME Registration</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a
                  href="https://msme.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <span>Ministry of MSME</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Legal Disclaimer Box */}
        <div className="pt-8 border-t border-slate-800 text-[11px] leading-relaxed text-slate-400 space-y-2">
          <p>
            <strong className="text-slate-300">Important Advisory & Notice:</strong> TenderMatch is an independent qualification analysis tool. TenderMatch does not represent or act on behalf of any government department, Public Sector Undertaking (PSU), or procurement authority. We do not guarantee tender eligibility, contract awards, tender wins, or regulatory outcomes. All tender participation decisions and document submissions must be independently verified against official Gazette notices and issuing authority bidding documents.
          </p>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-4 text-slate-400">
            <p>© {new Date().getFullYear()} TenderMatch Technologies. All rights reserved.</p>
            <div className="flex items-center gap-4 text-xs">
              <span>B2B Validation Release</span>
              <span>•</span>
              <span>Made for Indian Businesses</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
