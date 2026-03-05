/**
 * ============================================================================
 * routes/admin.js — Admin-Only Routes
 * ============================================================================
 *
 * All routes here require:
 *   1. Valid JWT (authMiddleware)
 *   2. Admin role (roleMiddleware('admin'))
 *
 * Routes with :userId params also validate the ID format via validateObjectId.
 *
 * Endpoints:
 *   GET    /admin/demand                   — Demand analytics for today
 *   GET    /admin/users                    — List all users
 *   PATCH  /admin/users/:userId/role       — Change a user's role
 *   PATCH  /admin/users/:userId/ban        — Ban a user for 7 days
 *   DELETE /admin/users/:userId            — Delete a user account
 *   GET    /admin/settings/registrations   — Get registration status
 *   PATCH  /admin/settings/registrations   — Toggle registration status
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const validateObjectId = require('../middleware/validateObjectId');
const {
  getDemand,
  getUsers,
  updateUserRole,
  banUser,
  deleteUser,
} = require('../controllers/adminController');
const {
  getRegistrationStatus,
  toggleRegistrations,
} = require('../controllers/settingsController');

/* ── Admin gate: all routes below require auth + admin role ── */
const adminGate = [authMiddleware, roleMiddleware('admin')];

/* ── Demand Analytics ── */
router.get('/demand', ...adminGate, getDemand);

/* ── User Management ── */
router.get('/users', ...adminGate, getUsers);

router.patch(
  '/users/:userId/role',
  ...adminGate,
  validateObjectId('userId'),
  updateUserRole
);

router.patch(
  '/users/:userId/ban',
  ...adminGate,
  validateObjectId('userId'),
  banUser
);

router.delete(
  '/users/:userId',
  ...adminGate,
  validateObjectId('userId'),
  deleteUser
);

/* ── System Settings ── */
router.get('/settings/registrations', ...adminGate, getRegistrationStatus);
router.patch('/settings/registrations', ...adminGate, toggleRegistrations);

module.exports = router;
