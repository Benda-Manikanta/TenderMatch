import React from "react";
import Link from "next/link";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { TenderCard } from "@/components/TenderCard";
import {
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Zap,
  CheckSquare,
  Sparkles,
} from "lucide-react";

export default function HomePage() {
  const previewTenders = MOCK_TENDERS.slice(0, 3);

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative bg-slate-900 text-white overflow-hidden py-20 lg:py-24 border-b border-slate-800">
        {/* Subtle grid background */}
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          {/* Pilot Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-xs text-blue-300 mb-6 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            <span>Public Procurement Discovery for Indian Enterprises</span>
          </div>

          {/* Hero Headline */}
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-tight">
            Find government tenders your business can{" "}
            <span className="text-blue-400">actually bid for</span>.
          </h1>

          {/* Supporting Text */}
          <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed font-normal">
            Tell us about your business and discover tender opportunities that may match your industry, capabilities, location, and business profile.
          </p>

          {/* Hero CTAs */}
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/profile"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-base font-semibold shadow-lg shadow-blue-600/20 transition-all cursor-pointer"
            >
              <span>Find Matching Tenders</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <a
              href="#how-it-works"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-base font-semibold border border-slate-700 transition-colors"
            >
              <span>How It Works</span>
            </a>
          </div>

          {/* Micro trust indicators */}
          <div className="mt-12 pt-8 border-t border-slate-800/80 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs text-slate-400">
            <div className="flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Turnover & Exp. Pre-Screening</span>
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>GeM & CPPP Aligned</span>
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>MSME / Udyam Friendly</span>
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Zero Registration Fees</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Section */}
      <section className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-xs font-bold uppercase tracking-wider text-blue-600 mb-2">
              Streamlined Bidding Workflow
            </h2>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900">
              Three simple steps to qualify before you bid
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Step 1 */}
            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-base mb-4 shadow-sm">
                1
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">
                Tell us about your business
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Provide your industry, annual turnover, years in business, and current registrations (MSME, GST, ISO). No account creation required.
              </p>
            </div>

            {/* Step 2 */}
            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-base mb-4 shadow-sm">
                2
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">
                Discover relevant tenders
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Our engine screens opportunities against your profile and highlights Strong Matches, Potential Matches, and requirement gaps.
              </p>
            </div>

            {/* Step 3 */}
            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-base mb-4 shadow-sm">
                3
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">
                Check eligibility before you bid
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Review automated qualification breakdowns (financial, domain, statutory) and generate a submission checklist before investing effort.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Value Proposition Section */}
      <section className="py-20 bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-16">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              Why TenderMatch
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white mt-2 leading-tight">
              Stop wasting time reviewing tenders that aren&apos;t right for your business.
            </h2>
            <p className="text-slate-400 text-base mt-4">
              Indian public-sector tenders have strict qualification criteria. Bidding on the wrong tender burns valuable executive hours and preparation costs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Benefit 1 */}
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-7 flex flex-col">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mb-5">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                Find relevant opportunities faster
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Filter out hundreds of irrelevant notices instantly. Narrow down directly to tenders matching your declared domain and revenue thresholds.
              </p>
            </div>

            {/* Benefit 2 */}
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-7 flex flex-col">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-5">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                Understand why a tender matches your business
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                No black-box mystery. See item-by-item criteria comparisons showing where your business meets requirements and where verification is needed.
              </p>
            </div>

            {/* Benefit 3 */}
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-7 flex flex-col">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-5">
                <CheckSquare className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">
                Prepare your bid with a clear checklist
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Generate an organized checklist for statutory forms, EMD certificates, CA turnover audits, and technical compliance matrices before portal submission.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured / Sample Tenders Section */}
      <section className="py-16 bg-slate-50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Sample Historical Procurement Notices
              </h2>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                Demonstration Tenders in Sample Catalog
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Illustrative Indian public-sector records with deadline tracking enabled; past closing dates are clearly flagged.
              </p>
            </div>
            <Link
              href="/tenders"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 self-start sm:self-auto"
            >
              <span>Explore all tenders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {previewTenders.map((tender) => (
              <TenderCard key={tender.id} tender={tender} />
            ))}
          </div>
        </div>
      </section>

      {/* In-depth "How It Works" Section */}
      <section id="how-it-works" className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Under The Hood
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
              How TenderMatch Evaluates Tender Eligibility
            </h2>
            <p className="text-slate-600 text-sm mt-3">
              We analyze the key qualifying metrics that government procurement committees use to evaluate technical bids.
            </p>
          </div>

          <div className="space-y-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-1">
                <span className="text-xs font-bold text-blue-600 uppercase">Metric 01</span>
                <h3 className="text-base font-bold text-slate-900">
                  Annual Turnover & Financial Strength
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                  Public tenders mandate an average annual turnover (usually 30% to 100% of estimated tender value). We compare your declared turnover against the minimum cut-off.
                </p>
              </div>
              <div className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold">
                Financial Pre-Check
              </div>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-1">
                <span className="text-xs font-bold text-blue-600 uppercase">Metric 02</span>
                <h3 className="text-base font-bold text-slate-900">
                  Domain Alignment & Past Track Record
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                  Authorities require bidders to demonstrate similar executed contracts. We match your company sector and years in business against the mandatory experience threshold.
                </p>
              </div>
              <div className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-100 text-blue-800 text-xs font-semibold">
                Technical Verification
              </div>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-1">
                <span className="text-xs font-bold text-blue-600 uppercase">Metric 03</span>
                <h3 className="text-base font-bold text-slate-900">
                  Statutory Registrations & MSME Waivers
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                  We check whether your entity possesses required certifications (GST, ISO, Class 1 licenses) and highlight whether your MSME / Startup status qualifies you for EMD exemptions.
                </p>
              </div>
              <div className="shrink-0 px-3 py-1.5 rounded-lg bg-purple-100 text-purple-800 text-xs font-semibold">
                Statutory Exemption
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-slate-900 text-white py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Ready to find government tenders tailored to your company?
          </h2>
          <p className="text-slate-300 text-sm max-w-xl mx-auto">
            Create your company profile in under 2 minutes. Instantly screen opportunities across Indian public procurement portals.
          </p>
          <div className="pt-2">
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-md transition-all"
            >
              <span>Get Started with Company Profile</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
