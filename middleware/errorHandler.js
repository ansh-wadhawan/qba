/**
 * ============================================================================
 * errorHandler.js — Centralized Error-Handling Middleware
 * ============================================================================
 *
 * Express error-handling middleware that catches any error thrown or passed
 * via next(err) in route handlers. It ensures:
 *
 *   1. A consistent JSON response shape: { success: false, message: '...' }
 *   2. Stack traces are never leaked to the client
 *   3. All unexpected errors are logged server-side for debugging
 *
 * USAGE:
 *   Register this AFTER all routes in server.js:
 *     app.use(errorHandler);
 *
 * MAINTAINER NOTES:
 *   - Mongoose ValidationError is caught and returned as 400.
 *   - Mongoose CastError (e.g. invalid ObjectId) is returned as 400.
 *   - All other errors default to 500.
 * ============================================================================
 */

const errorHandler = (err, _req, res, _next) => {
  // Log the full error server-side for debugging
  console.error(`[ERROR] ${err.message}`, err.stack);

  // Mongoose validation error (e.g. missing required field)
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  // Mongoose CastError (e.g. invalid ObjectId format)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path}: ${err.value}`,
    });
  }

  // Default: Internal server error (hide details from client)
  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: statusCode === 500 ? 'Internal server error.' : err.message,
  });
};

module.exports = errorHandler;
