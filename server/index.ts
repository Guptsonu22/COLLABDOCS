import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { initDatabase } from './db.js';

const config = loadConfig();
const db = initDatabase(config.databasePath);

const app = createApp({
  db,
  maxUploadBytes: config.maxUploadBytes,
  clientDistPath: config.clientDistPath,
  isProduction: config.nodeEnv === 'production',
  allowedOrigins: config.allowedOrigins,
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`CollabDocs server listening on http://0.0.0.0:${config.port}`);
  console.log(`Environment: ${config.nodeEnv}`);
  console.log(`SQLite database: ${config.databasePath}`);
});

let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}. Closing server gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('Graceful shutdown timed out. Closing SQLite and exiting.');
    try {
      db.close();
    } catch {
      // Ignore double-close errors during forced exit.
    }
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close(() => {
    clearTimeout(forceExitTimer);
    db.close();
    console.log('SQLite database closed cleanly.');
    process.exit(0);
  });

  // Drop idle HTTP keep-alive connections so Render redeploys do not hang.
  server.closeIdleConnections?.();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
