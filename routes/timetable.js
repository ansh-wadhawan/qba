/**
 * ============================================================================
 * routes/timetable.js — CR Timetable Routes
 * ============================================================================
 *
 * Routes for managing class weekly timetables.
 *
 * Endpoints:
 *   POST /timetable — Save/update the weekly timetable (CR only)
 *   GET  /timetable — Fetch the weekly timetable (CR and student)
 *
 * ACCESS:
 *   POST requires CR role.
 *   GET requires student or CR role.
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/auth');
const roleMiddleware = require('../middleware/role');
const { saveTimetable, getTimetable } = require('../controllers/timetableController');

// CR-only: save/update the class timetable
router.post('/', authMiddleware, roleMiddleware('cr'), saveTimetable);

// Student + CR: view the class timetable
router.get('/', authMiddleware, roleMiddleware('cr', 'student'), getTimetable);

module.exports = router;
