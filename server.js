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
 *   5. Registers centralized error handler
 *   6. Runs a daily cleanup job to remove stale timeline entries
 *
 * MAINTAINER NOTES:
 *   - Routes are split into /auth, /timeline, /timetable, and /admin
 *   - Error handler must be registered LAST (after all routes)
 *   - The cleanup interval runs every 24 hours from server start
 * ============================================================================
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// Route modules
const authRoutes = require('./routes/auth');
const timelineRoutes = require('./routes/timeline');
const timetableRoutes = require('./routes/timetable');
const adminRoutes = require('./routes/admin');

// Models (needed for cleanup job)
const Timeline = require('./models/Timeline');

const app = express();
const PORT = process.env.PORT || 5000;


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

// Health-check endpoint (useful for uptime monitors and deployment checks)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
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
  } catch (err) {
    console.error('[CLEANUP] Error:', err.message);
  }
};


/* ── Start Server ── */

const start = async () => {
  await connectDB();

  // Run cleanup immediately, then schedule every 24 hours
  cleanupOldTimelines();
  setInterval(cleanupOldTimelines, 24 * 60 * 60 * 1000);

  app.listen(PORT, () => {
    console.log(`[SERVER] Running on port ${PORT}`);
  });
};

start();
