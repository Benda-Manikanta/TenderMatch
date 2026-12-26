import React from "react";
import { MatchStatus } from "@/types";
import { CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";

interface MatchBadgeProps {
  status: MatchStatus;
  percentage?: number;
  size?: "sm" | "md" | "lg";
  showScore?: boolean;
}

export function MatchBadge({
  status,
  percentage,
  size = "md",
  showScore = false,
}: MatchBadgeProps) {
  let styleClasses = "";
  let Icon = HelpCircle;

  switch (status) {
    case "Strong Match":
      styleClasses =
        "bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-emerald-500/15";
      Icon = CheckCircle2;
      break;
    case "Potential Match":
      styleClasses =
        "bg-amber-50 text-amber-800 border-amber-200 ring-1 ring-amber-500/15";
      Icon = AlertTriangle;
      break;
    case "Needs Review":
      styleClasses =
        "bg-orange-50 text-orange-700 border-orange-200 ring-1 ring-orange-500/15";
      Icon = AlertTriangle;
      break;
    case "Low Match":
      styleClasses =
        "bg-slate-100 text-slate-700 border-slate-200 ring-1 ring-slate-500/15";
      Icon = HelpCircle;
      break;
  }

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs gap-1 font-medium",
    md: "px-2.5 py-1 text-xs gap-1.5 font-semibold",
    lg: "px-3 py-1.5 text-sm gap-2 font-semibold",
  }[size];

  const iconSizes = {
    sm: "w-3 h-3",
    md: "w-3.5 h-3.5",
    lg: "w-4 h-4",
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-md border tracking-tight ${sizeClasses} ${styleClasses}`}
    >
      <Icon className={`${iconSizes} shrink-0`} />
      {showScore && percentage !== undefined ? `${percentage}% ` : ""}
      {status}
    </span>
  );
}
