"use client";

import React, { useState, useEffect, useId } from "react";
import { useRouter } from "next/navigation";
import {
  CompanyProfile,
  IndustryType,
  TurnoverRange,
  ExperienceRange,
} from "@/types";
import {
  clearStoredProfile,
  getStoredProfile,
  saveStoredProfile,
  useProfile,
} from "@/lib/storage";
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
  Plus,
  X,
  Trash2,
  AlertCircle,
  FolderKanban,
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

const SUGGESTED_CUSTOM_CERTIFICATIONS = [
  "ISO 14001",
  "ISO 45001",
  "ISO 13485",
  "STQC",
  "CDSCO",
  "DGCA",
  "IBR",
  "MNRE",
  "ARAI",
  "NABL",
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

interface FormErrors {
  companyName?: string;
  businessLocation?: string;
  largestProjectValueCrores?: string;
  completedSimilarProjectsCount?: string;
  netWorthCrores?: string;
  workingCapitalCrores?: string;
}

function hydrateFormState(existing: CompanyProfile): CompanyProfile {
  return {
    ...INITIAL_STATE,
    ...existing,
    operatingStates: Array.isArray(existing.operatingStates)
      ? existing.operatingStates
      : INITIAL_STATE.operatingStates,
    certifications: Array.isArray(existing.certifications)
      ? existing.certifications
      : INITIAL_STATE.certifications,
  };
}

function parseOptionalNumber(
  raw: string,
  options: { allowNegative?: boolean; integerOnly?: boolean; label: string }
): { ok: true; value: number | undefined } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { ok: false, error: `${options.label} must be a valid number.` };
  }
  if (!options.allowNegative && parsed < 0) {
    return { ok: false, error: `${options.label} cannot be negative.` };
  }
  if (options.integerOnly && !Number.isInteger(parsed)) {
    return { ok: false, error: `${options.label} must be a whole number.` };
  }
  return { ok: true, value: parsed };
}

