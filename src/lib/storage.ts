import { useSyncExternalStore } from "react";
import { CompanyProfile } from "@/types";

const STORAGE_KEYS = {
  PROFILE: "tendermatch_company_profile",
  SAVED_TENDERS: "tendermatch_saved_tenders",
} as const;

// Module-level memoized caches to satisfy useSyncExternalStore reference stability
let cachedProfileRaw: string | null = null;
let cachedProfile: CompanyProfile | null = null;

const EMPTY_SAVED_TENDERS: string[] = [];
let cachedSavedRaw: string | null = null;
let cachedSavedTenders: string[] = EMPTY_SAVED_TENDERS;

export function getStoredProfile(): CompanyProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (raw === cachedProfileRaw) {
      return cachedProfile;
    }
    cachedProfileRaw = raw;
    cachedProfile = raw ? (JSON.parse(raw) as CompanyProfile) : null;
    return cachedProfile;
  } catch (err) {
    console.error("Error reading stored profile:", err);
    return null;
  }
}

export function saveStoredProfile(profile: CompanyProfile): void {
  if (typeof window === "undefined") return;
  try {
    const payload = {
      ...profile,
      updatedAt: new Date().toISOString(),
    };
    const raw = JSON.stringify(payload);
    localStorage.setItem(STORAGE_KEYS.PROFILE, raw);
    cachedProfileRaw = raw;
    cachedProfile = payload;
    window.dispatchEvent(new Event("tendermatch_profile_updated"));
  } catch (err) {
    console.error("Error saving profile to localStorage:", err);
  }
}

export function clearStoredProfile(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEYS.PROFILE);
    cachedProfileRaw = null;
    cachedProfile = null;
    window.dispatchEvent(new Event("tendermatch_profile_updated"));
  } catch (err) {
    console.error("Error clearing profile:", err);
  }
}

export function getSavedTenderIds(): string[] {
  if (typeof window === "undefined") return EMPTY_SAVED_TENDERS;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SAVED_TENDERS);
    if (raw === cachedSavedRaw) {
      return cachedSavedTenders;
    }
    cachedSavedRaw = raw;
    cachedSavedTenders = raw ? (JSON.parse(raw) as string[]) : EMPTY_SAVED_TENDERS;
    return cachedSavedTenders;
  } catch (err) {
    console.error("Error reading saved tenders:", err);
    return EMPTY_SAVED_TENDERS;
  }
}

export function toggleSavedTender(tenderId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const current = getSavedTenderIds();
    const exists = current.includes(tenderId);
    let updated: string[];
    if (exists) {
      updated = current.filter((id) => id !== tenderId);
    } else {
      updated = [...current, tenderId];
    }
    const raw = JSON.stringify(updated);
    localStorage.setItem(STORAGE_KEYS.SAVED_TENDERS, raw);
    cachedSavedRaw = raw;
    cachedSavedTenders = updated;
    window.dispatchEvent(new Event("tendermatch_saved_updated"));
    return !exists;
  } catch (err) {
    console.error("Error toggling saved tender:", err);
    return false;
  }
}

// Stable subscribe & server snapshot references to prevent re-renders
const subscribeProfile = (onStoreChange: () => void) => {
  window.addEventListener("tendermatch_profile_updated", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("tendermatch_profile_updated", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const getServerProfileSnapshot = () => null;

export function useProfile(): CompanyProfile | null {
  return useSyncExternalStore(
    subscribeProfile,
    getStoredProfile,
    getServerProfileSnapshot
  );
}

const subscribeSavedTenders = (onStoreChange: () => void) => {
  window.addEventListener("tendermatch_saved_updated", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("tendermatch_saved_updated", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const getServerSavedSnapshot = () => EMPTY_SAVED_TENDERS;

export function useSavedTenderIds(): string[] {
  return useSyncExternalStore(
    subscribeSavedTenders,
    getSavedTenderIds,
    getServerSavedSnapshot
  );
}
