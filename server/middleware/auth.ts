import type { NextFunction, Request, Response } from 'express';
import type { User } from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import { AppError } from './errors.js';

declare global {
  namespace Express {
    interface Request {
      demoUser?: User;
    }
  }
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  };
}

const MAX_HEADER_LENGTH = 128;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

/**
 * Transparent mock authentication for the assessment demo.
 * Resolves the active seeded account from X-Demo-User-Id (or X-Demo-User-Email).
 * NOT intended as production identity security.
 */
export function createDemoAuthMiddleware(db: AppDatabase) {
  const findById = db.prepare(`SELECT id, name, email, created_at FROM users WHERE id = ?`);
  const findByEmail = db.prepare(
    `SELECT id, name, email, created_at FROM users WHERE lower(email) = lower(?)`,
  );

  return function requireDemoUser(req: Request, _res: Response, next: NextFunction): void {
    const userIdHeader = req.header('x-demo-user-id')?.trim();
    const userEmailHeader = req.header('x-demo-user-email')?.trim();

    if (!userIdHeader && !userEmailHeader) {
      next(
        new AppError(
          401,
          'DEMO_USER_REQUIRED',
          'Select a demo user (provide X-Demo-User-Id or X-Demo-User-Email header).',
        ),
      );
      return;
    }

    if (
      (userIdHeader &&
        (userIdHeader.length > MAX_HEADER_LENGTH || CONTROL_CHAR_PATTERN.test(userIdHeader))) ||
      (userEmailHeader &&
        (userEmailHeader.length > MAX_HEADER_LENGTH || CONTROL_CHAR_PATTERN.test(userEmailHeader)))
    ) {
      next(
        new AppError(400, 'INVALID_DEMO_USER_HEADER', 'Demo user header format is invalid.'),
      );
      return;
    }

    const rowById = userIdHeader ? (findById.get(userIdHeader) as UserRow | undefined) : undefined;
    const rowByEmail = userEmailHeader
      ? (findByEmail.get(userEmailHeader) as UserRow | undefined)
      : undefined;

    if (userIdHeader && userEmailHeader) {
      if (!rowById || !rowByEmail || rowById.id !== rowByEmail.id) {
        next(
          new AppError(
            400,
            'DEMO_USER_CONFLICT',
            'Conflicting X-Demo-User-Id and X-Demo-User-Email headers were provided.',
          ),
        );
        return;
      }
    }

    const row = rowById ?? rowByEmail;

    if (!row) {
      next(
        new AppError(
          401,
          'UNKNOWN_DEMO_USER',
          'The selected demo user account does not exist.',
        ),
      );
      return;
    }

    req.demoUser = mapUserRow(row);
    next();
  };
}
