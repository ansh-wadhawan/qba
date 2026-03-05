/**
 * ============================================================================
 * middleware/role.js — Role-Based Access Control Middleware
 * ============================================================================
 *
 * Factory middleware that restricts route access to specific user roles.
 * Must be used AFTER authMiddleware (req.user must exist).
 *
 * USAGE:
 *   // Single role:
 *   router.get('/admin', authMiddleware, roleMiddleware('admin'), handler);
 *
 *   // Multiple roles:
 *   router.post('/', authMiddleware, roleMiddleware('student', 'cr'), handler);
 *
 * @param  {...string} allowedRoles — Roles permitted to access the route.
 * @returns {Function} Express middleware
 * ============================================================================
 */

const roleMiddleware = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions.',
      });
    }

    next();
  };
};

module.exports = roleMiddleware;
