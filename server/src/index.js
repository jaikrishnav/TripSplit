// index.js
// Server entry point. Reads server/.env, starts the HTTP server, and closes
// connections cleanly when the platform stops the process.

import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { closePool, query } from './db.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env and add your Supabase connection string.');
  process.exit(1);
}

const port = Number.parseInt(process.env.PORT || '5000', 10);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`TripSplit API listening on port ${port}`);
});

// Check the database once at startup. A failure is logged, not fatal:
// the /api/health endpoint reports the problem and the platform can retry.
query('SELECT 1')
  .then(() => console.log('Database connection OK'))
  .catch((error) => console.error('Database connection failed:', error.message));

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received. Closing server...`);

  server.close(async () => {
    try {
      await closePool();
    } catch (error) {
      console.error('Error while closing the database pool:', error.message);
    }
    process.exit(0);
  });

  // Do not hang forever if a connection will not close.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
