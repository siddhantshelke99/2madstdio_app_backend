import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
  skip?: (req: Request) => boolean;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const MAX_TRACKED_BUCKETS = 10000;

/**
 * Extract normalized client IP while respecting Express `trust proxy` settings.
 */
function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * Create a lightweight, dependency-free fixed-window IP rate limiter middleware.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, RateLimitBucket>();

  const sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(options.windowMs, 60_000));
  sweepTimer.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (env.NODE_ENV === 'test' || options.skip?.(req)) {
      next();
      return;
    }

    const now = Date.now();
    const key = `${options.keyPrefix}:${getClientIp(req)}`;
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      if (!bucket && buckets.size >= MAX_TRACKED_BUCKETS) {
        for (const [existingKey, existingBucket] of buckets.entries()) {
          if (existingBucket.resetAt <= now) {
            buckets.delete(existingKey);
          }
        }
        if (buckets.size >= MAX_TRACKED_BUCKETS) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey) buckets.delete(oldestKey);
        }
      }
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, options.maxRequests - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(options.maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (bucket.count > options.maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        success: false,
        message:
          options.message ||
          'Too many requests from this IP address. Please wait a few minutes and try again.',
      });
      return;
    }

    next();
  };
}

// Strict brute-force protection for admin authentication and OTP reset endpoints
export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
});

// Spam & flood protection for public student registration and studio inquiry forms
export const publicSubmissionRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  keyPrefix: 'public-submit',
  message: 'Too many form submissions received. Please wait a few minutes and try again.',
});

// Baseline API rate limit (excludes Meta webhook delivery and health checks)
export const apiRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 300,
  keyPrefix: 'api-v1',
  skip: (req) => req.path.startsWith('/webhooks') || req.path === '/health',
});
