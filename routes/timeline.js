/**
 * ============================================================================
 * routes/timeline.js — Timeline (Daily Schedule) Routes
 * ============================================================================
 *
 * Student and CR routes for managing daily bus schedules.
 *
 * Endpoints:
 *   GET    /timeline/today — Fetch today's schedule for the authenticated user
 *   POST   /timeline       — Create or update today's schedule
 *   DELETE /timeline/today — Delete today's schedule (allows re-submission)
 *
 * ACCESS:
 *   All routes require authentication + student or cr role.
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { submitTimeline, getTodayTimeline, deleteTodayTimeline } = require('../controllers/timelineController');

/* ── All routes require auth + student/cr role ── */
const scheduleGate = [authMiddleware, roleMiddleware('student', 'cr')];

router.get('/today', ...scheduleGate, getTodayTimeline);
router.post('/', ...scheduleGate, submitTimeline);
router.delete('/today', ...scheduleGate, deleteTodayTimeline);

module.exports = router;
