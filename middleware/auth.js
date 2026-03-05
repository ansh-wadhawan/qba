/**
 * ============================================================================
 * middleware/auth.js — JWT Authentication Middleware
 * ============================================================================
 *
 * Validates the JWT from the Authorization header and attaches the decoded
 * payload to req.user for downstream handlers.
 *
 * USAGE:
 *   router.get('/protected', authMiddleware, handler);
 *
 * EXPECTED HEADER:
 *   Authorization: Bearer <jwt-token>
 *
 * ON SUCCESS:
 *   req.user = { id, email, role }
 *
 * ON FAILURE:
 *   Returns 401 { success: false, message: '...' }
 * ============================================================================
 */

const { verifyToken } = require('../services/jwtService');

const authMiddleware = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    // Attach decoded user payload for downstream middleware and handlers
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token.',
    });
  }
};

module.exports = authMiddleware;
