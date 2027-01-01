import { Router } from 'express';
import type { AppDatabase } from '../db.js';
import { mapUserRow } from '../middleware/auth.js';

export function createUsersRouter(db: AppDatabase): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, name, email, created_at FROM users ORDER BY CASE WHEN id = 'user-sonu' THEN 0 ELSE 1 END, lower(name) ASC`,
      )
      .all() as Array<{ id: string; name: string; email: string; created_at: string }>;

    res.status(200).json({
      users: rows.map(mapUserRow),
      demoAuthNotice:
        'Demo account switcher only. These seeded accounts do not provide production identity security.',
    });
  });

  return router;
}
