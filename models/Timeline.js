/**
 * ============================================================================
 * models/Timeline.js — Student Daily Schedule Model
 * ============================================================================
 *
 * Stores a student's bus schedule for a specific day.
 *
 * FIELDS:
 *   userId        — Reference to the User who submitted the schedule
 *   date          — The calendar date this schedule is for (stored as midnight)
 *   departureSlot — Time the student departs (e.g. "8:00")
 *   returnSlot    — Time the student returns (e.g. "17:00")
 *
 * INDEXES:
 *   { userId, date } — Compound unique index (one schedule per student per day)
 *   { date }         — Simple index for the daily cleanup job
 * ============================================================================
 */

const mongoose = require('mongoose');

const timelineSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
    date: {
      type: Date,
      required: [true, 'date is required'],
    },
    departureSlot: {
      type: String,
      required: [true, 'departureSlot is required'],
      trim: true,
    },
    returnSlot: {
      type: String,
      required: [true, 'returnSlot is required'],
      trim: true,
    },
  },
  { timestamps: true }
);

// Compound index: one schedule per student per day, fast lookups by user+date
timelineSchema.index({ userId: 1, date: 1 }, { unique: true });

// Simple index on date: speeds up the daily cleanup query (delete old timelines)
timelineSchema.index({ date: 1 });

module.exports = mongoose.model('Timeline', timelineSchema);
