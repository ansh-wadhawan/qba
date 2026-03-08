/**
 * ============================================================================
 * StudentHome.jsx — Student / CR Dashboard (Schedule Submission)
 * ============================================================================
 *
 * This page is shown to both Student and CR users at /dashboard.
 * It displays a single-row horizontal Gantt chart for today's schedule
 * where users drag to select their departure and return times.
 *
 * For CR users, an additional "Class Timeline Override" section appears
 * below the personal schedule, allowing them to set a temporary daily
 * schedule for their entire class.
 *
 * FEATURES:
 *   - Fetches existing schedule from GET /timeline/today on mount
 *   - Drag-to-select time range on a horizontal timeline
 *   - Status card showing pending / confirmed state
 *   - Submit to lock in schedule, Edit to reset
 *   - [CR only] Class Timeline Override editor below personal schedule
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
 *     ├── Action Button (Submit / Edit)
 *     └── [CR] Class Timeline Override Section
 *         ├── Override Status Card
 *         ├── Override Gantt Chart
 *         └── Override Action Buttons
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
import { Clock, CheckCircle2, X, Loader2, Save, Trash2, AlertTriangle } from 'lucide-react';
import {
  START_HOUR, TOTAL_SLOTS, HOURS_DISPLAY, ALL_HOURS,
  slotToTime, timeToSlot,
} from '../utils/timeSlots';


/* ── Component ── */

