/**
 * ============================================================================
 * CRTimetable.jsx — Class Representative Timetable Editor
 * ============================================================================
 *
 * This page is shown only to CR (Class Representative) users at /timetable.
 * It provides a horizontal Gantt chart where CRs can set a default class
 * block for each day of the week (Mon–Sun) by dragging on the timeline.
 *
 * FEATURES:
 *   - Seven day rows (Mon–Sun) with a shared time axis
 *   - Drag-to-create class blocks per day
 *   - Remove blocks via ✕ button on hover
 *   - Save button persists default schedule to POST /timetable
 *
 * COMPONENT HIERARCHY:
 *   CRTimetable
 *     ├── Screen Header
 *     ├── Gantt Chart
 *     │   ├── Time Axis Header (hourly labels)
 *     │   └── Day Rows × 7
 *     │       ├── Day Label + Time Badge
 *     │       └── Track Area
 *     │           ├── Grid Lines
 *     │           ├── Saved Bar (with ✕ remove button)
 *     │           ├── Drag Preview Bar
 *     │           └── Empty Hint ("+ Drag to add")
 *     └── Save Button
 *
 * MAINTAINER NOTES:
 *   - Block data is stored as { [day]: { startSlot, endSlot } }
 *   - Only one block per day is supported (drag replaces existing)
 *   - Drag events are on the parent container so mouse can move outside track
 *   - The ✕ button uses onMouseDown stopPropagation to avoid triggering drag
 * ============================================================================
 */

import React, { useState, useRef, useEffect } from 'react';
import './CRTimetable.css';
import { Save, Plus, X, Loader2 } from 'lucide-react';
import {
  START_HOUR, TOTAL_SLOTS, HOURS_DISPLAY, ALL_HOURS, slotToTime,
} from '../utils/timeSlots';


/* ── Constants ── */

/** Days of the week displayed as rows */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Map short day labels → API lowercase keys */
const DAY_KEY_MAP = {
  Mon: 'monday', Tue: 'tuesday', Wed: 'wednesday',
  Thu: 'thursday', Fri: 'friday', Sat: 'saturday', Sun: 'sunday',
};

/** Reverse map: API keys → short labels */
const KEY_DAY_MAP = Object.fromEntries(
  Object.entries(DAY_KEY_MAP).map(([k, v]) => [v, k])
);


/* ── Component ── */

