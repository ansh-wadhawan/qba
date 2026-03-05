/**
 * ============================================================================
 * services/jwtService.js — JWT Token Management
 * ============================================================================
 *
 * Handles generation and verification of JSON Web Tokens for authentication.
 *
 * TOKEN PAYLOAD:
 *   { id, email, role } — Minimal user info for route authorization
 *
 * TOKEN LIFETIME:
 *   7 days — After expiry, users must re-authenticate via Google
 *
 * MAINTAINER NOTES:
 *   - JWT_SECRET must be set in .env (server won't work without it)
 *   - The payload should be kept small to minimize header size
 *   - Role is included in the token to avoid a DB lookup on every request
 * ============================================================================
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRY = '7d';

/**
 * Generates a signed JWT for the given user.
 * @param {object} user — Mongoose user document
 * @returns {string} Signed JWT string
 */
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );
};

/**
 * Verifies and decodes a JWT.
 * @param {string} token — The JWT to verify
 * @returns {object} Decoded payload { id, email, role, iat, exp }
 * @throws {Error} If the token is invalid, expired, or tampered with
 */
const verifyToken = (token) => {
  return jwt.verify(token, JWT_SECRET);
};

module.exports = { generateToken, verifyToken };
