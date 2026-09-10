"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useProfile } from "@/lib/storage";
import {
  FileCheck2,
  Building2,
  LayoutDashboard,
  Files,
  UserCheck,
  Menu,
  X,
} from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const profile = useProfile();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/tenders", label: "Tenders", icon: Files },
    { href: "/profile", label: "Company Profile", icon: Building2 },
  ];

  const isActive = (path: string) => {
    if (path === "/dashboard" && pathname === "/dashboard") return true;
    if (path === "/tenders" && (pathname === "/tenders" || pathname.startsWith("/tenders/"))) return true;
    if (path === "/profile" && pathname === "/profile") return true;
    return false;
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-slate-900 text-white shadow-md border-b border-slate-800">
      {/* Top Demo Banner */}
      <div className="bg-gradient-to-r from-amber-600 via-amber-700 to-amber-600 text-amber-50 px-4 py-1 text-center text-xs font-medium tracking-wide flex items-center justify-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full bg-amber-200 animate-pulse" />
        <span>Demo data — live tender sources will be connected later.</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand / Logo */}
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-white font-bold text-xl tracking-tight hover:opacity-95 transition-opacity"
            >
              <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-inner">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="leading-none text-lg text-slate-100">
                  Tender<span className="text-blue-400">Match</span>
                </span>
                <span className="text-[10px] text-slate-400 font-normal tracking-wide">
                  Public Procurement Intelligence
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium transition-colors ${
                      active
                        ? "bg-slate-800 text-blue-400 shadow-sm border border-slate-700/60"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Action / Profile Indicator */}
          <div className="hidden md:flex items-center gap-3">
            {profile ? (
              <Link
                href="/profile"
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 hover:border-slate-600 transition-colors text-xs text-slate-200"
                title="Click to view or edit company profile"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-semibold text-[11px]">
                  <UserCheck className="w-3.5 h-3.5" />
                </div>
                <div className="flex flex-col text-left">
                  <span className="font-semibold text-slate-100 truncate max-w-[150px]">
                    {profile.companyName}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {profile.industry} • {profile.businessLocation.split(",")[0]}
                  </span>
                </div>
              </Link>
            ) : (
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm transition-all"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Create Company Profile</span>
              </Link>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-800 bg-slate-900 px-4 pt-3 pb-5 space-y-3">
          {profile && (
            <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">Active Business Profile</p>
                <p className="text-sm font-semibold text-white">{profile.companyName}</p>
                <p className="text-xs text-blue-400">{profile.industry}</p>
              </div>
              <Link
                href="/profile"
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200"
              >
                Edit
              </Link>
            </div>
          )}

          <div className="space-y-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium ${
                    active
                      ? "bg-slate-800 text-blue-400"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>

          {!profile && (
            <div className="pt-2">
              <Link
                href="/profile"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 text-white font-medium text-sm"
              >
                <Building2 className="w-4 h-4" />
                <span>Create Company Profile</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
