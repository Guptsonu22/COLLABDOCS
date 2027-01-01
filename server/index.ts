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

function shutdown(signal: string): void {
  console.log(`Received ${signal}. Closing server gracefully...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
