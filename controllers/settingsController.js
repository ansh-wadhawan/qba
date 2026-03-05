/**
 * ============================================================================
 * settingsController.js — System Settings Handlers
 * ============================================================================
 *
 * Manages global system configuration. Currently supports:
 *
 *   getRegistrationStatus — Check if new user registrations are open
 *   toggleRegistrations   — Open or close new user registrations
 *
 * MAINTAINER NOTES:
 *   - Settings are stored as a singleton document (id: 'global') in MongoDB
 *   - The SystemSettings model provides a getSettings() helper that creates
 *     the document with defaults if it doesn't exist
 * ============================================================================
 */

const SystemSettings = require('../models/SystemSettings');

/**
 * GET /admin/settings/registrations
 *
 * Returns the current registration open/closed status.
 * Response: { registrationsClosed: boolean }
 */
const getRegistrationStatus = async (_req, res) => {
  try {
    const settings = await SystemSettings.getSettings();
    return res.status(200).json({
      registrationsClosed: settings.registrationsClosed,
    });
  } catch (error) {
    console.error('[SETTINGS] Get status error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

/**
 * PATCH /admin/settings/registrations
 *
 * Toggle registration open/closed.
 *
 * Request body: { registrationsClosed: boolean }
 * Response:     { success: true, registrationsClosed: boolean }
 */
const toggleRegistrations = async (req, res) => {
  try {
    const { registrationsClosed } = req.body;

    if (typeof registrationsClosed !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'registrationsClosed must be a boolean.',
      });
    }

    const settings = await SystemSettings.getSettings();
    settings.registrationsClosed = registrationsClosed;
    settings.updatedBy = req.user.id;
    settings.updatedAt = new Date();
    await settings.save();

    console.log(`[SETTINGS] Registrations ${registrationsClosed ? 'CLOSED' : 'OPENED'} (by ${req.user.email})`);

    return res.status(200).json({
      success: true,
      registrationsClosed: settings.registrationsClosed,
    });
  } catch (error) {
    console.error('[SETTINGS] Toggle error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};

module.exports = { getRegistrationStatus, toggleRegistrations };
