// scripts/migrate.js
// Applies db/migrations/001_init.sql. The SQL is idempotent, so running this
// more than once is safe. Usage: npm run migrate (from /server).

import dotenv from 'dotenv';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { closePool, query } from '../src/db.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Add it to server/.env first.');
  }
  const sql = readFileSync(new URL('../db/migrations/001_init.sql', import.meta.url), 'utf8');
  await query(sql);
  console.log('Migration 001_init.sql applied successfully.');
}

main()
  .catch((error) => {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
