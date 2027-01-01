import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix?: string;
  maxEntries?: number;
  message?: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Bounded in-memory fixed-window rate limiter suitable for single-instance deployments.
 */
export function createRateLimiter({
  windowMs,
  max,
  keyPrefix = 'api',
  maxEntries = 10_000,
  message = 'Too many requests. Please wait briefly and try again.',
}: RateLimitOptions) {
  const buckets = new Map<string, RateBucket>();
  let lastPruneAt = Date.now();

  function pruneExpired(now: number): void {
    if (now - lastPruneAt < windowMs && buckets.size < maxEntries) {
      return;
    }
    lastPruneAt = now;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
    // Hard cap protects heap memory if spoofed keys flood the map.
    if (buckets.size >= maxEntries) {
      const dropCount = Math.ceil(maxEntries * 0.25);
      let dropped = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        dropped += 1;
        if (dropped >= dropCount) break;
      }
    }
  }

  return function rateLimit(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    pruneExpired(now);

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientIp}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 1, resetAt: now + windowMs };
      buckets.set(key, bucket);
    } else {
      bucket.count += 1;
    }

    const remaining = Math.max(0, max - bucket.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
        },
      });
      return;
    }

    next();
  };
}
