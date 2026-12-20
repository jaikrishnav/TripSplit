// errors.js
// Every API error uses the same JSON shape:
//   { "error": { "code": "MACHINE_CODE", "message": "Human readable text", "details": ... } }
// `details` is optional (validation issues, usage counts, ...).

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Wrap an async Express handler so rejected promises reach the error middleware. */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/** Convert any thrown error into the consistent JSON error response. */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    const body = { error: { code: error.code, message: error.message } };
    if (error.details !== undefined) body.error.details = error.details;
    res.status(error.status).json(body);
    return;
  }

  // Body parser errors: malformed JSON or a body that is too large.
  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
    });
    return;
  }
  if (error?.type === 'entity.too.large') {
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' },
    });
    return;
  }

  // Database constraint errors that can still reach us from a race.
  if (error?.code === '23505') {
    res.status(409).json({
      error: { code: 'CONFLICT', message: 'That value already exists. Please use a different one.' },
    });
    return;
  }
  if (error?.code === '23503') {
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'This change conflicts with existing data. Remove the related records first.',
      },
    });
    return;
  }
  if (error?.code === '22P02') {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'One of the identifiers has an invalid format.' },
    });
    return;
  }

  // Never send stack traces or database details to the client.
  console.error(`[error] ${req.method} ${req.originalUrl}:`, error?.message || error);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Please try again.' },
  });
}
