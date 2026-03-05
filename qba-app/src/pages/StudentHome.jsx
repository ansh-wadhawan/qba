/**
 * ============================================================================
 * StudentHome.jsx — Student / CR Dashboard (Schedule Submission)
 * ============================================================================
 *
 * This page is shown to both Student and CR users at /dashboard.
 * It displays a single-row horizontal Gantt chart for today's schedule
 * where users drag to select their departure and return times.
 *
 * FEATURES:
 *   - Fetches existing schedule from GET /timeline/today on mount
 *   - Drag-to-select time range on a horizontal timeline
 *   - Status card showing pending / confirmed state
 *   - Submit to lock in schedule, Edit to reset
 *
 * COMPONENT HIERARCHY:
 *   StudentHome
 *     ├── Status Card (pending / confirmed indicator)
 *     ├── Schedule Gantt Chart
 *     │   ├── Time Axis Header (6:00 – 22:00 labels)
 *     │   └── Single Day Row
 *     │       ├── Grid Lines
 *     │       ├── Schedule Bar (draft / confirmed / dragging)
 *     │       └── Empty Hint ("Drag to set times")
 *     └── Action Button (Submit / Edit)
 *
 * PROPS:
 *   @param {Object} user — Current user object { name, role, email, classId }
 *
 * MAINTAINER NOTES:
 *   - Time is represented as "slot indices" (0 = 6:00, 1 = 7:00, etc.)
 *   - The slotToTime() helper converts a slot index to "H:00" format
 *   - The timeToSlot() helper converts "H:00" back to a slot index
 *   - Drag events are attached to the parent container to allow mouse
 *     movement outside the track area during dragging
 * ============================================================================
 */

import React, { useState, useRef, useEffect } from 'react';
import './StudentHome.css';
import { Clock, CheckCircle2, X, Loader2 } from 'lucide-react';
import {
  START_HOUR, TOTAL_SLOTS, HOURS_DISPLAY, ALL_HOURS,
  slotToTime, timeToSlot,
} from '../utils/timeSlots';


/* ── Component ── */

