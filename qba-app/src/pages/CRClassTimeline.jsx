/**
 * ============================================================================
 * CRClassTimeline.jsx — CR Class Timeline Override Editor
 * ============================================================================
 *
 * This page lets CRs set a temporary daily schedule override for their
 * entire class. The override sits between personal student timelines
 * and the weekly timetable in priority, and expires after 24 hours.
 *
 * FEATURES:
 *   - Single-row Gantt chart for today (drag to select departure/return)
 *   - Fetches existing class timeline from GET /cr/class-timeline on mount
 *   - Save button → POST /cr/class-timeline
 *   - Clear Override button → DELETE /cr/class-timeline
 *   - Expiration indicator showing "Active until midnight"
 *
 * COMPONENT HIERARCHY:
 *   CRClassTimeline
 *     ├── Section Header ("Today's Class Timeline Override")
 *     ├── Status Card (active / pending)
 *     ├── Gantt Chart (single row for today)
 *     │   ├── Time Axis Header (6:00 – 22:00)
 *     │   └── Today Row
 *     │       ├── Grid Lines
 *     │       ├── Override Bar (amber)
 *     │       ├── Drag Preview Bar
 *     │       └── Empty Hint
 *     └── Action Buttons (Save / Clear)
 *
 * MAINTAINER NOTES:
 *   - Slot indices match the shared timeSlots.js (0 = 6:00, 16 = 22:00)
 *   - Uses amber/orange color scheme to distinguish from timetable (green)
 *     and personal timeline (teal)
 * ============================================================================
 */

