import React from "react";
import { Tender } from "@/types";
import { getTenderLifecycleInfo } from "@/lib/tenderLifecycle";
import { Calendar, Clock, AlertCircle, XCircle, Archive } from "lucide-react";

interface TenderLifecycleBadgeProps {
  tender: Pick<Tender, "publishedDate" | "closingDate">;
  currentDateIso: string | null;
  size?: "sm" | "md";
}

export function TenderLifecycleBadge({
  tender,
  currentDateIso,
  size = "sm",
}: TenderLifecycleBadgeProps) {
  const sizeClass =
    size === "sm"
      ? "px-2 py-0.5 text-[11px] gap-1"
      : "px-2.5 py-1 text-xs gap-1.5";
  const iconClass = size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5";

  // Neutral placeholder during initial SSR/hydration frame to prevent date mismatches
  if (currentDateIso === null) {
    return (
      <span
        className={`inline-flex items-center rounded-md border font-semibold bg-slate-100 text-slate-700 border-slate-200 ${sizeClass}`}
      >
        <Calendar className={`${iconClass} shrink-0`} />
        <span>Due {tender.closingDate}</span>
      </span>
    );
  }

  const info = getTenderLifecycleInfo(tender, currentDateIso);

  let styleClasses = "bg-slate-100 text-slate-700 border-slate-200";
  let Icon = Archive;

  switch (info.status) {
    case "Open":
      styleClasses = "bg-emerald-50 text-emerald-800 border-emerald-200";
      Icon = Calendar;
      break;
    case "Closing Soon":
      styleClasses = "bg-amber-50 text-amber-800 border-amber-200";
      Icon = Clock;
      break;
    case "Closed":
      styleClasses = "bg-rose-50 text-rose-800 border-rose-200";
      Icon = XCircle;
      break;
    case "Expired":
      styleClasses = "bg-slate-100 text-slate-700 border-slate-300";
      Icon = Archive;
      break;
    case "Upcoming":
      styleClasses = "bg-blue-50 text-blue-800 border-blue-200";
      Icon = AlertCircle;
      break;
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border font-semibold ${sizeClass} ${styleClasses}`}
      title={info.description}
    >
      <Icon className={`${iconClass} shrink-0`} />
      <span>{info.label}</span>
    </span>
  );
}
