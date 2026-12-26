import { createHash } from "node:crypto";
import { NextRequest } from "next/server";

/**
 * In-memory rate limiter and in-flight duplicate guard for TenderMatch API routes.
 *
 * IMPORTANT LIMITATIONS:
 * - State is stored in single-process server memory (Maps).
 * - NOT distributed or shared across multiple server instances, serverless workers, or containers.
 * - Counters reset on server restart or redeploy.
 * - Intended as prototype/development abuse protection only — not a substitute for
 *   distributed rate limiting (e.g., Redis/Upstash or API gateway) and authentication in production.
 */

export interface RateLimitConfig {
  maxRequestsPerWindow: number;
  windowMs: number;
  globalMaxRequestsPerWindow: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
  recordedAtMs?: number;
  reason?: "client_limit_exceeded" | "global_limit_exceeded" | "duplicate_in_flight";
}

const DEFAULT_MAX_REQUESTS = 15;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_GLOBAL_MAX_REQUESTS = 60;
const MAX_TRACKED_CLIENTS = 2000;
const IN_FLIGHT_STALE_MS = 120 * 1000; // Safety TTL if a worker fails unexpectedly

const clientBuckets = new Map<string, number[]>();
const globalTimestamps: number[] = [];
const inFlightRequests = new Map<string, number>();

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return Math.min(parsed, max);
}

export function getRateLimitConfig(): RateLimitConfig {
  const maxRequestsPerWindow = parsePositiveInt(
    process.env.ANALYSIS_RATE_LIMIT_MAX_REQUESTS,
    DEFAULT_MAX_REQUESTS,
    1,
    10_000
  );
  const windowMs = parsePositiveInt(
    process.env.ANALYSIS_RATE_LIMIT_WINDOW_MS,
    DEFAULT_WINDOW_MS,
    1000,
    24 * 60 * 60 * 1000
  );
  const globalMaxRequestsPerWindow = parsePositiveInt(
    process.env.ANALYSIS_GLOBAL_RATE_LIMIT_MAX,
    Math.max(DEFAULT_GLOBAL_MAX_REQUESTS, maxRequestsPerWindow * 2),
    1,
    100_000
  );

  return {
    maxRequestsPerWindow,
    windowMs,
    globalMaxRequestsPerWindow,
  };
}

/**
 * Derives a stable client identifier from request headers without trusting arbitrary
 * client rotation alone (bounded by the global per-instance limit).
 */
export function getClientIdentifier(request: NextRequest): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return `ip:${realIp.slice(0, 128)}`;
  }

  const forwardedFor = request.headers.get("x-forwarded-for")?.trim();
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return `ip:${firstIp.slice(0, 128)}`;
    }
  }

  const ua = request.headers.get("user-agent")?.trim() || "unknown";
  const uaHash = createHash("sha256").update(ua).digest("hex").slice(0, 16);
  return `local:${uaHash}`;
}

function pruneTimestamps(timestamps: number[], cutoff: number): number[] {
  let firstValid = 0;
  while (firstValid < timestamps.length && timestamps[firstValid] <= cutoff) {
    firstValid++;
  }
  return firstValid > 0 ? timestamps.slice(firstValid) : timestamps;
}

function evictOldestClientBucketsIfNeeded(cutoff: number): void {
  if (clientBuckets.size < MAX_TRACKED_CLIENTS) return;

  for (const [key, list] of clientBuckets.entries()) {
    const pruned = pruneTimestamps(list, cutoff);
    if (pruned.length === 0) {
      clientBuckets.delete(key);
    } else {
      clientBuckets.set(key, pruned);
    }
  }

  while (clientBuckets.size >= MAX_TRACKED_CLIENTS) {
    const oldestKey = clientBuckets.keys().next().value;
    if (!oldestKey) break;
    clientBuckets.delete(oldestKey);
  }
}

/**
 * Checks and records an analysis request against per-client and global sliding windows.
 */
export function consumeAnalysisRateLimit(
  clientKey: string,
  now = Date.now()
): RateLimitDecision {
  const config = getRateLimitConfig();
  const cutoff = now - config.windowMs;

  // Prune global window
  while (globalTimestamps.length > 0 && globalTimestamps[0] <= cutoff) {
    globalTimestamps.shift();
  }

  if (globalTimestamps.length >= config.globalMaxRequestsPerWindow) {
    const resetAtMs = globalTimestamps[0] + config.windowMs;
    return {
      allowed: false,
      limit: config.maxRequestsPerWindow,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      reason: "global_limit_exceeded",
    };
  }

  evictOldestClientBucketsIfNeeded(cutoff);

  const existing = pruneTimestamps(clientBuckets.get(clientKey) ?? [], cutoff);

  if (existing.length >= config.maxRequestsPerWindow) {
    clientBuckets.set(clientKey, existing);
    const resetAtMs = existing[0] + config.windowMs;
    return {
      allowed: false,
      limit: config.maxRequestsPerWindow,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      reason: "client_limit_exceeded",
    };
  }

  existing.push(now);
  clientBuckets.set(clientKey, existing);
  globalTimestamps.push(now);

  return {
    allowed: true,
    limit: config.maxRequestsPerWindow,
    remaining: Math.max(0, config.maxRequestsPerWindow - existing.length),
    resetAtMs: now + config.windowMs,
    retryAfterSeconds: 0,
    recordedAtMs: now,
  };
}

/**
 * Refunds a previously recorded rate-limit entry when the request aborted before
 * reaching AI execution due to server configuration error or unexecuted work.
 */
export function refundAnalysisRateLimit(
  clientKey: string,
  recordedAtMs: number | undefined
): void {
  if (typeof recordedAtMs !== "number") return;

  const clientList = clientBuckets.get(clientKey);
  if (clientList) {
    const idx = clientList.lastIndexOf(recordedAtMs);
    if (idx !== -1) {
      clientList.splice(idx, 1);
      if (clientList.length === 0) {
        clientBuckets.delete(clientKey);
      }
    }
  }

  const gIdx = globalTimestamps.lastIndexOf(recordedAtMs);
  if (gIdx !== -1) {
    globalTimestamps.splice(gIdx, 1);
  }
}

export function buildDocumentFingerprint(
  clientKey: string,
  tenderId: string,
  bytes: Uint8Array
): string {
  const fileHash = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
  return `${clientKey}::${tenderId}::${fileHash}`;
}

export function acquireInFlightAnalysisLock(
  lockKey: string,
  now = Date.now()
): boolean {
  const startedAt = inFlightRequests.get(lockKey);
  if (typeof startedAt === "number" && now - startedAt < IN_FLIGHT_STALE_MS) {
    return false;
  }
  inFlightRequests.set(lockKey, now);
  return true;
}

export function releaseInFlightAnalysisLock(lockKey: string): void {
  inFlightRequests.delete(lockKey);
}

export function resetRateLimiterForTests(): void {
  clientBuckets.clear();
  globalTimestamps.length = 0;
  inFlightRequests.clear();
}
