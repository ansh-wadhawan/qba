/**
 * ============================================================================
 * StudentOnboarding.jsx — Student Class Selection
 * ============================================================================
 *
 * A 2-step post-login flow for Students:
 *
 *   Step 1: Class Selection    — Searchable list of classes to join
 *   Step 2: Success Transition — Confirmation + navigate to /dashboard
 *
 * PROPS:
 *   @param {Object} user       — Authenticated user object from useAuth
 *   @param {string} token      — JWT token for API calls
 *   @param {Function} updateUser — Updates the stored user in useAuth
 *
 * MAINTAINER NOTES:
 *   - User is already authenticated via Google OAuth before reaching here
 *   - Calls PATCH /auth/class to persist the class in MongoDB
 *   - Reuses the same `.onb-*` CSS classes from CROnboarding.css
 * ============================================================================
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, CheckCircle2, Loader2 } from 'lucide-react';
import './CROnboarding.css';


/* ── Constants ── */

const CLASSES = [
  'CSE-A-1-first-year', 'CSE-A-1-second-year', 'CSE-A-1-third-year',
  'CSE-B-1-first-year', 'CSE-B-1-second-year', 'CSE-B-1-third-year',
  'CSE-C-1-first-year', 'CSE-C-1-second-year', 'CSE-C-1-third-year',
  'CSE-A-2-first-year', 'CSE-A-2-second-year', 'CSE-A-2-third-year',
  'CSE-B-2-first-year', 'CSE-B-2-second-year', 'CSE-B-2-third-year',
  'CSE-C-2-first-year', 'CSE-C-2-second-year', 'CSE-C-2-third-year',
  'ECE-A-1-first-year', 'ECE-A-1-second-year', 'ECE-A-1-third-year',
  'ECE-B-1-first-year', 'ECE-B-1-second-year', 'ECE-B-1-third-year',
  'ECI-A-2-first-year', 'ECI-A-2-second-year', 'ECI-A-2-third-year',
  'ECI-B-2-first-year', 'ECI-B-2-second-year', 'ECI-B-2-third-year',
  'CSA-1-first-year', 'CSA-1-second-year', 'CSA-1-third-year',
  'CSA-2-first-year', 'CSA-2-second-year', 'CSA-2-third-year',
  'CSH-1-first-year', 'CSH-1-second-year', 'CSH-1-third-year',
  'CSH-2-first-year', 'CSH-2-second-year', 'CSH-2-third-year',
  'CSD-1-first-year', 'CSD-1-second-year', 'CSD-1-third-year',
  'CSD-2-first-year', 'CSD-2-second-year', 'CSD-2-third-year',
];


/* ── Component ── */

const StudentOnboarding = ({ user, token, updateUser, logout }) => {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState(null);
  const [slideDir, setSlideDir] = useState('right');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const goForward = (nextStep) => {
    setSlideDir('right');
    setStep(nextStep);
  };

  const filteredClasses = useMemo(() => {
    if (!searchQuery.trim()) return CLASSES;
    const q = searchQuery.toLowerCase();
    return CLASSES.filter(c => c.toLowerCase().includes(q));
  }, [searchQuery]);

  /** Confirm class — persist to backend, then show success */
  const handleConfirmClass = async () => {
    if (!selectedClass) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/auth/class', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ classId: selectedClass }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to save class');
      }

      const data = await res.json();
      updateUser(data.user);
      goForward(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  /* Auto-redirect after success */
  useEffect(() => {
    if (step !== 2) return;
    const timer = setTimeout(() => handleFinish(), 3000);
    return () => clearTimeout(timer);
  }, [step]);

  const handleFinish = () => {
    navigate('/dashboard', { replace: true });
  };


  return (
    <div className="cr-onboarding">
      {step === 1 && (
        <div className={`onb-step animate-step-${slideDir}`} key="step1">
          <button className="onb-back" onClick={() => logout()}>
            <ArrowLeft size={20} />
          </button>

          <div className="onb-signed-in-badge">
            <div className="onb-account-avatar small">
              {user?.name?.charAt(0) || '?'}
            </div>
            <span>{user?.email}</span>
          </div>

          <div className="onb-section-content">
            <h2>Select Your Class</h2>
            <p className="onb-subtitle">You'll see the bus schedule for this class.</p>

            <div className="onb-search-wrapper">
              <Search size={16} className="onb-search-icon" />
              <input
                className="onb-search-input"
                type="text"
                placeholder="Search classes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="onb-section-grid">
              {filteredClasses.map(cls => (
                <button
                  key={cls}
                  className={`onb-section-card ${selectedClass === cls ? 'selected' : ''}`}
                  onClick={() => setSelectedClass(cls)}
                >
                  <span className="onb-section-name">{cls}</span>
                  {selectedClass === cls && (
                    <CheckCircle2 size={16} className="onb-section-check" />
                  )}
                </button>
              ))}

              {filteredClasses.length === 0 && (
                <p className="onb-no-results">No classes match "{searchQuery}"</p>
              )}
            </div>
          </div>

          {error && (
            <p style={{ textAlign: 'center', color: 'var(--color-danger)', fontSize: 14, marginBottom: 8 }}>
              {error}
            </p>
          )}

          <div className="onb-actions">
            <button
              className="btn-primary"
              onClick={handleConfirmClass}
              disabled={!selectedClass || saving}
              style={{ opacity: selectedClass && !saving ? 1 : 0.5 }}
            >
              {saving ? (
                <><Loader2 size={18} className="spinner" /> Saving...</>
              ) : (
                `Join — ${selectedClass || '...'}`
              )}
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className={`onb-step animate-step-${slideDir}`} key="step2">
          <div className="onb-success">
            <div className="onb-success-icon">
              <CheckCircle2 size={64} />
            </div>

            <h1>You're all set!</h1>
            <p>You've joined class</p>
            <span className="onb-section-badge">{selectedClass}</span>

            <div className="onb-actions" style={{ marginTop: 32 }}>
              <button className="btn-primary" onClick={handleFinish}>
                Go to Dashboard
              </button>
              <p className="onb-auto-hint">Redirecting automatically...</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentOnboarding;
