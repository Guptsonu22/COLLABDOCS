import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

export interface AppConfig {
  port: number;
  nodeEnv: string;
  databasePath: string;
  maxUploadBytes: number;
  clientDistPath: string;
  allowedOrigins: string[];
}

export function loadConfig(): AppConfig {
  const parsedPort = Number(process.env.PORT ?? '3001');
  const parsedMaxUpload = Number(process.env.MAX_UPLOAD_BYTES ?? String(1024 * 1024));
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    databasePath: process.env.DATABASE_PATH
      ? path.resolve(process.env.DATABASE_PATH)
      : path.resolve(process.cwd(), 'data', 'collabdocs.sqlite'),
    maxUploadBytes:
      Number.isFinite(parsedMaxUpload) && parsedMaxUpload > 0 ? parsedMaxUpload : 1024 * 1024,
    clientDistPath: process.env.CLIENT_DIST_PATH
      ? path.resolve(process.env.CLIENT_DIST_PATH)
      : path.resolve(process.cwd(), 'dist'),
    allowedOrigins,
  };
}
