/**
 * ============================================================================
 * timelineController.js — Student Schedule Handlers
 * ============================================================================
 *
 * Handles CRUD for daily student bus schedules (timelines).
 *
 *   submitTimeline      — Create or update today's departure/return times
 *   getTodayTimeline    — Fetch the user's schedule for today
 *   deleteTodayTimeline — Remove today's schedule (allows re-submission)
 *
 * MAINTAINER NOTES:
 *   - Timelines store departure/return as time-strings ("H:00" or "HH:MM")
 *   - Compound index { userId, date } ensures one schedule per user per day
 *   - Date ranges cover both local-midnight and UTC-midnight storage variants
 * ============================================================================
 */

const Timeline = require('../models/Timeline');

/** Regex to validate time-string format (e.g. "8:00", "14:00", "6:00") */
const TIME_REGEX = /^\d{1,2}:\d{2}$/;

/**
 * Parse an "H:MM" or "HH:MM" time-string to total minutes.
 * Used for validation (departure must be before return).
 * @param {string} slot — Time string
 * @returns {number} Total minutes since midnight
 */
const toMinutes = (slot) => {
  const [h, m] = slot.split(':').map(Number);
  return h * 60 + m;
};

/**
 * POST /timeline
 *
 * Creates or updates a student's daily bus schedule.
 * Uses upsert so repeated submissions for the same day replace the previous entry.
 *
 * Request body: { date: string, departureSlot: string, returnSlot: string }
 * Response:     { success: true, timeline: object }
 */
const submitTimeline = async (req, res) => {
  try {
    const { date, departureSlot, returnSlot } = req.body;

    // ── Validation ──
    if (!date || !departureSlot || !returnSlot) {
      return res.status(400).json({
        success: false,
        message: 'date, departureSlot, and returnSlot are all required.',
      });
    }

    // Validate time-string format
    if (!TIME_REGEX.test(departureSlot) || !TIME_REGEX.test(returnSlot)) {
      return res.status(400).json({
        success: false,
        message: 'departureSlot and returnSlot must be in "H:MM" or "HH:MM" format.',
      });
    }

    // Departure must be earlier than return
    if (toMinutes(departureSlot) >= toMinutes(returnSlot)) {
      return res.status(400).json({
        success: false,
        message: 'departureSlot must be earlier than returnSlot.',
      });
    }

    // Validate date format
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format.',
      });
    }

    // ── Upsert (create or update) ──
    const timeline = await Timeline.findOneAndUpdate(
      { userId: req.user.id, date: parsedDate },
      { departureSlot, returnSlot },
      { returnDocument: 'after', upsert: true, runValidators: true }
    );

    return res.status(200).json({ success: true, timeline });
  } catch (error) {
    console.error('[TIMELINE] Submit error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};

/**
 * GET /timeline/today
 *
 * Fetches the authenticated user's schedule for today.
 * Returns null if no schedule has been submitted yet.
 *
 * Response: { success: true, timeline: object|null }
 */
const getTodayTimeline = async (req, res) => {
  try {
    // Build today's date range (midnight to midnight, local time)
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    const timeline = await Timeline.findOne({
      userId: req.user.id,
      date: { $gte: startOfDay, $lt: endOfDay },
    });

    return res.status(200).json({ success: true, timeline: timeline || null });
  } catch (error) {
    console.error('[TIMELINE] Fetch error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};

/**
 * DELETE /timeline/today
 *
 * Deletes the authenticated user's schedule for today.
 * Allows them to re-submit if they need to change their times.
 *
 * Response: { success: true }
 */
const deleteTodayTimeline = async (req, res) => {
  try {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    await Timeline.deleteOne({
      userId: req.user.id,
      date: { $gte: startOfDay, $lt: endOfDay },
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('[TIMELINE] Delete error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
};

module.exports = { submitTimeline, getTodayTimeline, deleteTodayTimeline };
