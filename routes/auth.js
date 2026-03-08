/**
 * ============================================================================
 * routes/auth.js — Authentication Routes
 * ============================================================================
 *
 * Handles user authentication via Google OAuth and post-login class selection.
 *
 * Endpoints:
 *   POST /auth/google  — Verify Google ID token, create/login user, return JWT
 *   PATCH /auth/class  — Update authenticated user's class/section assignment
 *
 * SECURITY NOTES:
 *   - Domain restriction temporarily removed for testing (any Google account allowed)
 *   - New registrations can be disabled by an admin via SystemSettings
 *   - Banned users receive a 403 response
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const { verifyGoogleToken } = require('../services/googleAuth');
const { generateToken } = require('../services/jwtService');
const User = require('../models/User');
const SystemSettings = require('../models/SystemSettings');
const authMiddleware = require('../middleware/auth');

// Domain restriction temporarily removed for testing.
// This allows any Google account to register.
// In production, restore: const ALLOWED_DOMAIN = '@iiitn.ac.in';
// const ALLOWED_DOMAIN = '@iiitn.ac.in';

/**
 * Whitelist of valid classId values.
 * Prevents users from assigning arbitrary strings as their class.
 */
const VALID_CLASS_IDS = [
  'CSE-A-1-first-year', 'CSE-A-1-second-year', 'CSE-A-1-third-year',
  'CSE-B-1-first-year', 'CSE-B-1-second-year', 'CSE-B-1-third-year',
  'CSE-C-1-first-year', 'CSE-C-1-second-year', 'CSE-C-1-third-year',
  'CSE-A-2-first-year', 'CSE-A-2-second-year', 'CSE-A-2-third-year',
  'CSE-B-2-first-year', 'CSE-B-2-second-year', 'CSE-B-2-third-year',
  'CSE-C-2-first-year', 'CSE-C-2-second-year', 'CSE-C-2-third-year',
  'ECE-A-1-first-year', 'ECE-A-1-second-year', 'ECE-A-1-third-year',
  'ECE-B-1-first-year', 'ECE-B-1-second-year', 'ECE-B-1-third-year',
  'ECI-A-2-first-year', 'ECI-A-2-second-year', 'ECI-A-2-third-year',
  'ECI-B-2-first-year', 'ECI-B-2-second-year', 'ECI-B-2-third-year',
  'CSA-1-first-year', 'CSA-1-second-year', 'CSA-1-third-year',
  'CSA-2-first-year', 'CSA-2-second-year', 'CSA-2-third-year',
  'CSH-1-first-year', 'CSH-1-second-year', 'CSH-1-third-year',
  'CSH-2-first-year', 'CSH-2-second-year', 'CSH-2-third-year',
  'CSD-1-first-year', 'CSD-1-second-year', 'CSD-1-third-year',
  'CSD-2-first-year', 'CSD-2-second-year', 'CSD-2-third-year',
];

/**
 * POST /auth/google
 *
 * Authenticates a user via Google OAuth.
 *
 * Flow:
 *   1. Verify the Google ID token with Google's servers
 *   2. (Skipped) Domain restriction disabled for testing
 *   3. Find or create the user in the database
 *   4. Check registration status (if new user)
 *   5. Check ban status
 *   6. Generate and return a JWT
 *
 * Request body: { idToken: string }
 * Response:     { success: true, token: string, user: object }
 */
router.post('/google', async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        message: 'idToken is required.',
      });
    }

    // 1. Verify the Google ID token
    const { name, email } = await verifyGoogleToken(idToken);

    // 2. Domain restriction temporarily removed for testing.
    //    Any verified Google account is allowed to register.
    //    In production, restore the domain check below:
    // if (!email.endsWith(ALLOWED_DOMAIN)) {
    //   console.log(`[AUTH] Rejected login: ${email} (wrong domain)`);
    //   return res.status(403).json({
    //     success: false,
    //     message: `Only ${ALLOWED_DOMAIN} emails are allowed.`,
    //   });
    // }

    // 3. Find existing user
    let user = await User.findOne({ email });
    let isNewUser = false;

    if (!user) {
      // 3a. Check if registrations are open before creating a new user
      const settings = await SystemSettings.getSettings();
      if (settings.registrationsClosed) {
        console.log(`[AUTH] Blocked new registration: ${email} (registrations closed)`);
        return res.status(403).json({
          success: false,
          message: 'New registrations are currently closed.',
        });
      }

      // 3b. Create new user (defaults to 'student' role)
      user = await User.create({ name, email });
      isNewUser = true;
      console.log(`[AUTH] New user registered: ${email}`);
    }

    // 4. Check if user is banned
    if (user.bannedUntil && user.bannedUntil > new Date()) {
      console.log(`[AUTH] Banned user login attempt: ${email}`);
      return res.status(403).json({
        success: false,
        message: 'Account temporarily suspended.',
      });
    }

    // 5. Generate JWT
    const token = generateToken(user);

    // 6. Log successful authentication
    console.log(`[AUTH] ${isNewUser ? 'New' : 'Existing'} user logged in: ${email} (${user.role})`);

    return res.status(200).json({ success: true, token, user });
  } catch (error) {
    console.error('[AUTH] Error:', error.message);

    if (error.message.includes('Google token verification failed')) {
      return res.status(401).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
});

/**
 * PATCH /auth/class
 *
 * Updates the authenticated user's classId.
 * Called during onboarding (class/section selection).
 *
 * The classId must be from the VALID_CLASS_IDS whitelist to prevent
 * arbitrary values from being stored.
 *
 * Request body: { classId: string }
 * Response:     { success: true, user: object }
 */
router.patch('/class', authMiddleware, async (req, res) => {
  try {
    const { classId } = req.body;

    if (!classId) {
      return res.status(400).json({
        success: false,
        message: 'classId is required.',
      });
    }

    // Validate classId against whitelist
    if (!VALID_CLASS_IDS.includes(classId)) {
      return res.status(400).json({
        success: false,
        message: `Invalid classId. Must be one of: ${VALID_CLASS_IDS.join(', ')}`,
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { classId },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('[AUTH] Update class error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }
});

module.exports = router;
