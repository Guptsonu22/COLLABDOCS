import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AppDatabase } from './db.js';
import { AppError, errorHandler } from './middleware/errors.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import {
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
} from './middleware/security.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createHealthRouter } from './routes/health.js';
import { createUsersRouter } from './routes/users.js';

export interface CreateAppOptions {
  db: AppDatabase;
  maxUploadBytes: number;
  clientDistPath?: string;
  isProduction?: boolean;
  allowedOrigins?: string[];
  apiRateLimitMax?: number;
  mutationRateLimitMax?: number;
  patchRateLimitMax?: number;
  rateLimitWindowMs?: number;
}

export function createApp({
  db,
  maxUploadBytes,
  clientDistPath,
  isProduction = process.env.NODE_ENV === 'production',
  allowedOrigins = [],
  apiRateLimitMax = 180,
  mutationRateLimitMax = 30,
  patchRateLimitMax = 90,
  rateLimitWindowMs = 60_000,
}: CreateAppOptions) {
  const app = express();

  app.disable('x-powered-by');
  if (isProduction) {
    // Render runs behind a single reverse proxy; trust first hop for accurate client IPs.
    app.set('trust proxy', 1);
  }

  app.use(createSecurityHeadersMiddleware({ isProduction, allowedOrigins }));
  app.use('/api', createCorsMiddleware(allowedOrigins));
  app.use(
    '/api',
    createRateLimiter({
      windowMs: rateLimitWindowMs,
      max: apiRateLimitMax,
      keyPrefix: 'api-general',
    }),
  );

  app.use(express.json({ limit: '2mb' }));

  const mutationLimiter = createRateLimiter({
    windowMs: rateLimitWindowMs,
    max: mutationRateLimitMax,
    keyPrefix: 'api-mutation',
    message: 'Too many write or upload requests. Please slow down and try again shortly.',
  });

  const patchLimiter = createRateLimiter({
    windowMs: rateLimitWindowMs,
    max: patchRateLimitMax,
    keyPrefix: 'api-patch',
    message: 'Too many document save requests. Please wait briefly and try again.',
  });

  app.use('/api/health', createHealthRouter(db));
  app.use('/api/users', createUsersRouter(db));
  app.use(
    '/api/documents',
    createDocumentsRouter(db, maxUploadBytes, mutationLimiter, patchLimiter),
  );

  app.use('/api/*', (_req, _res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', 'API endpoint not found.'));
  });

  if (clientDistPath && fs.existsSync(clientDistPath)) {
    const indexHtmlPath = path.join(clientDistPath, 'index.html');
    app.use(express.static(clientDistPath));

    app.get('*', (_req, res, next) => {
      if (!fs.existsSync(indexHtmlPath)) {
        next();
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.use(errorHandler);

  return app;
}
