/**
 * ============================================================================
 * validateObjectId.js — MongoDB ObjectId Parameter Validator
 * ============================================================================
 *
 * Factory middleware that validates a named route parameter is a valid
 * MongoDB ObjectId. Returns 400 with a clear message if the ID is malformed,
 * preventing Mongoose CastError 500s downstream.
 *
 * USAGE:
 *   const validateObjectId = require('../middleware/validateObjectId');
 *   router.patch('/users/:userId/role', validateObjectId('userId'), handler);
 *
 * @param {string} paramName — The route parameter name to validate.
 * @returns {Function} Express middleware.
 * ============================================================================
 */

const mongoose = require('mongoose');

const validateObjectId = (paramName) => {
  return (req, res, next) => {
    const value = req.params[paramName];

    if (!mongoose.Types.ObjectId.isValid(value)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${paramName}: "${value}" is not a valid ID.`,
      });
    }

    next();
  };
};

module.exports = validateObjectId;
