import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

interface Bucket {
  count: number;
  resetAt: number;
}

type RateLimitGlobal = typeof globalThis & {
  __tropigoRateLimitBuckets?: Map<string, Bucket>;
};

const MAX_BUCKETS = 5000;

function getBuckets(): Map<string, Bucket> {
  const globalStore = globalThis as RateLimitGlobal;
  if (!globalStore.__tropigoRateLimitBuckets) {
    globalStore.__tropigoRateLimitBuckets = new Map();
  }
  return globalStore.__tropigoRateLimitBuckets;
}

function pruneBuckets(buckets: Map<string, Bucket>, now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "127.0.0.1"
  );
}

function bucketKey(
  scope: string,
  ip: string,
  identifier?: string
): string {
  if (!identifier) return `${scope}:ip:${ip}`;
  const hash = createHash("sha256")
    .update(identifier.trim().toLowerCase())
    .digest("hex")
    .slice(0, 20);
  return `${scope}:${ip}:${hash}`;
}

export type RateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

/**
 * Limitador en memoria por instancia para endpoints públicos sensibles
 * (login, OTP, recuperación). No reemplaza un WAF, pero corta fuerza bruta
 * y spam de correos/WhatsApp desde una misma IP.
 */
export function checkRateLimit(input: {
  scope: string;
  req: NextRequest;
  identifier?: string;
  limit: number;
  windowMs: number;
}): RateLimitResult {
  const buckets = getBuckets();
  const now = Date.now();
  pruneBuckets(buckets, now);

  const key = bucketKey(input.scope, getClientIp(input.req), input.identifier);
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + input.windowMs });
    return { allowed: true, remaining: Math.max(0, input.limit - 1) };
  }

  if (current.count >= input.limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, remaining: Math.max(0, input.limit - current.count) };
}

export function clearRateLimit(input: {
  scope: string;
  req: NextRequest;
  identifier?: string;
}) {
  const buckets = getBuckets();
  buckets.delete(bucketKey(input.scope, getClientIp(input.req), input.identifier));
}
