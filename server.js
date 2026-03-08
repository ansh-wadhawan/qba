/**
 * ============================================================================
 * server.js — Express Application Entry Point
 * ============================================================================
 *
 * Bootstraps the QBA backend server:
 *
 *   1. Loads environment variables from .env
 *   2. Connects to MongoDB
 *   3. Registers middleware (CORS, JSON parsing)
 *   4. Mounts route modules
 *   5. Serves the React frontend build in production
 *   6. Registers centralized error handler
 *   7. Initializes global system settings
 *   8. Runs a daily cleanup job to remove stale timeline entries
 *
 * MAINTAINER NOTES:
 *   - Routes are split into /auth, /timeline, /timetable, and /admin
 *   - Error handler must be registered LAST (after all routes)
 *   - The cleanup interval runs every 24 hours from server start
 *   - In production, Express serves the built React app from qba-app/dist
 * ============================================================================
 */

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// Route modules
const authRoutes = require('./routes/auth');
const timelineRoutes = require('./routes/timeline');
const timetableRoutes = require('./routes/timetable');
const adminRoutes = require('./routes/admin');
const classTimelineRoutes = require('./routes/classTimeline');

// Models
const Timeline = require('./models/Timeline');
const ClassTimeline = require('./models/ClassTimeline');
const SystemSettings = require('./models/SystemSettings');

const app = express();
const PORT = process.env.PORT || 5000;

// Trust the first proxy (Render's reverse proxy) for correct client IP
app.set('trust proxy', 1);


/* ── Middleware ── */

// CORS — restrict origins in production via CORS_ORIGIN env var
const corsOptions = {
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
app.use(cors(corsOptions));

// Parse JSON request bodies (limit payload size to 1 MB)
app.use(express.json({ limit: '1mb' }));


/* ── Routes ── */

app.use('/auth', authRoutes);
app.use('/timeline', timelineRoutes);
app.use('/timetable', timetableRoutes);
app.use('/admin', adminRoutes);
app.use('/cr', classTimelineRoutes);

// Health-check endpoint (useful for uptime monitors and deployment checks)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});


/* ── Static Frontend (Production) ── */

// In production, serve the pre-built React app from qba-app/dist.
// The catch-all route ensures client-side routing (React Router) works.
const distPath = path.join(__dirname, 'qba-app', 'dist');
app.use(express.static(distPath));
app.get('{*path}', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});


/* ── Centralized Error Handler (must be registered AFTER routes) ── */

app.use(errorHandler);


/* ── Daily Cleanup Job ── */

/**
 * Delete all timeline entries from before today.
 * Keeps the database clean by removing schedules that are no longer relevant.
 * Runs once on startup and then every 24 hours.
 */
const cleanupOldTimelines = async () => {
  try {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const result = await Timeline.deleteMany({ date: { $lt: startOfDay } });

    if (result.deletedCount > 0) {
      console.log(`[CLEANUP] Removed ${result.deletedCount} old timeline(s)`);
    }

    // Backup cleanup for expired class timelines (TTL index is primary mechanism)
    const ctResult = await ClassTimeline.deleteMany({ expiresAt: { $lt: now } });
    if (ctResult.deletedCount > 0) {
      console.log(`[CLEANUP] Removed ${ctResult.deletedCount} expired class timeline(s)`);
    }
  } catch (err) {
    console.error('[CLEANUP] Error:', err.message);
  }
};


/* ── Start Server ── */

const start = async () => {
  // Fail-fast if critical env vars are missing
  if (!process.env.JWT_SECRET) {
    console.error('[SERVER] FATAL: JWT_SECRET is not set. Exiting.');
    process.exit(1);
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    console.error('[SERVER] FATAL: GOOGLE_CLIENT_ID is not set. Exiting.');
    process.exit(1);
  }

  await connectDB();

  // Ensure the global SystemSettings document exists
  await SystemSettings.getSettings();
  console.log('[SETTINGS] Global settings initialized');

  // Run cleanup immediately, then schedule every 24 hours
  cleanupOldTimelines();
  setInterval(cleanupOldTimelines, 24 * 60 * 60 * 1000);

  app.listen(PORT, () => {
    console.log(`[SERVER] Running on port ${PORT}`);
  });
};

start();
