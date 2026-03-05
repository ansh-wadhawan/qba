/**
 * ============================================================================
 * models/Timetable.js — Class Weekly Timetable Model
 * ============================================================================
 *
 * Stores the default weekly bus schedule for a class, managed by the CR.
 *
 * FIELDS:
 *   classId      — Class identifier (e.g. "CSE-A"), unique index
 *   weekSchedule — Object with 7 day keys, each null or { departureSlot, returnSlot }
 *   updatedBy    — Reference to the CR user who last updated this timetable
 *   updatedAt    — Timestamp of last update
 *
 * INDEXES:
 *   { classId: 1 } — Unique index (one timetable per class)
 *
 * MAINTAINER NOTES:
 *   - Slot values are integer indices (0 = 06:00, 1 = 07:00, etc.)
 *   - A day with no classes should be stored as null, not omitted
 * ============================================================================
 */

const mongoose = require('mongoose');

/**
 * Sub-schema for a single day's schedule slot.
 * Both fields are required when the sub-document is present;
 * a day with no classes should be set to null instead.
 */
const daySlotSchema = new mongoose.Schema(
  {
    departureSlot: {
      type: Number,
      required: [true, 'departureSlot is required'],
    },
    returnSlot: {
      type: Number,
      required: [true, 'returnSlot is required'],
    },
  },
  { _id: false }
);

const timetableSchema = new mongoose.Schema(
  {
    classId: {
      type: String,
      required: [true, 'classId is required'],
    },
    weekSchedule: {
      monday: { type: daySlotSchema, default: null },
      tuesday: { type: daySlotSchema, default: null },
      wednesday: { type: daySlotSchema, default: null },
      thursday: { type: daySlotSchema, default: null },
      friday: { type: daySlotSchema, default: null },
      saturday: { type: daySlotSchema, default: null },
      sunday: { type: daySlotSchema, default: null },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'updatedBy is required'],
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

// One timetable per class
timetableSchema.index({ classId: 1 }, { unique: true });

module.exports = mongoose.model('Timetable', timetableSchema);
