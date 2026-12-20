// db.js
// One small PostgreSQL pool. Credentials come only from the server environment
// variable DATABASE_URL. The React client never sees this value.

import pg from 'pg';

const { Pool } = pg;

let pool = null;

/**
 * Supabase and other hosted databases need SSL. A local PostgreSQL server
 * (localhost / 127.0.0.1) does not. We decide from the URL hostname.
 */
function sslOptionFor(connectionString) {
  let hostname;
  try {
    hostname = new URL(connectionString).hostname;
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL connection string');
  }
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
    return false;
  }
  // Supabase's certificate chain is not always in the local trust store.
  // Encryption stays on; certificate verification is relaxed for compatibility.
  return { rejectUnauthorized: false };
}

/** Create the pool lazily so tests and scripts can set DATABASE_URL first. */
export function getPool() {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy server/.env.example to server/.env and add your database URL.');
  }

  pool = new Pool({
    connectionString,
    ssl: sslOptionFor(connectionString),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });

  // An idle client error must not crash the whole API process.
  pool.on('error', (error) => {
    console.error('Unexpected PostgreSQL pool error:', error.message);
  });

  return pool;
}

/** Run one parameterized SQL query. Never build SQL by joining user strings. */
export async function query(text, params) {
  return getPool().query(text, params);
}

/**
 * Run several queries as one atomic unit.
 * COMMIT on success, ROLLBACK on any error, always release the client.
 */
export async function withTransaction(work) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // The original error is more useful than a rollback failure.
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Close the pool (used by tests and graceful shutdown scripts). */
export async function closePool() {
  if (!pool) return;
  const currentPool = pool;
  pool = null;
  await currentPool.end();
}
