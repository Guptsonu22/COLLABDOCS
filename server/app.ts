import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AppDatabase } from './db.js';
import { AppError, errorHandler } from './middleware/errors.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createHealthRouter } from './routes/health.js';
import { createUsersRouter } from './routes/users.js';

export interface CreateAppOptions {
  db: AppDatabase;
  maxUploadBytes: number;
  clientDistPath?: string;
}

export function createApp({ db, maxUploadBytes, clientDistPath }: CreateAppOptions) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use('/api/health', createHealthRouter(db));
  app.use('/api/users', createUsersRouter(db));
  app.use('/api/documents', createDocumentsRouter(db, maxUploadBytes));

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
