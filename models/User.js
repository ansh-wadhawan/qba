/**
 * ============================================================================
 * models/User.js — User Account Model
 * ============================================================================
 *
 * Stores user accounts created via Google OAuth.
 *
 * FIELDS:
 *   name       — Display name from Google profile
 *   email      — Institutional email (unique, indexed, lowercase)
 *   role       — Access level: 'student' | 'cr' | 'admin'
 *   classId    — Class/section assignment (e.g. "CSE-A", null if not set)
 *   bannedUntil — If set and in the future, the user cannot log in
 *
 * INDEXES:
 *   { email: 1 } — Unique index for fast lookup during authentication
 * ============================================================================
 */

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['student', 'cr', 'admin'],
      default: 'student',
    },
    classId: {
      type: String,
      default: null,
    },
    bannedUntil: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
