/**
 * ============================================================================
 * classTimelineController.js — CR Class Timeline Handlers
 * ============================================================================
 *
 * Handles CRUD for the CR's class-level daily schedule override.
 *
 *   saveClassTimeline   — Create or update today's class timeline
 *   getClassTimeline    — Fetch the class timeline for a given date
 *   deleteClassTimeline — Remove the class timeline for today
 *
 * MAINTAINER NOTES:
 *   - Only CRs may call these endpoints (enforced by route middleware)
 *   - The CR's classId is looked up from the database, not the JWT
 *   - expiresAt is set to 24 hours after creation
 *   - Slot values are integer indices (0 = 06:00, 1 = 07:00, etc.)
 * ============================================================================
 */

const ClassTimeline = require('../models/ClassTimeline');
const User = require('../models/User');

/** Total number of 1-hour slots (06:00 – 22:00) */
const TOTAL_SLOTS = 17;

/**
 * POST /cr/class-timeline
 *
 * Creates or updates the class timeline override for a given date.
 * The CR's classId is fetched from the database to ensure accuracy.
 *
 * Request body: { date: "YYYY-MM-DD", departureSlot: number, returnSlot: number }
 * Response:     { success: true, classTimeline: object }
 */
const saveClassTimeline = async (req, res) => {
  try {
    const { date, departureSlot, returnSlot } = req.body;

    // ── Validation ──
    if (date === undefined || departureSlot === undefined || returnSlot === undefined) {
      return res.status(400).json({
        success: false,
        message: 'date, departureSlot, and returnSlot are all required.',
      });
    }

    if (!Number.isInteger(departureSlot) || !Number.isInteger(returnSlot)) {
      return res.status(400).json({
        success: false,
        message: 'departureSlot and returnSlot must be integers.',
      });
    }

    if (departureSlot < 0 || departureSlot >= TOTAL_SLOTS) {
      return res.status(400).json({
        success: false,
        message: `departureSlot must be between 0 and ${TOTAL_SLOTS - 1}.`,
      });
    }

    if (returnSlot < 0 || returnSlot >= TOTAL_SLOTS) {
      return res.status(400).json({
        success: false,
        message: `returnSlot must be between 0 and ${TOTAL_SLOTS - 1}.`,
      });
    }

    if (departureSlot >= returnSlot) {
      return res.status(400).json({
        success: false,
        message: 'departureSlot must be before returnSlot.',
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

    // ── Look up CR's classId ──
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

    // ── Upsert class timeline ──
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // +24 hours

    const classTimeline = await ClassTimeline.findOneAndUpdate(
      { classId: user.classId, date: parsedDate },
      {
        departureSlot,
        returnSlot,
        createdBy: user._id,
        expiresAt,
      },
      { returnDocument: 'after', upsert: true, runValidators: true }
    );

    console.log(`[CLASS_TIMELINE] Saved for class ${user.classId} on ${date} (by ${user.email})`);

    return res.status(200).json({ success: true, classTimeline });
  } catch (error) {
    console.error('[CLASS_TIMELINE] Save error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * GET /cr/class-timeline?date=YYYY-MM-DD
 *
 * Returns the class timeline for the given date, if it exists and hasn't expired.
 * The CR's classId is fetched from the database.
 *
 * Response: { success: true, classTimeline: object|null }
 */
const getClassTimeline = async (req, res) => {
  try {
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        message: 'date query parameter is required.',
      });
    }

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format.',
      });
    }

    // ── Look up CR's classId ──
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

    // Find class timeline for the date (only if not expired)
    const classTimeline = await ClassTimeline.findOne({
      classId: user.classId,
      date: parsedDate,
      expiresAt: { $gt: new Date() },
    });

    return res.status(200).json({ success: true, classTimeline: classTimeline || null });
  } catch (error) {
    console.error('[CLASS_TIMELINE] Fetch error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * DELETE /cr/class-timeline
 *
 * Deletes the class timeline for today for the CR's class.
 *
 * Response: { success: true }
 */
const deleteClassTimeline = async (req, res) => {
  try {
    // ── Look up CR's classId ──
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

    // Build today's date range
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    await ClassTimeline.deleteOne({
      classId: user.classId,
      date: { $gte: startOfDay, $lt: endOfDay },
    });

    console.log(`[CLASS_TIMELINE] Cleared for class ${user.classId} (by ${user.email})`);

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('[CLASS_TIMELINE] Delete error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = { saveClassTimeline, getClassTimeline, deleteClassTimeline };