export function CompanyProfileForm() {
  const router = useRouter();
  const baseId = useId();
  const storedProfile = useProfile();

  const [formData, setFormData] = useState<CompanyProfile>(INITIAL_STATE);
  const [largestProjectInput, setLargestProjectInput] = useState("");
  const [completedProjectsInput, setCompletedProjectsInput] = useState("");
  const [netWorthInput, setNetWorthInput] = useState("");
  const [workingCapitalInput, setWorkingCapitalInput] = useState("");
  const [customCertInput, setCustomCertInput] = useState("");
  const [customCertNotice, setCustomCertNotice] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const syncInputsFromProfile = (profile: CompanyProfile | null) => {
    if (!profile) {
      setFormData(INITIAL_STATE);
      setLargestProjectInput("");
      setCompletedProjectsInput("");
      setNetWorthInput("");
      setWorkingCapitalInput("");
      return;
    }

    const hydrated = hydrateFormState(profile);
    setFormData(hydrated);
    setLargestProjectInput(
      typeof hydrated.largestProjectValueCrores === "number"
        ? String(hydrated.largestProjectValueCrores)
        : ""
    );
    setCompletedProjectsInput(
      typeof hydrated.completedSimilarProjectsCount === "number"
        ? String(hydrated.completedSimilarProjectsCount)
        : ""
    );
    setNetWorthInput(
      typeof hydrated.netWorthCrores === "number"
        ? String(hydrated.netWorthCrores)
        : ""
    );
    setWorkingCapitalInput(
      typeof hydrated.workingCapitalCrores === "number"
        ? String(hydrated.workingCapitalCrores)
        : ""
    );
  };

  useEffect(() => {
    const existing = getStoredProfile();
    if (existing) {
      const timer = setTimeout(() => {
        syncInputsFromProfile(existing);
      }, 0);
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

  const addCustomCertification = (rawValue: string) => {
    const cleaned = rawValue.trim().replace(/\s+/g, " ");
    setCustomCertNotice("");
    if (!cleaned) {
      setCustomCertNotice("Enter a certification name before adding.");
      return;
    }
    if (cleaned.length > 80) {
      setCustomCertNotice("Certification name must be 80 characters or fewer.");
      return;
    }
    const alreadyExists = formData.certifications.some(
      (c) => c.toLowerCase() === cleaned.toLowerCase()
    );
    if (alreadyExists) {
      setCustomCertNotice(`"${cleaned}" is already added.`);
      setCustomCertInput("");
      return;
    }

    setFormData((prev) => ({
      ...prev,
      certifications: [...prev.certifications, cleaned],
    }));
    setCustomCertInput("");
  };

  const handleFillSample = () => {
    setErrors({});
    setSuccessMessage("");
    setShowClearConfirm(false);
    syncInputsFromProfile({
      ...DEFAULT_COMPANY_PROFILE,
      largestProjectValueCrores: 2.5,
      completedSimilarProjectsCount: 4,
      hasGovtOrPsuExperience: true,
      relevantProjectExperience:
        "Executed MeghRaj cloud migration and container modernization contracts for state NIC and municipal portals.",
      netWorthCrores: 3.2,
      workingCapitalCrores: 1.5,
    });
  };

  const handleConfirmClearProfile = () => {
    clearStoredProfile();
    setShowClearConfirm(false);
    setErrors({});
    syncInputsFromProfile(null);
    setSuccessMessage(
      "Company profile cleared. Returned to Guest Mode (saved tenders and analysis records preserved)."
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage("");
    const nextErrors: FormErrors = {};

    const trimmedCompany = formData.companyName.trim();
    const trimmedLocation = formData.businessLocation.trim();

    if (!trimmedCompany) {
      nextErrors.companyName =
        "Registered company name is required and cannot be whitespace only.";
    }
    if (!trimmedLocation) {
      nextErrors.businessLocation =
        "Headquarters city & state is required and cannot be whitespace only.";
    }

    const largestProjRes = parseOptionalNumber(largestProjectInput, {
      allowNegative: false,
      label: "Largest project value (₹ Crores)",
    });
    if (!largestProjRes.ok) {
      nextErrors.largestProjectValueCrores = largestProjRes.error;
    }

    const countRes = parseOptionalNumber(completedProjectsInput, {
      allowNegative: false,
      integerOnly: true,
      label: "Completed similar projects count",
    });
    if (!countRes.ok) {
      nextErrors.completedSimilarProjectsCount = countRes.error;
    }

    const netWorthRes = parseOptionalNumber(netWorthInput, {
      allowNegative: true,
      label: "Net worth (₹ Crores)",
    });
    if (!netWorthRes.ok) {
      nextErrors.netWorthCrores = netWorthRes.error;
    }

    const workingCapRes = parseOptionalNumber(workingCapitalInput, {
      allowNegative: false,
      label: "Working capital (₹ Crores)",
    });
    if (!workingCapRes.ok) {
      nextErrors.workingCapitalCrores = workingCapRes.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const payload: CompanyProfile = {
      companyName: trimmedCompany,
      industry: formData.industry,
      businessLocation: trimmedLocation,
      annualTurnover: formData.annualTurnover,
      yearsInBusiness: formData.yearsInBusiness,
      employeeCount: formData.employeeCount,
      servicesOffered: (formData.servicesOffered || "").trim(),
      operatingStates: formData.operatingStates,
      certifications: Array.from(
        new Set(formData.certifications.map((c) => c.trim()).filter(Boolean))
      ),
      companyDescription: (formData.companyDescription || "").trim(),
      largestProjectValueCrores: largestProjRes.ok ? largestProjRes.value : undefined,
      completedSimilarProjectsCount: countRes.ok ? countRes.value : undefined,
      relevantProjectExperience:
        (formData.relevantProjectExperience || "").trim() || undefined,
      hasGovtOrPsuExperience: formData.hasGovtOrPsuExperience,
      netWorthCrores: netWorthRes.ok ? netWorthRes.value : undefined,
      workingCapitalCrores: workingCapRes.ok ? workingCapRes.value : undefined,
    };

    saveStoredProfile(payload);
    setSuccessMessage("Profile saved successfully! Finding matching tenders...");

    setTimeout(() => {
      router.push("/dashboard");
    }, 450);
  };

  const customCertifications = formData.certifications.filter(
    (c) => !COMMON_CERTIFICATIONS.includes(c)
  );

  const ids = {
    companyName: `${baseId}-company-name`,
    companyNameErr: `${baseId}-company-name-err`,
    industry: `${baseId}-industry`,
    businessLocation: `${baseId}-business-location`,
    businessLocationErr: `${baseId}-business-location-err`,
    yearsInBusiness: `${baseId}-years`,
    annualTurnover: `${baseId}-turnover`,
    employeeCount: `${baseId}-employees`,
    netWorth: `${baseId}-net-worth`,
    netWorthErr: `${baseId}-net-worth-err`,
    workingCapital: `${baseId}-working-cap`,
    workingCapitalErr: `${baseId}-working-cap-err`,
    largestProject: `${baseId}-largest-project`,
    largestProjectErr: `${baseId}-largest-project-err`,
    completedCount: `${baseId}-completed-count`,
    completedCountErr: `${baseId}-completed-count-err`,
    govtExp: `${baseId}-govt-exp`,
    projectExpDesc: `${baseId}-project-exp-desc`,
    customCert: `${baseId}-custom-cert`,
    servicesOffered: `${baseId}-services`,
    companyDescription: `${baseId}-description`,
  };

  const hasValidationErrors = Object.keys(errors).length > 0;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-8">
      {/* Quick Autofill Helper & Profile Management Banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Want to test immediately? Auto-fill with a realistic Indian IT & Cloud SME profile.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleFillSample}
            className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 shadow-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Auto-Fill Sample Data
          </button>

          {storedProfile && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 shadow-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Company Profile</span>
            </button>
          )}
        </div>
      </div>

      {/* Clear Confirmation Banner */}
      {showClearConfirm && (
        <div
          role="alertdialog"
          aria-labelledby={`${baseId}-clear-title`}
          className="bg-rose-50 border-2 border-rose-200 rounded-xl p-4 space-y-3 text-xs text-rose-950"
        >
          <p id={`${baseId}-clear-title`} className="font-bold text-sm">
            Clear saved company profile and return to Guest Mode?
          </p>
          <p className="text-rose-900 leading-relaxed">
            Matching scores across the dashboard and catalog will revert to neutral Guest Mode baselines. Your saved tenders, past tender document analyses, and checklist progress will be preserved (and historical analyses will reflect the profile change).
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleConfirmClearProfile}
              className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              Confirm Clear Profile
            </button>
            <button
              type="button"
              onClick={() => setShowClearConfirm(false)}
              className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Global Validation Error Alert */}
      {hasValidationErrors && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Please review the highlighted form fields:</p>
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              {Object.values(errors).map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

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
            <label
              htmlFor={ids.companyName}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Registered Company / Firm Name <span className="text-rose-500">*</span>
            </label>
            <input
              id={ids.companyName}
              type="text"
              required
              aria-invalid={Boolean(errors.companyName)}
              aria-describedby={errors.companyName ? ids.companyNameErr : undefined}
              placeholder="e.g. Apex Cloud Technologies Pvt Ltd"
              value={formData.companyName}
              onChange={(e) => {
                setFormData({ ...formData, companyName: e.target.value });
                if (errors.companyName) setErrors({ ...errors, companyName: undefined });
              }}
              className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg shadow-sm focus:outline-none focus:ring-2 text-slate-900 placeholder:text-slate-400 ${
                errors.companyName
                  ? "border-rose-400 focus:ring-rose-500"
                  : "border-slate-300 focus:ring-blue-500 focus:border-blue-500"
              }`}
            />
            {errors.companyName && (
              <p id={ids.companyNameErr} role="alert" className="text-xs text-rose-600 mt-1 font-medium">
                {errors.companyName}
              </p>
            )}
          </div>

          {/* Industry */}
          <div>
            <label
              htmlFor={ids.industry}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Primary Industry / Sector <span className="text-rose-500">*</span>
            </label>
            <select
              id={ids.industry}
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
            <label
              htmlFor={ids.businessLocation}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Headquarters / Registered City & State <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id={ids.businessLocation}
                type="text"
                required
                aria-invalid={Boolean(errors.businessLocation)}
                aria-describedby={errors.businessLocation ? ids.businessLocationErr : undefined}
                placeholder="e.g. Pune, Maharashtra or Bengaluru, Karnataka"
                value={formData.businessLocation}
                onChange={(e) => {
                  setFormData({ ...formData, businessLocation: e.target.value });
                  if (errors.businessLocation) {
                    setErrors({ ...errors, businessLocation: undefined });
                  }
                }}
                className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border rounded-lg shadow-sm focus:outline-none focus:ring-2 text-slate-900 placeholder:text-slate-400 ${
                  errors.businessLocation
                    ? "border-rose-400 focus:ring-rose-500"
                    : "border-slate-300 focus:ring-blue-500 focus:border-blue-500"
                }`}
              />
              <MapPin className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
            </div>
            {errors.businessLocation && (
              <p
                id={ids.businessLocationErr}
                role="alert"
                className="text-xs text-rose-600 mt-1 font-medium"
              >
                {errors.businessLocation}
              </p>
            )}
          </div>

          {/* Years in Business */}
          <div>
            <label
              htmlFor={ids.yearsInBusiness}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Years in Business <span className="text-rose-500">*</span>
            </label>
            <select
              id={ids.yearsInBusiness}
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
              Used for numerical turnover, net worth, and working capital comparisons (values in INR Crores)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Annual Turnover */}
          <div>
            <label
              htmlFor={ids.annualTurnover}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Annual Turnover Range (Avg Last 3 Years) <span className="text-rose-500">*</span>
            </label>
            <select
              id={ids.annualTurnover}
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
            <label
              htmlFor={ids.employeeCount}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Team Size / Number of Employees
            </label>
            <select
              id={ids.employeeCount}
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

          {/* Optional Audited Net Worth */}
          <div>
            <label
              htmlFor={ids.netWorth}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Audited Net Worth (INR Crores — Optional)
            </label>
            <input
              id={ids.netWorth}
              type="number"
              step="0.01"
              inputMode="decimal"
              aria-invalid={Boolean(errors.netWorthCrores)}
              aria-describedby={errors.netWorthCrores ? ids.netWorthErr : `${ids.netWorth}-hint`}
              placeholder="e.g. 2.50"
              value={netWorthInput}
              onChange={(e) => {
                setNetWorthInput(e.target.value);
                if (errors.netWorthCrores) {
                  setErrors({ ...errors, netWorthCrores: undefined });
                }
              }}
              className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg shadow-sm focus:outline-none focus:ring-2 text-slate-900 placeholder:text-slate-400 ${
                errors.netWorthCrores
                  ? "border-rose-400 focus:ring-rose-500"
                  : "border-slate-300 focus:ring-blue-500 focus:border-blue-500"
              }`}
            />
            <p id={`${ids.netWorth}-hint`} className="text-[11px] text-slate-500 mt-1">
              In INR Crores (e.g. 1.5 = ₹1.50 Crore). Leave blank if unknown.
            </p>
            {errors.netWorthCrores && (
              <p id={ids.netWorthErr} role="alert" className="text-xs text-rose-600 mt-1 font-medium">
                {errors.netWorthCrores}
              </p>
            )}
          </div>

          {/* Optional Working Capital */}
          <div>
            <label
              htmlFor={ids.workingCapital}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Working Capital / Liquidity (INR Crores — Optional)
            </label>
            <input
              id={ids.workingCapital}
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              aria-invalid={Boolean(errors.workingCapitalCrores)}
              aria-describedby={
                errors.workingCapitalCrores ? ids.workingCapitalErr : `${ids.workingCapital}-hint`
              }
              placeholder="e.g. 1.25"
              value={workingCapitalInput}
              onChange={(e) => {
                setWorkingCapitalInput(e.target.value);
                if (errors.workingCapitalCrores) {
                  setErrors({ ...errors, workingCapitalCrores: undefined });
                }
              }}
              className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg shadow-sm focus:outline-none focus:ring-2 text-slate-900 placeholder:text-slate-400 ${
                errors.workingCapitalCrores
                  ? "border-rose-400 focus:ring-rose-500"
                  : "border-slate-300 focus:ring-blue-500 focus:border-blue-500"
              }`}
            />
            <p id={`${ids.workingCapital}-hint`} className="text-[11px] text-slate-500 mt-1">
              In INR Crores (non-negative). Never inferred from annual turnover.
            </p>
            {errors.workingCapitalCrores && (
              <p
                id={ids.workingCapitalErr}
                role="alert"
                className="text-xs text-rose-600 mt-1 font-medium"
              >
                {errors.workingCapitalCrores}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: Past Work-Order Experience */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <FolderKanban className="w-5 h-5 text-blue-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Past Work-Order Experience (Optional)
            </h2>
            <p className="text-xs text-slate-500">
              Enables quantitative comparison against tender work-order value and Govt/PSU track-record clauses
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label
              htmlFor={ids.largestProject}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Largest Similar Project (₹ Crores)
            </label>
            <input
              id={ids.largestProject}
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              aria-invalid={Boolean(errors.largestProjectValueCrores)}
              aria-describedby={
                errors.largestProjectValueCrores
                  ? ids.largestProjectErr
                  : `${ids.largestProject}-hint`
              }
              placeholder="e.g. 2.50"
              value={largestProjectInput}
              onChange={(e) => {
                setLargestProjectInput(e.target.value);
                if (errors.largestProjectValueCrores) {
                  setErrors({ ...errors, largestProjectValueCrores: undefined });
                }
              }}
              className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg shadow-sm focus:outline-none focus:ring-2 text-slate-900 placeholder:text-slate-400 ${
                errors.largestProjectValueCrores
                  ? "border-rose-400 focus:ring-rose-500"
                  : "border-slate-300 focus:ring-blue-500 focus:border-blue-500"
              }`}
            />
            <p id={`${ids.largestProject}-hint`} className="text-[11px] text-slate-500 mt-1">
              Single completed work-order value in INR Crores
            </p>
            {errors.largestProjectValueCrores && (
              <p
                id={ids.largestProjectErr}
                role="alert"
                className="text-xs text-rose-600 mt-1 font-medium"
              >
                {errors.largestProjectValueCrores}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={ids.completedCount}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Completed Similar Projects Count
            </label>
            <input
              id={ids.completedCount}
              type="number"
              step="1"
              min="0"
              inputMode="numeric"
              aria-invalid={Boolean(errors.completedSimilarProjectsCount)}
              aria-describedby={
                errors.completedSimilarProjectsCount
                  ? ids.completedCountErr
                  : `${ids.completedCount}-hint`
              }
              placeholder="e.g. 3"
              value={completedProjectsInput}
              onChange={(e) => {
                setCompletedProjectsInput(e.target.value);
                if (errors.completedSimilarProjectsCount) {
                  setErrors({ ...errors, completedSimilarProjectsCount: undefined });
                }
              }}
              className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg shadow-sm focus:outline-none focus:ring-2 text-slate-900 placeholder:text-slate-400 ${
                errors.completedSimilarProjectsCount
                  ? "border-rose-400 focus:ring-rose-500"
                  : "border-slate-300 focus:ring-blue-500 focus:border-blue-500"
              }`}
            />
            <p id={`${ids.completedCount}-hint`} className="text-[11px] text-slate-500 mt-1">
              Whole number of completed reference projects
            </p>
            {errors.completedSimilarProjectsCount && (
              <p
                id={ids.completedCountErr}
                role="alert"
                className="text-xs text-rose-600 mt-1 font-medium"
              >
                {errors.completedSimilarProjectsCount}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={ids.govtExp}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Govt / PSU Client Track Record
            </label>
            <select
              id={ids.govtExp}
              value={
                formData.hasGovtOrPsuExperience === true
                  ? "yes"
                  : formData.hasGovtOrPsuExperience === false
                  ? "no"
                  : ""
              }
              onChange={(e) => {
                const val = e.target.value;
                setFormData({
                  ...formData,
                  hasGovtOrPsuExperience:
                    val === "yes" ? true : val === "no" ? false : undefined,
                });
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
            >
              <option value="">Not specified</option>
              <option value="yes">Yes — Executed Govt / PSU projects</option>
              <option value="no">No Govt / PSU project history</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor={ids.projectExpDesc}
            className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Relevant Project Experience Summary
          </label>
          <textarea
            id={ids.projectExpDesc}
            rows={2}
            placeholder="e.g. Executed 2NIC cloud migration projects and 1 state utility SCADA contract with work completion certificates..."
            value={formData.relevantProjectExperience || ""}
            onChange={(e) =>
              setFormData({ ...formData, relevantProjectExperience: e.target.value })
            }
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Section 4: Geographic Coverage & Statutory Registrations */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-6">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Award className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4. Operating Coverage & Registrations
            </h2>
            <p className="text-xs text-slate-500">
              Select states where you operate and check or add all government certifications held
            </p>
          </div>
        </div>

        {/* Operating States */}
        <fieldset>
          <legend className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            States / Regions Where Company Can Execute Work
          </legend>
          <div className="flex flex-wrap gap-2">
            {POPULAR_STATES.map((state) => {
              const selected = formData.operatingStates.includes(state);
              return (
                <button
                  type="button"
                  key={state}
                  aria-pressed={selected}
                  onClick={() => handleStateToggle(state)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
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
        </fieldset>

        {/* Standard Certifications (Keyboard Accessible Native Checkboxes) */}
        <fieldset>
          <legend className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            Standard Government Registrations & Certifications Held
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {COMMON_CERTIFICATIONS.map((cert, index) => {
              const selected = formData.certifications.includes(cert);
              const certId = `${baseId}-cert-${index}`;
              return (
                <label
                  key={cert}
                  htmlFor={certId}
                  className={`relative flex items-center gap-2.5 p-3 rounded-lg border text-xs cursor-pointer transition-all select-none ${
                    selected
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <input
                    id={certId}
                    type="checkbox"
                    checked={selected}
                    onChange={() => handleCertToggle(cert)}
                    className="sr-only peer"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded flex items-center justify-center border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 ${
                      selected
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </span>
                  <span>{cert}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Custom / Niche Industry Certifications */}
        <div className="pt-2 border-t border-slate-100 space-y-3">
          <div>
            <label
              htmlFor={ids.customCert}
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Additional & Specialized Certifications (ISO 14001, STQC, CDSCO, DGCA, IBR, MNRE, etc.)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={ids.customCert}
                type="text"
                placeholder="Type certification name (e.g. ISO 14001, STQC, CDSCO, DGCA)"
                value={customCertInput}
                onChange={(e) => {
                  setCustomCertInput(e.target.value);
                  if (customCertNotice) setCustomCertNotice("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomCertification(customCertInput);
                  }
                }}
                className="flex-1 px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => addCustomCertification(customCertInput)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Certification</span>
              </button>
            </div>
            {customCertNotice && (
              <p role="status" className="text-xs text-amber-700 mt-1 font-medium">
                {customCertNotice}
              </p>
            )}
          </div>

          {/* Quick-add common specialized tags */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 font-medium mr-1">Quick add:</span>
            {SUGGESTED_CUSTOM_CERTIFICATIONS.filter(
              (s) => !formData.certifications.some((c) => c.toLowerCase() === s.toLowerCase())
            ).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => addCustomCertification(tag)}
                className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                + {tag}
              </button>
            ))}
          </div>

          {/* Active custom certification pills */}
          {customCertifications.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {customCertifications.map((cert) => (
                <span
                  key={cert}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900"
                >
                  <span>{cert}</span>
                  <button
                    type="button"
                    onClick={() => handleCertToggle(cert)}
                    aria-label={`Remove certification ${cert}`}
                    className="p-0.5 rounded-full text-emerald-700 hover:bg-emerald-200/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Section 5: Capabilities & Brief Description */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
          <Briefcase className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              5. Products, Services & Profile Summary
            </h2>
            <p className="text-xs text-slate-500">
              Keywords used by the eligibility matcher to match tender scopes of work
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor={ids.servicesOffered}
            className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Key Services / Products Offered (Comma-separated or bullet points)
          </label>
          <textarea
            id={ids.servicesOffered}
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
          <label
            htmlFor={ids.companyDescription}
            className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Short Company Description & Past Credentials
          </label>
          <textarea
            id={ids.companyDescription}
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
            <p role="status" className="text-xs text-emerald-400 font-semibold mt-2">
              {successMessage}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold shadow-md transition-all whitespace-nowrap disabled:opacity-75 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        >
          <span>Find My Tenders</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
}
