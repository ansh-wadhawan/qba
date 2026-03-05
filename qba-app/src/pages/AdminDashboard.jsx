/**
 * ============================================================================
 * AdminDashboard.jsx — Admin Demand Dashboard
 * ============================================================================
 *
 * Displays a grouped bar chart of student departures vs returns across
 * hourly time slots for today.  Data is fetched from GET /admin/demand.
 *
 * FEATURES:
 *   - Grouped bar chart (departures in teal, returns in navy)
 *   - Custom tooltip with color-coded dots
 *   - Loading / error / empty states
 *   - Responsive container that fills available height
 *
 * MAINTAINER NOTES:
 *   - Bar colors are defined as constants (COLORS) for easy updates.
 *   - Recharts docs: https://recharts.org/en-US/
 * ============================================================================
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  CartesianGrid,
} from 'recharts';
import { Loader2, AlertTriangle } from 'lucide-react';
import './AdminDashboard.css';


/* ── Constants ── */

/** Bar colors — update here to change chart-wide */
const COLORS = {
  departures: '#2DBCAC',  // Teal
  returns: '#0B3D6B',     // Dark navy
};


/* ── Sub-Components ── */

/**
 * CustomTooltip — Styled tooltip shown on bar hover.
 * Displays the time label and both values with color-coded dots.
 */
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;

  return (
    <div className="custom-tooltip">
      <p className="tooltip-time">{label}</p>
      <div className="tooltip-row">
        <span className="tooltip-dot" style={{ backgroundColor: COLORS.departures }}></span>
        <span>Departures: <strong>{payload[0]?.value}</strong></span>
      </div>
      <div className="tooltip-row">
        <span className="tooltip-dot" style={{ backgroundColor: COLORS.returns }}></span>
        <span>Returns: <strong>{payload[1]?.value}</strong></span>
      </div>
    </div>
  );
};


/* ── Main Component ── */

const AdminDashboard = ({ token }) => {
  const [chartData, setChartData] = useState([]);
  const [meta, setMeta] = useState({ totalStudents: 0, dayOfWeek: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Formatted today string for the header
  const todayDisplay = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'short', day: 'numeric',
  });

  /**
   * Fetch demand data from the backend for today.
   */
  const fetchDemand = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/admin/demand', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Server error (${res.status})`);
      }

      const data = await res.json();

      // Build Recharts-compatible data — trim to the active range
      // (first slot with data → last slot with data) to avoid clutter.
      const depArr = data.departures || [];
      const retArr = data.returns || [];

      // Find first and last slots that have any activity
      let firstActive = depArr.length;
      let lastActive = -1;

      for (let i = 0; i < depArr.length; i++) {
        if ((depArr[i]?.count ?? 0) > 0 || (retArr[i]?.count ?? 0) > 0) {
          if (i < firstActive) firstActive = i;
          if (i > lastActive) lastActive = i;
        }
      }

      // Add 1-slot padding on each side for visual breathing room
      firstActive = Math.max(0, firstActive - 1);
      lastActive = Math.min(depArr.length - 1, lastActive + 1);

      const merged = [];
      for (let i = firstActive; i <= lastActive; i++) {
        merged.push({
          time: depArr[i]?.time ?? '',
          departures: depArr[i]?.count ?? 0,
          returns: retArr[i]?.count ?? 0,
        });
      }

      setChartData(merged);
      setMeta({
        totalStudents: data.totalStudents || 0,
        dayOfWeek: data.dayOfWeek || '',
      });
    } catch (err) {
      console.error('Demand fetch error:', err.message);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  // Fetch on mount
  useEffect(() => {
    fetchDemand();
  }, [fetchDemand]);

  /** Does any slot have data? */
  const hasData = chartData.some(d => d.departures > 0 || d.returns > 0);

  return (
    <div className="admin-dashboard animate-slide-up">
      {/* Page header */}
      <div className="screen-header">
        <h2>Admin Dashboard</h2>
        <p>{todayDisplay} · {meta.totalStudents} students</p>
      </div>

      {/* Bar chart card */}
      <div className="chart-card">
        <div className="chart-header">
          <h3>Departures &amp; Returns</h3>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="chart-state">
            <Loader2 size={32} className="spinner" />
            <p>Loading demand data…</p>
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div className="chart-state chart-error">
            <AlertTriangle size={32} />
            <p>{error}</p>
            <button className="btn-secondary" style={{ width: 'auto', marginTop: 8 }} onClick={fetchDemand}>
              Retry
            </button>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && !hasData && (
          <div className="chart-state">
            <p>No demand data for today.</p>
          </div>
        )}

        {/* Chart */}
        {!loading && !error && hasData && (
          <div className="chart-container">
            <ResponsiveContainer width="100%" height={350}>
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                barCategoryGap="20%"
                barGap={2}
              >
                {/* Horizontal grid lines (subtle) */}
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(255,255,255,0.06)"
                />

                {/* X-axis: hourly time labels */}
                <XAxis
                  dataKey="time"
                  stroke="var(--color-text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  angle={-45}
                  textAnchor="end"
                  height={50}
                />

                {/* Y-axis: student count */}
                <YAxis
                  stroke="var(--color-text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />

                {/* Custom tooltip on hover */}
                <Tooltip
                  content={<CustomTooltip />}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                />

                {/* Legend (circle icons) */}
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                  iconType="circle"
                  iconSize={8}
                />

                {/* Departures bar (teal) */}
                <Bar
                  dataKey="departures"
                  name="Departures"
                  fill={COLORS.departures}
                  radius={[4, 4, 0, 0]}
                  animationDuration={800}
                />

                {/* Returns bar (dark navy) */}
                <Bar
                  dataKey="returns"
                  name="Returns"
                  fill={COLORS.returns}
                  radius={[4, 4, 0, 0]}
                  animationDuration={800}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
