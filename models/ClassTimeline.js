/**
 * ============================================================================
 * models/ClassTimeline.js — CR Class Timeline Override Model
 * ============================================================================
 *
 * Stores a temporary daily schedule override for an entire class,
 * created by the Class Representative (CR). Acts as a middle-priority
 * fallback between individual student timelines and the weekly timetable.
 *
 * PRIORITY ORDER:
 *   1. Personal Student Timeline (highest)
 *   2. CR Class Timeline (this model — expires after 24 hours)
 *   3. Weekly Class Timetable (lowest)
 *
 * FIELDS:
 *   classId       — Class this timeline applies to (e.g. "CSE-A")
 *   date          — The calendar date this override is for
 *   departureSlot — Departure time as a slot index (0 = 06:00)
 *   returnSlot    — Return time as a slot index
 *   createdBy     — Reference to the CR user who created this
 *   expiresAt     — Auto-deletion time (createdAt + 24 hours)
 *
 * INDEXES:
 *   { classId, date } — Unique: one class timeline per class per day
 *   { expiresAt }     — TTL index: MongoDB auto-deletes expired documents
 *
 * MAINTAINER NOTES:
 *   - Slot values are integer indices (0 = 06:00, 1 = 07:00, … 16 = 22:00)
 *   - The TTL index ensures expired documents are cleaned up automatically
 *     (~every 60 seconds by MongoDB's background thread)
 *   - A backup cleanup also runs in server.js as a secondary safeguard
 * ============================================================================
 */

const mongoose = require('mongoose');

const classTimelineSchema = new mongoose.Schema(
  {
    classId: {
      type: String,
      required: [true, 'classId is required'],
    },
    date: {
      type: Date,
      required: [true, 'date is required'],
    },
    departureSlot: {
      type: Number,
      required: [true, 'departureSlot is required'],
    },
    returnSlot: {
      type: Number,
      required: [true, 'returnSlot is required'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required'],
    },
  },
  { timestamps: true }
);

// One class timeline per class per day
classTimelineSchema.index({ classId: 1, date: 1 }, { unique: true });

// TTL index: MongoDB auto-deletes documents when expiresAt passes
classTimelineSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('ClassTimeline', classTimelineSchema);
