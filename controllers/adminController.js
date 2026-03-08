/**
 * ============================================================================
 * adminController.js — Admin Business Logic
 * ============================================================================
 *
 * Contains handlers for admin-only operations:
 *
 *   getDemand      — Aggregate bus demand per time slot for today
 *   getUsers       — List all users
 *   updateUserRole — Change a user's role (student ↔ cr)
 *   banUser        — Suspend a user for 7 days
 *   deleteUser     — Permanently remove a user account
 *
 * ARCHITECTURE NOTES:
 *   - Demand calculation uses a three-tier priority system:
 *     1. Individual Timeline (student submitted for today) — highest
 *     2. CR Class Timeline (class-level override for today) — middle
 *     3. Class Timetable (CR's default weekly schedule) — lowest
 *   - Expired class timelines are ignored during aggregation
 *   - All user-management actions protect admin accounts from modification
 *   - Admin cannot ban/delete themselves as an additional safeguard
 * ============================================================================
 */

const User = require('../models/User');
const Timeline = require('../models/Timeline');
const ClassTimeline = require('../models/ClassTimeline');
const Timetable = require('../models/Timetable');


/* ══════════════════════════════════════════════════════════════════════════════
 * SLOT HELPERS
 * ══════════════════════════════════════════════════════════════════════════════ */

/** Hour at which slot 0 begins */
const SLOT_ORIGIN_HOUR = 6;

/** Total number of 1-hour slots (06:00 – 22:00) */
const TOTAL_SLOTS = 17;

/**
 * Convert a slot index to an "HH:MM" label.
 *   slot 0  → "06:00"
 *   slot 4  → "10:00"
 * @param {number} idx — Slot index (0-based)
 * @returns {string} Time in "HH:MM" format
 */
const slotToTime = (idx) => {
  const h = SLOT_ORIGIN_HOUR + idx;
  return `${String(h).padStart(2, '0')}:00`;
};

/**
 * Convert an "H:MM" or "HH:MM" time-string to a slot index.
 * Rounds to the nearest whole slot.
 *   "06:00" → 0
 *   "10:00" → 4
 * @param {string} timeStr — Time string to convert
 * @returns {number} Slot index
 */
const timeToSlot = (timeStr) => {
  const [h, m] = timeStr.split(':').map(Number);
  const totalMinutes = h * 60 + m;
  const originMinutes = SLOT_ORIGIN_HOUR * 60;
  return Math.round((totalMinutes - originMinutes) / 60);
};

/** Day-of-week names indexed by JS Date.getDay() (0 = Sunday) */
const DAY_NAMES = [
  'sunday', 'monday', 'tuesday', 'wednesday',
  'thursday', 'friday', 'saturday',
];


/* ══════════════════════════════════════════════════════════════════════════════
 * DEMAND ANALYTICS
 * ══════════════════════════════════════════════════════════════════════════════ */

/**
 * GET /admin/demand
 *
 * Aggregates departure and return counts per hourly slot for today.
 *
 * For each student/CR:
 *   1. If they have a personal Timeline entry for today → use it
 *   2. If a CR Class Timeline exists for their class today (not expired) → use it
 *   3. Otherwise, fall back to the class Timetable default for today's day
 *   4. If none exist, the student is skipped
 *
 * Response shape:
 *   { success, date, dayOfWeek, totalStudents, departures[], returns[] }
 */
