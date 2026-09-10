"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CompanyProfile,
  IndustryType,
  TurnoverRange,
  ExperienceRange,
} from "@/types";
import { getStoredProfile, saveStoredProfile } from "@/lib/storage";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";
import {
  Building2,
  Briefcase,
  MapPin,
  IndianRupee,
  Award,
  ArrowRight,
  Sparkles,
  Check,
} from "lucide-react";

const INDUSTRIES: IndustryType[] = [
  "IT & Software",
  "Construction",
  "Engineering",
  "Electrical",
  "Mechanical",
  "Manufacturing",
  "Consulting",
  "Logistics",
  "Healthcare",
  "Security",
  "Other",
];

const TURNOVER_RANGES: TurnoverRange[] = [
  "Under ₹50 Lakhs",
  "₹50 Lakhs - ₹1 Crore",
  "₹1 Crore - ₹5 Crore",
  "₹5 Crore - ₹15 Crore",
  "₹15 Crore - ₹50 Crore",
  "Above ₹50 Crore",
];

const EXPERIENCE_RANGES: ExperienceRange[] = [
  "Less than 1 year",
  "1 - 3 years",
  "3 - 5 years",
  "5 - 10 years",
  "More than 10 years",
];

const EMPLOYEE_RANGES = [
  "1 - 10 employees",
  "11 - 25 employees",
  "25 - 50 employees",
  "51 - 200 employees",
  "201 - 500 employees",
  "500+ employees",
];

const POPULAR_STATES = [
  "Pan-India",
  "Maharashtra",
  "Delhi NCR",
  "Karnataka",
  "Gujarat",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Rajasthan",
  "Madhya Pradesh",
  "Haryana",
];

const COMMON_CERTIFICATIONS = [
  "MSME / Udyam",
  "GST Registered",
  "ISO 9001:2015",
  "Startup India (DPIIT)",
  "GeM Registered Seller",
  "Class 1 Contractor",
  "ISO 27001",
  "CMMI Level 3+",
  "NSIC Registration",
];

const INITIAL_STATE: CompanyProfile = {
  companyName: "",
  industry: "IT & Software",
  businessLocation: "",
  annualTurnover: "₹1 Crore - ₹5 Crore",
  yearsInBusiness: "3 - 5 years",
  employeeCount: "11 - 25 employees",
  servicesOffered: "",
  operatingStates: ["Pan-India"],
  certifications: ["GST Registered"],
  companyDescription: "",
};

