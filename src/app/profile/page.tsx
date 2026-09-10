import React from "react";
import { CompanyProfileForm } from "@/components/CompanyProfileForm";
import { Building2 } from "lucide-react";

export const metadata = {
  title: "Company Profile Onboarding | TenderMatch",
  description:
    "Set up your company profile to discover matching government and public-sector tenders.",
};

export default function ProfilePage() {
  return (
    <div className="bg-slate-50 min-h-screen py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
            <Building2 className="w-3.5 h-3.5" />
            <span>Step 1: Company Profile Setup</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Tell Us About Your Business
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            TenderMatch uses your company profile to filter out irrelevant bids and automatically evaluate preliminary eligibility criteria.
          </p>
        </div>

        {/* Form Container */}
        <CompanyProfileForm />
      </div>
    </div>
  );
}