const getDemand = async (req, res) => {
  try {
    // ── 1. Build today's date range ──
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    const dayOfWeek = DAY_NAMES[now.getDay()];

    // Build a UTC-midnight date to match timelines stored via
    // new Date("YYYY-MM-DD") which resolves to UTC midnight
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const utcMidnight = new Date(dateStr);

    // Query range covers both local-midnight AND UTC-midnight storage variants
    const queryStart = new Date(Math.min(startOfDay.getTime(), utcMidnight.getTime()));
    const queryEnd = new Date(Math.max(endOfDay.getTime(), utcMidnight.getTime() + 86400000));

    // ── 2. Batch-fetch all required data (4 parallel queries) ──
    const [students, timelines, classTimelines, timetables] = await Promise.all([
      User.find({ role: { $in: ['student', 'cr'] } }).lean(),
      Timeline.find({ date: { $gte: queryStart, $lt: queryEnd } }).lean(),
      ClassTimeline.find({
        date: { $gte: queryStart, $lt: queryEnd },
        expiresAt: { $gt: now },
      }).lean(),
      Timetable.find({}).lean(),
    ]);

    // ── 3. Build fast lookup maps ──
    const timelineByUserId = {};
    for (const tl of timelines) {
      timelineByUserId[tl.userId.toString()] = tl;
    }

    const classTimelineByClassId = {};
    for (const ct of classTimelines) {
      classTimelineByClassId[ct.classId] = ct;
    }

    const timetableByClassId = {};
    for (const tt of timetables) {
      timetableByClassId[tt.classId] = tt;
    }

    // ── 4. Aggregate counts per slot ──
    const departures = new Array(TOTAL_SLOTS).fill(0);
    const returns = new Array(TOTAL_SLOTS).fill(0);

    for (const student of students) {
      const timeline = timelineByUserId[student._id.toString()];

      let depSlot = null;
      let retSlot = null;

      if (timeline) {
        // Priority 1: Individual timeline (stores slots as time-strings)
        depSlot = timeToSlot(timeline.departureSlot);
        retSlot = timeToSlot(timeline.returnSlot);
      } else if (student.classId && classTimelineByClassId[student.classId]) {
        // Priority 2: CR Class Timeline override (stores slots as integers)
        const ct = classTimelineByClassId[student.classId];
        depSlot = ct.departureSlot;
        retSlot = ct.returnSlot;
      } else if (student.classId) {
        // Priority 3: Class timetable default
        const tt = timetableByClassId[student.classId];
        if (tt && tt.weekSchedule && tt.weekSchedule[dayOfWeek]) {
          depSlot = tt.weekSchedule[dayOfWeek].departureSlot;
          retSlot = tt.weekSchedule[dayOfWeek].returnSlot;
        }
      }

      // Increment counts (skip if no schedule found or out of range)
      if (depSlot !== null && depSlot >= 0 && depSlot < TOTAL_SLOTS) {
        departures[depSlot]++;
      }
      if (retSlot !== null && retSlot >= 0 && retSlot < TOTAL_SLOTS) {
        returns[retSlot]++;
      }
    }

    // ── 5. Build response arrays ──
    const departureSlots = [];
    const returnSlots = [];

    for (let i = 0; i < TOTAL_SLOTS; i++) {
      departureSlots.push({ slot: i, time: slotToTime(i), count: departures[i] });
      returnSlots.push({ slot: i, time: slotToTime(i), count: returns[i] });
    }

    return res.status(200).json({
      success: true,
      date: dateStr,
      dayOfWeek,
      totalStudents: students.length,
      departures: departureSlots,
      returns: returnSlots,
    });
  } catch (error) {
    console.error('[ADMIN] Demand error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};


/* ══════════════════════════════════════════════════════════════════════════════
 * USER MANAGEMENT
 * ══════════════════════════════════════════════════════════════════════════════ */

/**
 * GET /admin/users
 *
 * Returns all users with fields needed for the admin management table.
 * Results are sorted alphabetically by name.
 */
const getUsers = async (_req, res) => {
  try {
    const users = await User.find({})
      .select('name email role classId bannedUntil')
      .sort({ name: 1 })
      .lean();

    const result = users.map((u) => ({
      id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      classId: u.classId,
      bannedUntil: u.bannedUntil || null,
    }));

    return res.status(200).json(result);
  } catch (error) {
    console.error('[ADMIN] Get users error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * PATCH /admin/users/:userId/role
 *
 * Change a user's role. Only student ↔ cr transitions are allowed.
 * Admin roles are protected and cannot be changed.
 */
const updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    // Validate requested role
    if (!role || !['student', 'cr'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Role must be "student" or "cr".',
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    // Cannot change admin role
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot modify admin role.' });
    }

    user.role = role;
    await user.save();

    console.log(`[ADMIN] Role changed: ${user.email} → ${role} (by ${req.user.email})`);

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        classId: user.classId,
        bannedUntil: user.bannedUntil,
      },
    });
  } catch (error) {
    console.error('[ADMIN] Update role error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * PATCH /admin/users/:userId/ban
 *
 * Ban a user for 7 days. Sets bannedUntil to now + 7 days.
 * Also deletes all of the user's timeline entries.
 *
 * Safety checks:
 *   - Cannot ban an admin
 *   - Cannot ban yourself
 */
const banUser = async (req, res) => {
  try {
    const { userId } = req.params;

    // Prevent admin from banning themselves
    if (userId === req.user.id) {
      return res.status(403).json({ success: false, message: 'Cannot ban yourself.' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot ban an admin.' });
    }

    // Set ban for 7 days from now
    const bannedUntil = new Date();
    bannedUntil.setDate(bannedUntil.getDate() + 7);
    user.bannedUntil = bannedUntil;
    await user.save();

    // Delete banned user's timelines (they can't use the bus while banned)
    await Timeline.deleteMany({ userId: user._id });

    console.log(`[ADMIN] User banned: ${user.email} until ${bannedUntil.toISOString()} (by ${req.user.email})`);

    return res.status(200).json({
      success: true,
      bannedUntil: bannedUntil.toISOString().split('T')[0],
    });
  } catch (error) {
    console.error('[ADMIN] Ban user error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * DELETE /admin/users/:userId
 *
 * Permanently delete a user account and their timelines.
 *
 * Safety checks:
 *   - Cannot delete an admin
 *   - Cannot delete yourself
 */
const deleteUser = async (req, res) => {
  try {
    const { userId } = req.params;

    // Prevent admin from deleting themselves
    if (userId === req.user.id) {
      return res.status(403).json({ success: false, message: 'Cannot delete yourself.' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot delete an admin account.' });
    }

    // Delete user's timelines first, then the user
    await Timeline.deleteMany({ userId: user._id });
    await User.findByIdAndDelete(userId);

    console.log(`[ADMIN] User deleted: ${user.email} (by ${req.user.email})`);

    return res.status(200).json({ success: true, message: 'User deleted.' });
  } catch (error) {
    console.error('[ADMIN] Delete user error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = { getDemand, getUsers, updateUserRole, banUser, deleteUser };
