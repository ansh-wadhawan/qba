/**
 * ============================================================================
 * timetableController.js — CR Timetable Handlers
 * ============================================================================
 *
 * Handles the default weekly timetable that CRs set for their class.
 *
 *   saveTimetable — Create or update the weekly schedule for the CR's class
 *   getTimetable  — Fetch the weekly schedule for the authenticated user's class
 *
 * MAINTAINER NOTES:
 *   - Each class has exactly one timetable (enforced by unique index on classId)
 *   - The weekSchedule contains slots by day name (monday–sunday)
 *   - Each day slot stores { departureSlot, returnSlot } as integer indices
 *   - A day with no classes is represented as null
 * ============================================================================
 */

const Timetable = require('../models/Timetable');
const User = require('../models/User');

/** Total number of 1-hour slots (06:00 – 22:00) */
const TOTAL_SLOTS = 17;

/** Days accepted in the weekSchedule object */
const VALID_DAYS = [
  'monday', 'tuesday', 'wednesday', 'thursday',
  'friday', 'saturday', 'sunday',
];

/**
 * Validate the weekSchedule payload.
 *
 * Checks that:
 *   - weekSchedule is a non-null object
 *   - Each day is either null (no classes) or an object with integer slots
 *   - Slot values are within the valid range [0, TOTAL_SLOTS - 1]
 *   - departureSlot < returnSlot
 *
 * @param {object} weekSchedule — The schedule payload to validate
 * @returns {string|null} Error message, or null if valid
 */
const validateWeekSchedule = (weekSchedule) => {
  if (!weekSchedule || typeof weekSchedule !== 'object') {
    return 'weekSchedule is required and must be an object.';
  }

  for (const day of VALID_DAYS) {
    const slot = weekSchedule[day];

    // null / undefined means no classes that day — allowed
    if (slot === null || slot === undefined) continue;

    if (typeof slot !== 'object') {
      return `${day} must be an object with departureSlot and returnSlot, or null.`;
    }

    const { departureSlot, returnSlot } = slot;

    if (!Number.isInteger(departureSlot) || !Number.isInteger(returnSlot)) {
      return `${day}: departureSlot and returnSlot must be integers.`;
    }

    // Validate slot range
    if (departureSlot < 0 || departureSlot >= TOTAL_SLOTS) {
      return `${day}: departureSlot must be between 0 and ${TOTAL_SLOTS - 1}.`;
    }

    if (returnSlot < 0 || returnSlot >= TOTAL_SLOTS) {
      return `${day}: returnSlot must be between 0 and ${TOTAL_SLOTS - 1}.`;
    }

    if (departureSlot >= returnSlot) {
      return `${day}: departureSlot must be before returnSlot.`;
    }
  }

  return null; // valid
};

/**
 * POST /timetable
 *
 * Saves (create or update) the default weekly timetable for the CR's class.
 *
 * The CR's classId is looked up from the database (not from the JWT payload)
 * to ensure accuracy. If the CR hasn't completed onboarding, the request
 * is rejected.
 *
 * Request body: { weekSchedule: { monday: { departureSlot, returnSlot }, ... } }
 * Response:     { success: true, timetable: object }
 */
const saveTimetable = async (req, res) => {
  try {
    const { weekSchedule } = req.body;

    // ── Validate weekSchedule ──
    const validationError = validateWeekSchedule(weekSchedule);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    // ── Look up user to get classId ──
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (!user.classId) {
      return res.status(400).json({
        success: false,
        message: 'No classId associated with your account. Complete onboarding first.',
      });
    }

    // ── Build sanitised weekSchedule (only valid days, only expected fields) ──
    const sanitised = {};
    for (const day of VALID_DAYS) {
      const slot = weekSchedule[day];
      sanitised[day] = slot
        ? { departureSlot: slot.departureSlot, returnSlot: slot.returnSlot }
        : null;
    }

    // ── Upsert timetable ──
    const timetable = await Timetable.findOneAndUpdate(
      { classId: user.classId },
      {
        weekSchedule: sanitised,
        updatedBy: user._id,
        updatedAt: new Date(),
      },
      { returnDocument: 'after', upsert: true, runValidators: true }
    );

    console.log(`[TIMETABLE] Saved for class ${user.classId} (by ${user.email})`);

    return res.status(200).json({ success: true, timetable });
  } catch (error) {
    console.error('[TIMETABLE] Save error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * GET /timetable
 *
 * Returns the default weekly timetable for the authenticated user's class.
 * Returns null if no timetable has been created yet for that class.
 *
 * Response: { success: true, timetable: object|null }
 */
const getTimetable = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (!user.classId) {
      return res.status(400).json({
        success: false,
        message: 'No classId associated with your account.',
      });
    }

    const timetable = await Timetable.findOne({ classId: user.classId });

    return res.status(200).json({ success: true, timetable: timetable || null });
  } catch (error) {
    console.error('[TIMETABLE] Fetch error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = { saveTimetable, getTimetable };