const StudentHome = ({ user }) => {
  // ═══════════════════════════════════════════════════════════════════
  // PERSONAL SCHEDULE STATE
  // ═══════════════════════════════════════════════════════════════════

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

  // ═══════════════════════════════════════════════════════════════════
  // CLASS TIMELINE OVERRIDE STATE (CR only)
  // ═══════════════════════════════════════════════════════════════════

  const [ctDeparture, setCtDeparture] = useState(-1);
  const [ctReturn, setCtReturn] = useState(-1);
  const [ctStatus, setCtStatus] = useState('pending'); // 'pending' | 'active'
  const [ctSaveStatus, setCtSaveStatus] = useState(null); // null | 'saving' | 'saved' | 'error'
  const [ctSaveError, setCtSaveError] = useState('');
  const [ctDragStart, setCtDragStart] = useState(null);
  const [ctDragEnd, setCtDragEnd] = useState(null);
  const ctTrackRef = useRef(null);

  // Formatted date strings for the header
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });

  const todayISO = new Date().toISOString().split('T')[0];

  const isCR = user?.role === 'cr';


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

        // Fetch personal timeline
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

        // If CR, also fetch class timeline
        if (isCR) {
          try {
            const ctRes = await fetch(`/cr/class-timeline?date=${todayISO}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (ctRes.ok) {
              const ctData = await ctRes.json();
              if (ctData.success && ctData.classTimeline) {
                setCtDeparture(ctData.classTimeline.departureSlot);
                setCtReturn(ctData.classTimeline.returnSlot);
                setCtStatus('active');
              }
            }
          } catch (err) {
            console.error('Failed to fetch class timeline:', err);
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


  /* ══════════════════════════════════════════════════════════════════
   * PERSONAL SCHEDULE — Drag Helpers
   * ══════════════════════════════════════════════════════════════════ */

  const getSlotFromX = (clientX, ref) => {
    const track = ref.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    return Math.round(pct * (TOTAL_SLOTS - 1));
  };

  const handleTrackMouseDown = (e) => {
    if (status === 'confirmed') return;
    e.preventDefault();
    const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX, trackRef);
    setDragStart(slot);
    setDragEnd(slot);
  };

  const handleMouseMove = (e) => {
    // Personal drag
    if (dragStart !== null && status !== 'confirmed') {
      e.preventDefault();
      const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX, trackRef);
      setDragEnd(slot);
    }
    // Class timeline drag
    if (ctDragStart !== null && ctStatus !== 'active') {
      e.preventDefault();
      const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX, ctTrackRef);
      setCtDragEnd(slot);
    }
  };

  const handleMouseUp = () => {
    // Personal drag end
    if (dragStart !== null && dragEnd !== null && status !== 'confirmed') {
      const start = Math.min(dragStart, dragEnd);
      const end = Math.max(dragStart, dragEnd);
      if (end - start >= 1) {
        setDepartureSlot(start);
        setReturnSlot(end);
      }
    }
    setDragStart(null);
    setDragEnd(null);

    // Class timeline drag end
    if (ctDragStart !== null && ctDragEnd !== null && ctStatus !== 'active') {
      const start = Math.min(ctDragStart, ctDragEnd);
      const end = Math.max(ctDragStart, ctDragEnd);
      if (end - start >= 1) {
        setCtDeparture(start);
        setCtReturn(end);
      }
    }
    setCtDragStart(null);
    setCtDragEnd(null);
  };


  /* ══════════════════════════════════════════════════════════════════
   * PERSONAL SCHEDULE — Action Handlers
   * ══════════════════════════════════════════════════════════════════ */

  const handleClear = async (e) => {
    e.stopPropagation();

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

  const handleSubmit = async () => {
    if (departureSlot === -1 || returnSlot === -1) return;

    try {
      const stored = localStorage.getItem('qba_auth');
      const token = stored ? JSON.parse(stored).token : null;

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


  /* ══════════════════════════════════════════════════════════════════
   * CLASS TIMELINE — Drag & Action Handlers (CR only)
   * ══════════════════════════════════════════════════════════════════ */

  const handleCtTrackMouseDown = (e) => {
    if (ctStatus === 'active') return;
    e.preventDefault();
    const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX, ctTrackRef);
    setCtDragStart(slot);
    setCtDragEnd(slot);
  };

  const handleCtSave = async () => {
    if (ctDeparture === -1 || ctReturn === -1) return;

    setCtSaveStatus('saving');
    setCtSaveError('');

    try {
      const stored = localStorage.getItem('qba_auth');
      if (!stored) throw new Error('Not authenticated');
      const { token } = JSON.parse(stored);

      const res = await fetch('/cr/class-timeline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          date: todayISO,
          departureSlot: ctDeparture,
          returnSlot: ctReturn,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save class timeline');
      }

      setCtStatus('active');
      setCtSaveStatus('saved');
      setTimeout(() => setCtSaveStatus(null), 3000);
    } catch (err) {
      console.error('Save class timeline error:', err);
      setCtSaveStatus('error');
      setCtSaveError(err.message);
      setTimeout(() => setCtSaveStatus(null), 5000);
    }
  };

  const handleCtClear = async () => {
    try {
      const stored = localStorage.getItem('qba_auth');
      const token = stored ? JSON.parse(stored).token : null;

      if (ctStatus === 'active' && token) {
        await fetch('/cr/class-timeline', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }

      setCtDeparture(-1);
      setCtReturn(-1);
      setCtStatus('pending');
      setCtSaveStatus(null);
      setCtSaveError('');
    } catch (err) {
      console.error('Failed to clear class timeline:', err);
    }
  };


  /* ── Bar Positioning ── */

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

  // Class timeline derived state
  const ctHasTimes = ctDeparture !== -1 && ctReturn !== -1;
  const ctIsDragging = ctDragStart !== null && ctDragEnd !== null;
  const ctDragMin = ctIsDragging ? Math.min(ctDragStart, ctDragEnd) : null;
  const ctDragMax = ctIsDragging ? Math.max(ctDragStart, ctDragEnd) : null;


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

      {/* ═══════════════════════════════════════════════════════════════
       * CLASS TIMELINE OVERRIDE SECTION (CR only)
       * ═══════════════════════════════════════════════════════════════ */}
      {isCR && (
        <div className="ct-override-section">
          {/* Divider */}
          <div className="ct-divider" />

          {/* Override status card */}
          <div className={`ct-status-card ${ctStatus}`}>
            <div className="ct-status-icon">
              {ctStatus === 'active' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
            </div>
            <div className="ct-status-text">
              <h3>{ctStatus === 'active' ? 'Class Override Active' : 'No Class Override'}</h3>
              <p>
                {ctStatus === 'active'
                  ? `${slotToTime(ctDeparture)} – ${slotToTime(ctReturn)} for entire class`
                  : ctHasTimes
                    ? `${slotToTime(ctDeparture)} – ${slotToTime(ctReturn)} selected`
                    : 'Set a temporary schedule for your class'}
              </p>
            </div>
            {ctStatus === 'active' && (
              <div className="ct-expiry-badge">
                <Clock size={12} />
                <span>Until midnight</span>
              </div>
            )}
          </div>

          {/* Override Gantt chart */}
          <div className="schedule-gantt-container" style={{ marginTop: 0 }}>
            <h3>Class Timeline Override</h3>
            <p className="gantt-hint">
              {ctStatus === 'active'
                ? 'This override applies to all students in your class.'
                : ctHasTimes
                  ? 'Drag to adjust, then save.'
                  : 'Drag to set departure & return for the class.'}
            </p>

            <div className="schedule-gantt">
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

              <div className="schedule-gantt-row">
                <div className="schedule-day-label">
                  <span>Class</span>
                  {ctHasTimes && !ctIsDragging && (
                    <span className="ct-time-badge-inline">
                      {slotToTime(ctDeparture)}–{slotToTime(ctReturn)}
                    </span>
                  )}
                </div>
                <div
                  className={`schedule-track-area ${ctStatus === 'active' ? 'locked' : ''}`}
                  ref={ctTrackRef}
                  onMouseDown={handleCtTrackMouseDown}
                  onTouchStart={handleCtTrackMouseDown}
                >
                  {ALL_HOURS.map(h => (
                    <div
                      key={h}
                      className="schedule-grid-line"
                      style={{ left: `${((h - START_HOUR) / TOTAL_SLOTS) * 100}%` }}
                    />
                  ))}

                  {/* Override bar */}
                  {ctHasTimes && !ctIsDragging && (
                    <div
                      className={`schedule-bar ct-bar-override ${ctStatus}`}
                      style={getBarStyle(ctDeparture, ctReturn)}
                    >
                      <span className="schedule-bar-label ct-bar-label-override">
                        {`Override ${slotToTime(ctDeparture)} - ${slotToTime(ctReturn)}`}
                      </span>
                      {ctStatus !== 'active' && (
                        <button
                          className="schedule-bar-remove"
                          onMouseDown={e => e.stopPropagation()}
                          onClick={handleCtClear}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Drag preview */}
                  {ctIsDragging && ctDragMax - ctDragMin >= 1 && (
                    <div
                      className="schedule-bar ct-bar-dragging"
                      style={getBarStyle(ctDragMin, ctDragMax)}
                    >
                      <span className="schedule-bar-label ct-bar-label-override">
                        {slotToTime(ctDragMin)} – {slotToTime(ctDragMax)}
                      </span>
                    </div>
                  )}

                  {/* Empty hint */}
                  {!ctHasTimes && !ctIsDragging && ctStatus !== 'active' && (
                    <div className="schedule-empty-hint">Drag to set class override</div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Override action buttons */}
          <div className="action-container">
            {ctStatus === 'pending' ? (
              <button
                className="btn-primary ct-save-btn"
                onClick={handleCtSave}
                disabled={!ctHasTimes || ctSaveStatus === 'saving'}
                style={{ opacity: ctHasTimes ? 1 : 0.5 }}
              >
                {ctSaveStatus === 'saving' ? (
                  <><Loader2 size={18} className="spinner" /> Saving…</>
                ) : (
                  <><Save size={18} /> Save Class Timeline</>
                )}
              </button>
            ) : (
              <button className="btn-secondary ct-clear-btn" onClick={handleCtClear}>
                <Trash2 size={18} /> Clear Override
              </button>
            )}

            {ctSaveStatus === 'saved' && (
              <p className="ct-feedback success">✓ Class timeline saved!</p>
            )}
            {ctSaveStatus === 'error' && (
              <p className="ct-feedback error">{ctSaveError || 'Failed to save.'}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentHome;
