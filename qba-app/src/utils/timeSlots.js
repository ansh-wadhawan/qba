/**
 * ============================================================================
 * utils/timeSlots.js — Shared Time Slot Constants & Helpers
 * ============================================================================
 *
 * Centralizes the time-slot configuration used across multiple components
 * (StudentHome, CRTimetable) to avoid duplication.
 *
 * This module defines:
 *   - START_HOUR / END_HOUR / TOTAL_SLOTS — Timeline boundaries
 *   - HOURS_DISPLAY — Even-hour labels for the axis header
 *   - ALL_HOURS — Every hour for grid lines
 *   - slotToTime() — Convert slot index → "H:00" display string
 *   - timeToSlot() — Convert "H:00" string → slot index
 *
 * MAINTAINER NOTES:
 *   - If you change the slot range, update both this file AND the backend
 *     adminController.js which has its own copy of these constants.
 * ============================================================================
 */

/** First hour shown on the timeline */
export const START_HOUR = 6;

/** Last hour shown on the timeline */
export const END_HOUR = 22;

/** Total number of 1-hour slots across the timeline */
export const TOTAL_SLOTS = END_HOUR - START_HOUR + 1; // 17 slots (6:00–22:00)

/**
 * Hours to display as axis labels (every 2 hours for readability).
 * E.g. 6:00, 8:00, 10:00, ..., 22:00
 */
export const HOURS_DISPLAY = [];
for (let i = START_HOUR; i <= END_HOUR; i += 2) {
  HOURS_DISPLAY.push(i);
}

/** All hours — used for vertical grid lines (every hour) */
export const ALL_HOURS = [];
for (let i = START_HOUR; i <= END_HOUR; i++) {
  ALL_HOURS.push(i);
}

/**
 * Convert a slot index to a human-readable time string.
 * @param {number} slot — Slot index (0 = START_HOUR:00)
 * @returns {string} Time in "H:00" format (e.g. "8:00", "14:00")
 */
export const slotToTime = (slot) => {
  const hour = START_HOUR + slot;
  return `${hour}:00`;
};

/**
 * Convert a time string back to a slot index.
 * @param {string} time — Time in "H:MM" or "HH:MM" format
 * @returns {number} Slot index (-1 if invalid)
 */
export const timeToSlot = (time) => {
  if (!time) return -1;
  const [h] = time.split(':').map(Number);
  if (isNaN(h)) return -1;
  return h - START_HOUR;
};
