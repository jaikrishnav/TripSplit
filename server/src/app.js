// app.js
// Builds the Express application. Kept separate from index.js so tests can
// import the app without opening a network port.

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { query } from './db.js';
import { AppError, asyncHandler, errorHandler } from './errors.js';
import tripsRouter from './routes/trips.js';
import expensesRouter from './routes/expenses.js';
import ledgerRouter from './routes/ledger.js';
import demoRouter from './routes/demo.js';

const DEFAULT_LOCAL_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

/** CLIENT_ORIGIN may list several origins separated by commas. */
function getAllowedOrigins() {
  const configured = process.env.CLIENT_ORIGIN;
  if (!configured || configured.trim() === '') return DEFAULT_LOCAL_ORIGINS;
  return configured
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function createApp() {
  const app = express();

  // Render sits behind a proxy. Trust one hop so rate limiting sees real IPs.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Helmet sets safe HTTP response headers.
  app.use(helmet());

  // CORS allowlist. Requests without an Origin (curl, health checks, tests)
  // are allowed. Browser requests from other origins receive no CORS headers.
  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
      maxAge: 86400,
    }),
  );

  // Health check is before the limiter so uptime monitors never consume quota.
  app.get(
    '/api/health',
    asyncHandler(async (req, res) => {
      try {
        await query('SELECT 1');
        res.json({ status: 'ok', database: 'connected' });
      } catch (error) {
        console.error('[health] database check failed:', error.message);
        res.status(503).json({
          error: { code: 'DATABASE_UNAVAILABLE', message: 'The database is not reachable right now.' },
        });
      }
    }),
  );

  // Basic abuse protection: 600 API requests per IP per 15 minutes.
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (req, res) => {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment and try again.' },
      });
    },
  });
  app.use('/api', apiLimiter);

  // Request bodies are small JSON. Cap them at 100 kb.
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/trips', tripsRouter);
  app.use('/api/trips/:tripId/expenses', expensesRouter);
  app.use('/api/trips/:tripId', ledgerRouter);
  app.use('/api/demo', demoRouter);

  // Unknown route -> consistent JSON 404.
  app.use((req, res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} was not found.`));
  });

  // All errors pass through one handler for a consistent response shape.
  app.use(errorHandler);

  return app;
}
