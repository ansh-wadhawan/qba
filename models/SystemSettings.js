/**
 * ============================================================================
 * models/SystemSettings.js — Global System Settings (Singleton)
 * ============================================================================
 *
 * Stores application-wide configuration as a single document in MongoDB.
 * The document uses a fixed _id of 'global' to enforce the singleton pattern.
 *
 * FIELDS:
 *   registrationsClosed — Whether new user sign-ups are blocked
 *   updatedBy           — Admin who last changed the settings
 *   updatedAt           — Timestamp of the last change
 *
 * STATIC METHODS:
 *   getSettings() — Returns the singleton document, creating it if needed
 * ============================================================================
 */

const mongoose = require('mongoose');

const systemSettingsSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'global',
    },
    registrationsClosed: {
      type: Boolean,
      default: false,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

/**
 * Returns the singleton settings document.
 * Creates it with defaults if it doesn't exist yet.
 * @returns {Promise<Document>} The global settings document
 */
systemSettingsSchema.statics.getSettings = async function () {
  let settings = await this.findById('global');
  if (!settings) {
    settings = await this.create({ _id: 'global' });
  }
  return settings;
};

module.exports = mongoose.model('SystemSettings', systemSettingsSchema);
