/**
 * ============================================================================
 * services/googleAuth.js — Google OAuth Token Verification
 * ============================================================================
 *
 * Verifies Google ID tokens using the google-auth-library.
 * The Google Client ID is loaded from environment variables.
 *
 * USAGE:
 *   const { verifyGoogleToken } = require('../services/googleAuth');
 *   const { name, email } = await verifyGoogleToken(idToken);
 *
 * MAINTAINER NOTES:
 *   - The audience parameter ensures tokens were issued for this app
 *   - If verification fails, the error message includes the original error
 *     for server-side debugging but is safe to return to the client
 * ============================================================================
 */

const { OAuth2Client } = require('google-auth-library');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

/**
 * Verifies a Google ID token and extracts user info.
 * @param {string} idToken - The Google ID token from the frontend.
 * @returns {Promise<{ name: string, email: string }>}
 * @throws {Error} If the token is invalid, expired, or not for this app
 */
const verifyGoogleToken = async (idToken) => {
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload) {
      throw new Error('Empty token payload');
    }

    return {
      name: payload.name,
      email: payload.email,
    };
  } catch (error) {
    throw new Error(`Google token verification failed: ${error.message}`);
  }
};

module.exports = { verifyGoogleToken };