const CRTimetable = () => {
  /**
   * Saved blocks per day.
   * Shape: { Mon: { startSlot: 4, endSlot: 20 }, Tue: { ... }, ... }
   */
  const [blocks, setBlocks] = useState({});

  /** Save feedback state: null | 'saving' | 'saved' | 'error' */
  const [saveStatus, setSaveStatus] = useState(null);

  /** Error message to display on save failure */
  const [saveError, setSaveError] = useState('');

  /** Which day is currently being drag-edited (null if idle) */
  const [editingDay, setEditingDay] = useState(null);

  /** Slot index where current drag started */
  const [dragStart, setDragStart] = useState(null);

  /** Slot index where current drag is at (follows mouse) */
  const [dragEnd, setDragEnd] = useState(null);

  /**
   * Refs to each day's track DOM element.
   * Used for converting mouse X to slot index.
   */
  const trackRefs = useRef({});

  /* ── Load existing timetable on mount ── */

  useEffect(() => {
    const loadTimetable = async () => {
      try {
        const stored = localStorage.getItem('qba_auth');
        if (!stored) return;
        const { token } = JSON.parse(stored);
        if (!token) return;

        const res = await fetch('/timetable', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();

        if (data.success && data.timetable?.weekSchedule) {
          const loaded = {};
          for (const [apiDay, shortDay] of Object.entries(KEY_DAY_MAP)) {
            const slot = data.timetable.weekSchedule[apiDay];
            if (slot && slot.departureSlot != null && slot.returnSlot != null) {
              loaded[shortDay] = {
                startSlot: slot.departureSlot,
                endSlot: slot.returnSlot,
              };
            }
          }
          setBlocks(loaded);
        }
      } catch (err) {
        console.error('Failed to load timetable:', err);
      }
    };
    loadTimetable();
  }, []);


  /* ── Drag Helpers ── */

  /**
   * Convert a mouse/touch X coordinate to the nearest slot index
   * for a specific day's track element.
   */
  const getSlotFromX = (day, clientX) => {
    const track = trackRefs.current[day];
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    return Math.round(pct * (TOTAL_SLOTS - 1));
  };

  /** Start dragging on a specific day's track */
  const handleTrackMouseDown = (day, e) => {
    e.preventDefault();
    const slot = getSlotFromX(day, e.clientX || e.touches?.[0]?.clientX);
    setEditingDay(day);
    setDragStart(slot);
    setDragEnd(slot);
  };

  /** Continue dragging — update end position */
  const handleTrackMouseMove = (e) => {
    if (editingDay === null) return;
    e.preventDefault();
    const slot = getSlotFromX(editingDay, e.clientX || e.touches?.[0]?.clientX);
    setDragEnd(slot);
  };

  /** End dragging — save the block if drag span is valid */
  const handleTrackMouseUp = () => {
    if (editingDay !== null && dragStart !== null && dragEnd !== null) {
      const start = Math.min(dragStart, dragEnd);
      const end = Math.max(dragStart, dragEnd);
      // Require at least 2 slots (1 hour minimum block)
      if (end - start >= 1) {
        setBlocks(prev => ({
          ...prev,
          [editingDay]: { startSlot: start, endSlot: end },
        }));
      }
    }
    // Reset drag state
    setEditingDay(null);
    setDragStart(null);
    setDragEnd(null);
  };


  /* ── Action Handlers ── */

  /** Remove a saved block for a specific day */
  const removeBlock = (day, e) => {
    e.stopPropagation(); // Don't trigger track mousedown
    setBlocks(prev => {
      const next = { ...prev };
      delete next[day];
      return next;
    });
  };

  /** Save the timetable to the backend via POST /timetable */
  const handleSaveDefault = async () => {
    setSaveStatus('saving');
    setSaveError('');

    try {
      const stored = localStorage.getItem('qba_auth');
      if (!stored) throw new Error('Not authenticated');
      const { token } = JSON.parse(stored);
      if (!token) throw new Error('Not authenticated');

      // Convert blocks (Mon/Tue/…) → API weekSchedule (monday/tuesday/…)
      const weekSchedule = {};
      for (const [shortDay, apiDay] of Object.entries(DAY_KEY_MAP)) {
        const block = blocks[shortDay];
        weekSchedule[apiDay] = block
          ? { departureSlot: block.startSlot, returnSlot: block.endSlot }
          : null;
      }

      const res = await fetch('/timetable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ weekSchedule }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save timetable');
      }

      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      console.error('Save timetable error:', err);
      setSaveStatus('error');
      setSaveError(err.message);
      setTimeout(() => setSaveStatus(null), 5000);
    }
  };


  /* ── Bar Positioning ── */

  /**
   * Calculate CSS left/width for a bar spanning startSlot → endSlot.
   * Returns percentages relative to the track width.
   */
  const getBarStyle = (startSlot, endSlot) => {
    const left = (startSlot / TOTAL_SLOTS) * 100;
    const width = ((endSlot - startSlot + 1) / TOTAL_SLOTS) * 100;
    return { left: `${left}%`, width: `${width}%` };
  };


  /* ── Render ── */

  return (
    <div
      className="cr-timetable animate-slide-up"
      onMouseMove={handleTrackMouseMove}
      onMouseUp={handleTrackMouseUp}
      onTouchMove={handleTrackMouseMove}
      onTouchEnd={handleTrackMouseUp}
    >
      {/* Page header */}
      <div className="screen-header">
        <h2>Timetable Editor</h2>
        <p>Drag on a row to set the class block</p>
      </div>

      {/* Horizontal Gantt chart */}
      <div className="gantt-chart">
        {/* Time axis header — even-hour labels */}
        <div className="gantt-header">
          <div className="gantt-day-label-header"></div>
          <div className="gantt-axis">
            {HOURS_DISPLAY.map(h => (
              <div key={h} className="gantt-hour-tick">
                <span>{h}:00</span>
              </div>
            ))}
          </div>
        </div>

        {/* Day rows — one row per day (Mon–Sat) */}
        {DAYS.map(day => {
          const block = blocks[day];
          const isDragging = editingDay === day && dragStart !== null && dragEnd !== null;
          const dragMin = isDragging ? Math.min(dragStart, dragEnd) : null;
          const dragMax = isDragging ? Math.max(dragStart, dragEnd) : null;

          return (
            <div key={day} className="gantt-row">
              {/* Day label (e.g. "Mon") + time badge if block exists */}
              <div className="gantt-day-label">
                <span>{day}</span>
                {block && (
                  <span className="gantt-time-badge">
                    {slotToTime(block.startSlot)}–{slotToTime(block.endSlot)}
                  </span>
                )}
              </div>

              {/* Draggable track area */}
              <div
                className="gantt-track-area"
                ref={el => (trackRefs.current[day] = el)}
                onMouseDown={e => handleTrackMouseDown(day, e)}
                onTouchStart={e => handleTrackMouseDown(day, e)}
              >
                {/* Vertical grid lines (one per hour) */}
                {ALL_HOURS.map(h => (
                  <div
                    key={h}
                    className="gantt-grid-line"
                    style={{ left: `${((h - START_HOUR) / TOTAL_SLOTS) * 100}%` }}
                  />
                ))}

                {/* Saved block bar */}
                {block && !isDragging && (
                  <div
                    className="gantt-bar saved"
                    style={getBarStyle(block.startSlot, block.endSlot)}
                  >
                    <span className="gantt-bar-label">Class – {slotToTime(block.startSlot)}–{slotToTime(block.endSlot)}</span>
                    {/* ✕ remove button (stopPropagation prevents drag start) */}
                    <button
                      className="gantt-bar-remove"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={e => removeBlock(day, e)}
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}

                {/* Drag preview bar (shown while actively dragging) */}
                {isDragging && dragMax - dragMin >= 1 && (
                  <div
                    className="gantt-bar dragging"
                    style={getBarStyle(dragMin, dragMax)}
                  >
                    <span className="gantt-bar-label">
                      {slotToTime(dragMin)} – {slotToTime(dragMax)}
                    </span>
                  </div>
                )}

                {/* Empty state hint — shown when no block exists */}
                {!block && !isDragging && (
                  <div className="gantt-empty-hint">
                    <Plus size={14} /> Drag to add
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Save button + feedback */}
      <div className="action-container" style={{ marginTop: 16 }}>
        <button
          className="btn-primary"
          onClick={handleSaveDefault}
          disabled={saveStatus === 'saving'}
        >
          {saveStatus === 'saving' ? (
            <><Loader2 size={18} className="spin" /> Saving…</>
          ) : (
            <><Save size={18} /> Save Default Schedule</>
          )}
        </button>

        {saveStatus === 'saved' && (
          <p className="save-feedback success">✓ Timetable saved successfully!</p>
        )}
        {saveStatus === 'error' && (
          <p className="save-feedback error">{saveError || 'Failed to save timetable.'}</p>
        )}
      </div>
    </div>
  );
};

export default CRTimetable;
