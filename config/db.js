/**
 * ============================================================================
 * config/db.js — MongoDB Connection
 * ============================================================================
 *
 * Establishes a connection to MongoDB using the MONGO_URI from environment
 * variables. If the connection fails, the process exits with code 1.
 *
 * USAGE:
 *   const connectDB = require('./config/db');
 *   await connectDB();
 * ============================================================================
 */

const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`[DB] Connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