export function CompanyProfileForm() {
  const router = useRouter();

  const [formData, setFormData] = useState<CompanyProfile>(INITIAL_STATE);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const existing = getStoredProfile();
    if (existing) {
      // Use setTimeout or requestAnimationFrame to defer state update outside of synchronous mount
      const timer = setTimeout(() => setFormData(existing), 0);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleStateToggle = (state: string) => {
    setFormData((prev) => {
      const exists = prev.operatingStates.includes(state);
      return {
        ...prev,
        operatingStates: exists
          ? prev.operatingStates.filter((s) => s !== state)
          : [...prev.operatingStates, state],
      };
    });
  };

  const handleCertToggle = (cert: string) => {
    setFormData((prev) => {
      const exists = prev.certifications.includes(cert);
      return {
        ...prev,
        certifications: exists
          ? prev.certifications.filter((c) => c !== cert)
          : [...prev.certifications, cert],
      };
    });
  };

  const handleFillSample = () => {
    setFormData(DEFAULT_COMPANY_PROFILE);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Save profile locally
    saveStoredProfile(formData);
    setSuccessMessage("Profile saved successfully! Finding matching tenders...");

    setTimeout(() => {
      router.push("/dashboard");
    }, 600);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Quick Autofill Helper Banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Want to test immediately? Auto-fill with a realistic Indian IT & Cloud SME profile.
          </span>
        </div>
        <button
          type="button"
          onClick={handleFillSample}
          className="self-start sm:self-center px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 shadow-sm transition-colors whitespace-nowrap"
        >
          Auto-Fill Sample Data
        </button>
      </div>

      {/* Section 1: Business Identity */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-blue-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Business Identity & Primary Domain
            </h2>
            <p className="text-xs text-slate-500">
              Basic registration details used to identify qualifying procurement codes
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Company Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Registered Company / Firm Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Apex Cloud Technologies Pvt Ltd"
              value={formData.companyName}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 placeholder:text-slate-400"
            />
          </div>

          {/* Industry */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Primary Industry / Sector <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.industry}
              onChange={(e) =>
                setFormData({ ...formData, industry: e.target.value as IndustryType })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
            >
              {INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>

          {/* Business Location */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Headquarters / Registered City & State <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                required
                placeholder="e.g. Pune, Maharashtra or Bengaluru, Karnataka"
                value={formData.businessLocation}
                onChange={(e) =>
                  setFormData({ ...formData, businessLocation: e.target.value })
                }
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 placeholder:text-slate-400"
              />
              <MapPin className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
            </div>
          </div>

          {/* Years in Business */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Years in Business <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.yearsInBusiness}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  yearsInBusiness: e.target.value as ExperienceRange,
                })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
            >
              {EXPERIENCE_RANGES.map((exp) => (
                <option key={exp} value={exp}>
                  {exp}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 2: Financials & Capacity */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <IndianRupee className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Financial Scale & Team Capacity
            </h2>
            <p className="text-xs text-slate-500">
              Used to match minimum average turnover and execution thresholds
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Annual Turnover */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Annual Turnover Range (Avg Last 3 Years) <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.annualTurnover}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  annualTurnover: e.target.value as TurnoverRange,
                })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
            >
              {TURNOVER_RANGES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {/* Number of Employees */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Team Size / Number of Employees
            </label>
            <select
              value={formData.employeeCount}
              onChange={(e) =>
                setFormData({ ...formData, employeeCount: e.target.value })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
            >
              {EMPLOYEE_RANGES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 3: Geographic Coverage & Statutory Registrations */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Award className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Operating Coverage & Registrations
            </h2>
            <p className="text-xs text-slate-500">
              Tender authorities often grant exemptions or mandate local site presence
            </p>
          </div>
        </div>

        {/* Operating States */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            States / Regions Where Company Can Execute Work
          </label>
          <div className="flex flex-wrap gap-2">
            {POPULAR_STATES.map((state) => {
              const selected = formData.operatingStates.includes(state);
              return (
                <button
                  type="button"
                  key={state}
                  onClick={() => handleStateToggle(state)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                    selected
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {state}
                </button>
              );
            })}
          </div>
        </div>

        {/* Certifications & Registrations */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            Government Registrations & Certifications Held
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {COMMON_CERTIFICATIONS.map((cert) => {
              const selected = formData.certifications.includes(cert);
              return (
                <label
                  key={cert}
                  onClick={() => handleCertToggle(cert)}
                  className={`flex items-center gap-2.5 p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                    selected
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                      selected
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </div>
                  <span>{cert}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 4: Capabilities & Brief Description */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Briefcase className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4. Products, Services & Profile Summary
            </h2>
            <p className="text-xs text-slate-500">
              Keywords used by the eligibility matcher to match tender scopes of work
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Key Services / Products Offered (Comma-separated or bullet points)
          </label>
          <textarea
            rows={3}
            placeholder="e.g. Cloud migration, Kubernetes deployment, CCTV surveillance, Solar PV installation, Civil road construction..."
            value={formData.servicesOffered}
            onChange={(e) =>
              setFormData({ ...formData, servicesOffered: e.target.value })
            }
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Short Company Description & Past Credentials
          </label>
          <textarea
            rows={3}
            placeholder="Provide a brief summary of past completed projects, client sectors, and core technical capabilities..."
            value={formData.companyDescription}
            onChange={(e) =>
              setFormData({ ...formData, companyDescription: e.target.value })
            }
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Submission CTA */}
      <div className="bg-slate-900 text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
        <div>
          <h3 className="text-base font-bold text-white">Ready to discover matching bids?</h3>
          <p className="text-xs text-slate-300 mt-0.5">
            Your profile is saved locally in your browser. We&apos;ll immediately calculate matching scores.
          </p>
          {successMessage && (
            <p className="text-xs text-emerald-400 font-semibold mt-2 animate-pulse">
              {successMessage}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold shadow-md transition-all whitespace-nowrap disabled:opacity-75 cursor-pointer"
        >
          <span>Find My Tenders</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
}
