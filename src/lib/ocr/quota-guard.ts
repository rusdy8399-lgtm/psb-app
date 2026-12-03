import { gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { pendaftar } from "@/lib/db/schema";

export type OcrRateLimitScope = "check-receipt" | "submit-ppdb";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export interface DailyQuotaResult {
  allowed: boolean;
  usedToday: number;
  limit: number;
}

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const MAX_TRACKED_KEYS = 1000;
const DEFAULT_DAILY_QUOTA_LIMIT = 250;

const rateLimitStore = new Map<string, number[]>();
const dailyCallCounter = new Map<string, number>();

function getUtcDateKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getDailyQuotaLimit(): number {
  const raw = process.env.OCR_DAILY_QUOTA_LIMIT;
  if (!raw) return DEFAULT_DAILY_QUOTA_LIMIT;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 10) {
    return DEFAULT_DAILY_QUOTA_LIMIT;
  }
  return parsed;
}

/**
 * Extracts client IP address safely from standard proxy headers.
 */
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }

  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

function pruneExpiredKeys(cutoffMs: number): void {
  if (rateLimitStore.size <= MAX_TRACKED_KEYS) return;
  for (const [key, timestamps] of rateLimitStore.entries()) {
    const fresh = timestamps.filter((ts) => ts > cutoffMs);
    if (fresh.length === 0) {
      rateLimitStore.delete(key);
    } else if (fresh.length !== timestamps.length) {
      rateLimitStore.set(key, fresh);
    }
  }
}

/**
 * Sliding-window per-IP rate limiter to prevent repeated OCR abuse from a single client.
 */
export function checkOcrRateLimit(
  ip: string,
  scope: OcrRateLimitScope,
  nowMs: number = Date.now()
): RateLimitResult {
  const key = `${scope}:${ip || "unknown"}`;
  const dayCutoff = nowMs - TWENTY_FOUR_HOURS_MS;
  const shortCutoff = nowMs - FIFTEEN_MINUTES_MS;

  pruneExpiredKeys(dayCutoff);

  const recent24h = (rateLimitStore.get(key) || []).filter((ts) => ts > dayCutoff);
  const recent15m = recent24h.filter((ts) => ts > shortCutoff);

  if (scope === "check-receipt") {
    const max15m = 6;
    const max24h = 15;

    if (recent15m.length >= max15m) {
      const oldestInWindow = recent15m[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestInWindow + FIFTEEN_MINUTES_MS - nowMs) / 1000)
      );
      rateLimitStore.set(key, recent24h);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    if (recent24h.length >= max24h) {
      const oldestInDay = recent24h[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestInDay + TWENTY_FOUR_HOURS_MS - nowMs) / 1000)
      );
      rateLimitStore.set(key, recent24h);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    recent24h.push(nowMs);
    rateLimitStore.set(key, recent24h);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.min(max15m - (recent15m.length + 1), max24h - recent24h.length),
    };
  }

  // scope === "submit-ppdb"
  const max15m = 5;
  if (recent15m.length >= max15m) {
    const oldestInWindow = recent15m[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + FIFTEEN_MINUTES_MS - nowMs) / 1000)
    );
    rateLimitStore.set(key, recent24h);
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  recent24h.push(nowMs);
  rateLimitStore.set(key, recent24h);
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: max15m - (recent15m.length + 1),
  };
}

/**
 * Records a live Google Cloud Vision API invocation against the UTC daily safety cap.
 * Not called on SHA-256 cache hits.
 */
export function recordOcrCall(nowMs: number = Date.now()): void {
  const dateKey = getUtcDateKey(nowMs);
  if (dailyCallCounter.size > 7) {
    for (const key of dailyCallCounter.keys()) {
      if (key !== dateKey) {
        dailyCallCounter.delete(key);
      }
    }
  }
  dailyCallCounter.set(dateKey, (dailyCallCounter.get(dateKey) || 0) + 1);
}

/**
 * Checks whether the global daily Vision OCR safety cap has been reached.
 * Combines the in-memory invocation count with last-24h DB registrations.
 */
export async function checkDailyOcrQuota(): Promise<DailyQuotaResult> {
  const limit = getDailyQuotaLimit();
  const inMemoryCount = dailyCallCounter.get(getUtcDateKey()) || 0;
  let dbCountLast24h = 0;

  try {
    const cutoff = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);
    const res = await db
      .select({ count: sql<number>`count(*)` })
      .from(pendaftar)
      .where(gte(pendaftar.createdAt, cutoff));
    dbCountLast24h = Number(res[0]?.count || 0);
  } catch (err) {
    console.warn("OCR quota check: DB count failed, using in-memory counter only:", err);
  }

  const usedToday = Math.max(inMemoryCount, dbCountLast24h);
  return {
    allowed: usedToday < limit,
    usedToday,
    limit,
  };
}

