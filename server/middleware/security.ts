import type { NextFunction, Request, Response } from 'express';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  // Radix UI and TipTap apply inline style attributes for layout positioning.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export interface SecurityMiddlewareOptions {
  isProduction: boolean;
  allowedOrigins: string[];
}

export function createSecurityHeadersMiddleware({ isProduction }: SecurityMiddlewareOptions) {
  return function securityHeaders(req: Request, res: Response, next: NextFunction): void {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    if (req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
    }

    next();
  };
}

/**
 * Strict allowlist CORS middleware for API endpoints.
 * Same-origin requests (no Origin header) pass through untouched.
 * Cross-origin requests only receive CORS headers if explicitly configured in ALLOWED_ORIGINS.
 */
export function createCorsMiddleware(allowedOrigins: string[]) {
  const allowSet = new Set(allowedOrigins.map((origin) => origin.replace(/\/+$/, '')));

  return function strictCors(req: Request, res: Response, next: NextFunction): void {
    const origin = req.header('origin');
    if (!origin) {
      next();
      return;
    }

    const normalizedOrigin = origin.replace(/\/+$/, '');
    const requestHost = req.header('host');
    const sameOriginHttp = requestHost ? `http://${requestHost}` === normalizedOrigin : false;
    const sameOriginHttps = requestHost ? `https://${requestHost}` === normalizedOrigin : false;

    if (sameOriginHttp || sameOriginHttps) {
      next();
      return;
    }

    if (!allowSet.has(normalizedOrigin)) {
      if (req.method === 'OPTIONS') {
        res.status(403).json({
          error: {
            code: 'CORS_ORIGIN_DENIED',
            message: 'Cross-origin request denied by server policy.',
          },
        });
        return;
      }
      // Do not emit Access-Control-Allow-Origin for untrusted origins.
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PATCH, DELETE, OPTIONS',
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-Demo-User-Id, X-Demo-User-Email',
    );
    res.setHeader('Access-Control-Max-Age', '600');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}