const StudentHome = ({ user }) => {
  // Schedule state: -1 means "not set"
  const [departureSlot, setDepartureSlot] = useState(-1);
  const [returnSlot, setReturnSlot] = useState(-1);
  const [status, setStatus] = useState('pending'); // 'pending' | 'confirmed'

  // Loading state for initial fetch
  const [loadingSchedule, setLoadingSchedule] = useState(true);

  // Drag interaction state (null when not dragging)
  const [dragStart, setDragStart] = useState(null);
  const [dragEnd, setDragEnd] = useState(null);

  // Ref to the track area DOM element (for position calculations)
  const trackRef = useRef(null);

  // Formatted date strings for the header
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });


  /* ── Fetch existing schedule on mount ── */

  useEffect(() => {
    const fetchTodaySchedule = async () => {
      try {
        const stored = localStorage.getItem('qba_auth');
        const token = stored ? JSON.parse(stored).token : null;
        if (!token) {
          setLoadingSchedule(false);
          return;
        }

        const res = await fetch('/timeline/today', {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.timeline) {
            const depSlot = timeToSlot(data.timeline.departureSlot);
            const retSlot = timeToSlot(data.timeline.returnSlot);
            if (depSlot !== -1 && retSlot !== -1) {
              setDepartureSlot(depSlot);
              setReturnSlot(retSlot);
              setStatus('confirmed');
            }
          }
        }
      } catch (err) {
        console.error('Failed to fetch schedule:', err);
      } finally {
        setLoadingSchedule(false);
      }
    };

    fetchTodaySchedule();
  }, []);


  /* ── Drag Helpers ── */

  /**
   * Convert a mouse/touch X coordinate to the nearest slot index.
   * Uses the track element's bounding rect for position mapping.
   */
  const getSlotFromX = (clientX) => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    return Math.round(pct * (TOTAL_SLOTS - 1));
  };

  /** Start dragging — triggered by mousedown/touchstart on the track */
  const handleTrackMouseDown = (e) => {
    if (status === 'confirmed') return; // Can't edit when confirmed
    e.preventDefault();
    const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX);
    setDragStart(slot);
    setDragEnd(slot);
  };

  /** Continue dragging — updates the drag end position */
  const handleMouseMove = (e) => {
    if (dragStart === null || status === 'confirmed') return;
    e.preventDefault();
    const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX);
    setDragEnd(slot);
  };

  /** End dragging — saves the selected range as departure/return */
  const handleMouseUp = () => {
    if (dragStart !== null && dragEnd !== null && status !== 'confirmed') {
      const start = Math.min(dragStart, dragEnd);
      const end = Math.max(dragStart, dragEnd);
      // Only accept if the user dragged across at least 2 slots (≥ 1 hour)
      if (end - start >= 1) {
        setDepartureSlot(start);
        setReturnSlot(end);
      }
    }
    setDragStart(null);
    setDragEnd(null);
  };


  /* ── Action Handlers ── */

  /** Clear the current selection and reset to pending state.
   *  If the schedule was confirmed, also delete it from the database. */
  const handleClear = async (e) => {
    e.stopPropagation(); // Prevent triggering track's mousedown

    // Delete from DB if it was previously saved
    if (status === 'confirmed') {
      try {
        const stored = localStorage.getItem('qba_auth');
        const token = stored ? JSON.parse(stored).token : null;
        await fetch('/timeline/today', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (err) {
        console.error('Failed to delete schedule:', err);
      }
    }

    setDepartureSlot(-1);
    setReturnSlot(-1);
    setStatus('pending');
  };

  /** Submit the schedule to the backend and lock it in */
  const handleSubmit = async () => {
    if (departureSlot === -1 || returnSlot === -1) return;

    try {
      const stored = localStorage.getItem('qba_auth');
      const token = stored ? JSON.parse(stored).token : null;

      const todayISO = new Date().toISOString().split('T')[0]; // "YYYY-MM-DD"

      const res = await fetch('/timeline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          date: todayISO,
          departureSlot: slotToTime(departureSlot),
          returnSlot: slotToTime(returnSlot),
        }),
      });

      const data = await res.json();

      if (data.success) {
        setStatus('confirmed');
      } else {
        console.error('Timeline submit failed:', data.message);
      }
    } catch (err) {
      console.error('Timeline submit error:', err);
    }
  };


  /* ── Bar Positioning ── */

  /**
   * Calculate CSS positioning for a bar spanning from startSlot to endSlot.
   * Returns { left, width } as percentage strings.
   */
  const getBarStyle = (startSlot, endSlot) => {
    const left = (startSlot / TOTAL_SLOTS) * 100;
    const width = ((endSlot - startSlot + 1) / TOTAL_SLOTS) * 100;
    return { left: `${left}%`, width: `${width}%` };
  };


  /* ── Derived State ── */
  const hasTimes = departureSlot !== -1 && returnSlot !== -1;
  const isDragging = dragStart !== null && dragEnd !== null;
  const dragMin = isDragging ? Math.min(dragStart, dragEnd) : null;
  const dragMax = isDragging ? Math.max(dragStart, dragEnd) : null;


  /* ── Render ── */

  // Show a loading state while fetching today's schedule
  if (loadingSchedule) {
    return (
      <div className="student-home animate-slide-up" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>
          <Loader2 size={32} className="spinner" />
          <p style={{ marginTop: 12 }}>Loading your schedule...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="student-home animate-slide-up"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onTouchMove={handleMouseMove}
      onTouchEnd={handleMouseUp}
    >
      {/* Page header — greeting + date */}
      <div className="screen-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2>Hello, {user.name.split(' ')[0]}</h2>
          <p>{today}</p>
        </div>
        <div style={{ color: 'var(--color-primary)', fontWeight: 'bold' }}>
          {user.classId || ''}
        </div>
      </div>

      {/* Status card — shows pending or confirmed with time range */}
      <div className={`status-card ${status}`}>
        <div className="status-icon">
          {status === 'confirmed' ? <CheckCircle2 size={24} /> : <Clock size={24} />}
        </div>
        <div className="status-text">
          <h3>{status === 'confirmed' ? 'Confirmed for Today' : 'Pending Submission'}</h3>
          <p>
            {status === 'confirmed'
              ? `${slotToTime(departureSlot)} Departure – ${slotToTime(returnSlot)} Return`
              : hasTimes
                ? `${slotToTime(departureSlot)} – ${slotToTime(returnSlot)} selected`
                : 'Drag on the timeline below'}
          </p>
        </div>
      </div>

      {/* Gantt chart section */}
      <div className="schedule-gantt-container">
        <h3>Today's Schedule</h3>
        <p className="gantt-hint">
          {status === 'confirmed'
            ? 'Your schedule is locked in.'
            : hasTimes
              ? 'Drag to adjust, then submit.'
              : 'Drag to set your departure & return.'}
        </p>

        <div className="schedule-gantt">
          {/* Time axis header — even-hour labels */}
          <div className="schedule-gantt-header">
            <div className="schedule-day-label-header"></div>
            <div className="schedule-gantt-axis">
              {HOURS_DISPLAY.map(h => (
                <div key={h} className="schedule-hour-tick">
                  <span>{h}:00</span>
                </div>
              ))}
            </div>
          </div>

          {/* Single day row — drag to select time range */}
          <div className="schedule-gantt-row">
            <div className="schedule-day-label">
              <span>Today</span>
              {hasTimes && !isDragging && (
                <span className="schedule-time-badge">
                  {slotToTime(departureSlot)}–{slotToTime(returnSlot)}
                </span>
              )}
            </div>
            <div
              className={`schedule-track-area ${status === 'confirmed' ? 'locked' : ''}`}
              ref={trackRef}
              onMouseDown={handleTrackMouseDown}
              onTouchStart={handleTrackMouseDown}
            >
              {/* Vertical grid lines (one per hour) */}
              {ALL_HOURS.map(h => (
                <div
                  key={h}
                  className="schedule-grid-line"
                  style={{ left: `${((h - START_HOUR) / TOTAL_SLOTS) * 100}%` }}
                />
              ))}

              {/* Saved / submitted bar */}
              {hasTimes && !isDragging && (
                <div
                  className={`schedule-bar ${status}`}
                  style={getBarStyle(departureSlot, returnSlot)}
                >
                  <span className="schedule-bar-label">
                    {`Class ${slotToTime(departureSlot)} - ${slotToTime(returnSlot)}`}
                  </span>
                  {/* X button to clear selection (only in draft mode) */}
                  {status !== 'confirmed' && (
                    <button
                      className="schedule-bar-remove"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={handleClear}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}

              {/* Drag preview bar (shown while dragging) */}
              {isDragging && dragMax - dragMin >= 1 && (
                <div
                  className="schedule-bar dragging"
                  style={getBarStyle(dragMin, dragMax)}
                >
                  <span className="schedule-bar-label">
                    {slotToTime(dragMin)} – {slotToTime(dragMax)}
                  </span>
                </div>
              )}

              {/* Empty state hint */}
              {!hasTimes && !isDragging && status !== 'confirmed' && (
                <div className="schedule-empty-hint">Drag to set times</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action button — Submit or Edit */}
      <div className="action-container">
        {status === 'pending' ? (
          <button
            className="btn-primary"
            onClick={handleSubmit}
            disabled={!hasTimes}
            style={{ opacity: hasTimes ? 1 : 0.5 }}
          >
            Submit Schedule
          </button>
        ) : (
          <button className="btn-secondary" onClick={handleClear}>
            Edit Schedule
          </button>
        )}
      </div>
    </div>
  );
};

export default StudentHome;