import React, { useState, useRef, useEffect } from 'react';
import './CRClassTimeline.css';
import { Clock, CheckCircle2, X, Save, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import {
  START_HOUR, TOTAL_SLOTS, HOURS_DISPLAY, ALL_HOURS,
  slotToTime,
} from '../utils/timeSlots';


/* ── Component ── */

const CRClassTimeline = () => {
  // Schedule state: -1 means "not set"
  const [departureSlot, setDepartureSlot] = useState(-1);
  const [returnSlot, setReturnSlot] = useState(-1);
  const [status, setStatus] = useState('pending'); // 'pending' | 'active'

  // Loading state for initial fetch
  const [loadingSchedule, setLoadingSchedule] = useState(true);

  // Save feedback state
  const [saveStatus, setSaveStatus] = useState(null); // null | 'saving' | 'saved' | 'error'
  const [saveError, setSaveError] = useState('');

  // Drag interaction state
  const [dragStart, setDragStart] = useState(null);
  const [dragEnd, setDragEnd] = useState(null);

  // Ref to the track area DOM element
  const trackRef = useRef(null);

  // Formatted date string for display
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });

  const todayISO = new Date().toISOString().split('T')[0];


  /* ── Fetch existing class timeline on mount ── */

  useEffect(() => {
    const fetchClassTimeline = async () => {
      try {
        const stored = localStorage.getItem('qba_auth');
        const token = stored ? JSON.parse(stored).token : null;
        if (!token) {
          setLoadingSchedule(false);
          return;
        }

        const res = await fetch(`/cr/class-timeline?date=${todayISO}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.classTimeline) {
            setDepartureSlot(data.classTimeline.departureSlot);
            setReturnSlot(data.classTimeline.returnSlot);
            setStatus('active');
          }
        }
      } catch (err) {
        console.error('Failed to fetch class timeline:', err);
      } finally {
        setLoadingSchedule(false);
      }
    };

    fetchClassTimeline();
  }, []);


  /* ── Drag Helpers ── */

  const getSlotFromX = (clientX) => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    return Math.round(pct * (TOTAL_SLOTS - 1));
  };

  const handleTrackMouseDown = (e) => {
    if (status === 'active') return;
    e.preventDefault();
    const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX);
    setDragStart(slot);
    setDragEnd(slot);
  };

  const handleMouseMove = (e) => {
    if (dragStart === null || status === 'active') return;
    e.preventDefault();
    const slot = getSlotFromX(e.clientX || e.touches?.[0]?.clientX);
    setDragEnd(slot);
  };

  const handleMouseUp = () => {
    if (dragStart !== null && dragEnd !== null && status !== 'active') {
      const start = Math.min(dragStart, dragEnd);
      const end = Math.max(dragStart, dragEnd);
      if (end - start >= 1) {
        setDepartureSlot(start);
        setReturnSlot(end);
      }
    }
    setDragStart(null);
    setDragEnd(null);
  };


  /* ── Action Handlers ── */

  /** Save the class timeline override */
  const handleSave = async () => {
    if (departureSlot === -1 || returnSlot === -1) return;

    setSaveStatus('saving');
    setSaveError('');

    try {
      const stored = localStorage.getItem('qba_auth');
      if (!stored) throw new Error('Not authenticated');
      const { token } = JSON.parse(stored);
      if (!token) throw new Error('Not authenticated');

      const res = await fetch('/cr/class-timeline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          date: todayISO,
          departureSlot,
          returnSlot,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save class timeline');
      }

      setStatus('active');
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      console.error('Save class timeline error:', err);
      setSaveStatus('error');
      setSaveError(err.message);
      setTimeout(() => setSaveStatus(null), 5000);
    }
  };

  /** Clear the class timeline override */
  const handleClear = async () => {
    try {
      const stored = localStorage.getItem('qba_auth');
      const token = stored ? JSON.parse(stored).token : null;

      if (status === 'active' && token) {
        await fetch('/cr/class-timeline', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }

      setDepartureSlot(-1);
      setReturnSlot(-1);
      setStatus('pending');
      setSaveStatus(null);
      setSaveError('');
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


  /* ── Render ── */

  if (loadingSchedule) {
    return (
      <div className="cr-class-timeline animate-slide-up" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>
          <Loader2 size={32} className="spinner" />
          <p style={{ marginTop: 12 }}>Loading class timeline...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="cr-class-timeline animate-slide-up"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onTouchMove={handleMouseMove}
      onTouchEnd={handleMouseUp}
    >
      {/* Page header */}
      <div className="screen-header">
        <h2>Class Timeline Override</h2>
        <p>Set a temporary schedule for your entire class today</p>
      </div>

      {/* Status card */}
      <div className={`ct-status-card ${status}`}>
        <div className="ct-status-icon">
          {status === 'active' ? <CheckCircle2 size={24} /> : <AlertTriangle size={24} />}
        </div>
        <div className="ct-status-text">
          <h3>{status === 'active' ? 'Override Active' : 'No Override Set'}</h3>
          <p>
            {status === 'active'
              ? `${slotToTime(departureSlot)} Departure – ${slotToTime(returnSlot)} Return`
              : hasTimes
                ? `${slotToTime(departureSlot)} – ${slotToTime(returnSlot)} selected`
                : 'Drag on the timeline below to set override'}
          </p>
        </div>
        {status === 'active' && (
          <div className="ct-expiry-badge">
            <Clock size={12} />
            <span>Active until midnight</span>
          </div>
        )}
      </div>

      {/* Gantt chart */}
      <div className="ct-gantt-container">
        <h3>Today — {today}</h3>
        <p className="ct-gantt-hint">
          {status === 'active'
            ? 'This override applies to all students in your class.'
            : hasTimes
              ? 'Drag to adjust, then save.'
              : 'Drag to set departure & return for the class.'}
        </p>

        <div className="ct-gantt">
          {/* Time axis header */}
          <div className="ct-gantt-header">
            <div className="ct-day-label-header"></div>
            <div className="ct-gantt-axis">
              {HOURS_DISPLAY.map(h => (
                <div key={h} className="ct-hour-tick">
                  <span>{h}:00</span>
                </div>
              ))}
            </div>
          </div>

          {/* Single row for today */}
          <div className="ct-gantt-row">
            <div className="ct-day-label">
              <span>Today</span>
              {hasTimes && !isDragging && (
                <span className="ct-time-badge">
                  {slotToTime(departureSlot)}–{slotToTime(returnSlot)}
                </span>
              )}
            </div>
            <div
              className={`ct-track-area ${status === 'active' ? 'locked' : ''}`}
              ref={trackRef}
              onMouseDown={handleTrackMouseDown}
              onTouchStart={handleTrackMouseDown}
            >
              {/* Grid lines */}
              {ALL_HOURS.map(h => (
                <div
                  key={h}
                  className="ct-grid-line"
                  style={{ left: `${((h - START_HOUR) / TOTAL_SLOTS) * 100}%` }}
                />
              ))}

              {/* Saved override bar */}
              {hasTimes && !isDragging && (
                <div
                  className={`ct-bar ${status}`}
                  style={getBarStyle(departureSlot, returnSlot)}
                >
                  <span className="ct-bar-label">
                    {`Override ${slotToTime(departureSlot)} - ${slotToTime(returnSlot)}`}
                  </span>
                  {status !== 'active' && (
                    <button
                      className="ct-bar-remove"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={handleClear}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}

              {/* Drag preview bar */}
              {isDragging && dragMax - dragMin >= 1 && (
                <div
                  className="ct-bar dragging"
                  style={getBarStyle(dragMin, dragMax)}
                >
                  <span className="ct-bar-label">
                    {slotToTime(dragMin)} – {slotToTime(dragMax)}
                  </span>
                </div>
              )}

              {/* Empty hint */}
              {!hasTimes && !isDragging && status !== 'active' && (
                <div className="ct-empty-hint">Drag to set override</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="ct-actions">
        {status === 'pending' ? (
          <button
            className="btn-primary ct-save-btn"
            onClick={handleSave}
            disabled={!hasTimes || saveStatus === 'saving'}
            style={{ opacity: hasTimes ? 1 : 0.5 }}
          >
            {saveStatus === 'saving' ? (
              <><Loader2 size={18} className="spin" /> Saving…</>
            ) : (
              <><Save size={18} /> Save Class Timeline</>
            )}
          </button>
        ) : (
          <button className="btn-secondary ct-clear-btn" onClick={handleClear}>
            <Trash2 size={18} /> Clear Override
          </button>
        )}

        {saveStatus === 'saved' && (
          <p className="ct-feedback success">✓ Class timeline saved!</p>
        )}
        {saveStatus === 'error' && (
          <p className="ct-feedback error">{saveError || 'Failed to save.'}</p>
        )}
      </div>
    </div>
  );
};

export default CRClassTimeline;
