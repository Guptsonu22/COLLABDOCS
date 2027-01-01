import { Router } from 'express';
import type { AppDatabase } from '../db.js';
import { AppError } from '../middleware/errors.js';

export function createHealthRouter(db: AppDatabase): Router {
  const router = Router();

  router.get('/', (_req, res, next) => {
    try {
      db.prepare('SELECT 1').get();
      res.status(200).json({
        status: 'ok',
        database: 'connected',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    } catch {
      next(new AppError(503, 'DATABASE_UNAVAILABLE', 'Database health check failed.'));
    }
  });

  return router;
}
