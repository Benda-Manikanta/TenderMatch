import { useSyncExternalStore } from "react";
import { Tender, TenderLifecycleStatus } from "@/types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface TenderLifecycleInfo {
  status: TenderLifecycleStatus;
  label: string;
  shortLabel: string;
  isPastDeadline: boolean;
  isActiveOpportunity: boolean;
  daysRemaining: number | null;
  badgeTone: "emerald" | "amber" | "rose" | "slate" | "blue";
  description: string;
}

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Extracts a normalized YYYY-MM-DD calendar date in UTC milliseconds to prevent
 * local-timezone shifts across regions.
 */
export function parseCalendarDateMs(input: string | Date | null | undefined): number | null {
  if (!input) return null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate());
  }
  const match = String(input).trim().match(DATE_ONLY_PATTERN);
  if (!match) {
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) return null;
    return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  return Date.UTC(year, month, day);
}

/**
 * Formats the local calendar date (YYYY-MM-DD) safely for client-side use.
 */
export function getLocalCalendarDateIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Computes consistent tender lifecycle classification from publishedDate & closingDate
 * against a reference date (defaults to current calendar date when omitted).
 */
export function getTenderLifecycleInfo(
  tender: Pick<Tender, "publishedDate" | "closingDate">,
  referenceDate?: Date | string
): TenderLifecycleInfo {
  const refMs =
    parseCalendarDateMs(referenceDate) ?? parseCalendarDateMs(getLocalCalendarDateIso())!;
  const publishedMs = parseCalendarDateMs(tender.publishedDate);
  const closingMs = parseCalendarDateMs(tender.closingDate);

  if (closingMs === null) {
    return {
      status: "Closed",
      label: "Deadline Unknown",
      shortLabel: "Closed",
      isPastDeadline: true,
      isActiveOpportunity: false,
      daysRemaining: null,
      badgeTone: "slate",
      description: "Submission closing date could not be parsed.",
    };
  }

  if (publishedMs !== null && publishedMs > refMs) {
    const daysUntilOpen = Math.round((publishedMs - refMs) / DAY_MS);
    return {
      status: "Upcoming",
      label: `Upcoming (Opens ${tender.publishedDate})`,
      shortLabel: "Upcoming",
      isPastDeadline: false,
      isActiveOpportunity: false,
      daysRemaining: Math.round((closingMs - refMs) / DAY_MS),
      badgeTone: "blue",
      description: `Notice scheduled to open in ${daysUntilOpen} day${daysUntilOpen === 1 ? "" : "s"}.`,
    };
  }

  const diffDays = Math.round((closingMs - refMs) / DAY_MS);

  if (diffDays < 0) {
    const daysAgo = Math.abs(diffDays);
    if (daysAgo <= 30) {
      return {
        status: "Closed",
        label: `Closed (${daysAgo}d ago)`,
        shortLabel: "Closed",
        isPastDeadline: true,
        isActiveOpportunity: false,
        daysRemaining: diffDays,
        badgeTone: "rose",
        description: `Submission window closed ${daysAgo} day${daysAgo === 1 ? "" : "s"} ago on ${tender.closingDate}. Shown for historical review.`,
      };
    }

    return {
      status: "Expired",
      label: `Expired (Closed ${tender.closingDate})`,
      shortLabel: "Expired",
      isPastDeadline: true,
      isActiveOpportunity: false,
      daysRemaining: diffDays,
      badgeTone: "slate",
      description: `Tender expired ${daysAgo} days ago (closed ${tender.closingDate}). Historical demonstration record only.`,
    };
  }

  if (diffDays <= 14) {
    return {
      status: "Closing Soon",
      label:
        diffDays === 0
          ? "Closes Today"
          : `Closing Soon (${diffDays}d left)`,
      shortLabel: "Closing Soon",
      isPastDeadline: false,
      isActiveOpportunity: true,
      daysRemaining: diffDays,
      badgeTone: "amber",
      description:
        diffDays === 0
          ? `Submission deadline is today (${tender.closingDate}).`
          : `Closes in ${diffDays} day${diffDays === 1 ? "" : "s"} on ${tender.closingDate}.`,
    };
  }

  return {
    status: "Open",
    label: `Open (${diffDays}d left)`,
    shortLabel: "Open",
    isPastDeadline: false,
    isActiveOpportunity: true,
    daysRemaining: diffDays,
    badgeTone: "emerald",
    description: `Accepting submissions until ${tender.closingDate} (${diffDays} days remaining).`,
  };
}

export function matchesLifecycleFilter(
  lifecycle: TenderLifecycleInfo,
  filterValue: string | undefined
): boolean {
  const normalized = (filterValue || "").trim();
  if (!normalized || normalized === "all") return true;
  if (normalized === "active") return lifecycle.isActiveOpportunity;
  return lifecycle.status === normalized;
}

const subscribeNoop = () => () => {};
const getServerNullDate = () => null;
const getClientTodayIso = () => getLocalCalendarDateIso();

/**
 * Hydration-safe hook returning null during SSR/hydration and the client's YYYY-MM-DD
 * calendar date immediately after mount so date badges never cause hydration mismatches.
 */
export function useCurrentDateIso(): string | null {
  return useSyncExternalStore(
    subscribeNoop,
    getClientTodayIso,
    getServerNullDate
  );
}
