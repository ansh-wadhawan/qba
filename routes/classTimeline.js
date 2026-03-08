/**
 * ============================================================================
 * routes/classTimeline.js — CR Class Timeline Routes
 * ============================================================================
 *
 * Routes for managing class-level daily schedule overrides.
 *
 * Endpoints:
 *   POST   /cr/class-timeline — Create/update class timeline (CR only)
 *   GET    /cr/class-timeline — Fetch class timeline for a date (CR only)
 *   DELETE /cr/class-timeline — Delete today's class timeline (CR only)
 *
 * ACCESS:
 *   All routes require authentication + CR role.
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const {
  saveClassTimeline,
  getClassTimeline,
  deleteClassTimeline,
} = require('../controllers/classTimelineController');

/* ── All routes require auth + CR role ── */
const crGate = [authMiddleware, roleMiddleware('cr')];

router.post('/class-timeline', ...crGate, saveClassTimeline);
router.get('/class-timeline', ...crGate, getClassTimeline);
router.delete('/class-timeline', ...crGate, deleteClassTimeline);

module.exports = router;
